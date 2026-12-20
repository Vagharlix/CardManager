import { useDatabase } from '~/composables/useDatabase'
import { riftboundDeckEngine } from '~/games/riftbound/deck'
import { NUMERIC_OPS, ftsMatch, orderClause, resolvedSort } from '~/services/search/common'
import type {
  CardSearchEngine,
  CardSearchResult,
  NumericFilter,
  SearchOptions,
  SearchParams,
} from '~/services/search/types'

// ============================================================
// RECHERCHE RIFTBOUND — une ligne par carte logique (rb_cards), montrée
// avec son impression par défaut (avec un filtre d'extension ou de rareté :
// une impression de cette extension / de cette rareté). Texte via FTS5 (nom,
// ou texte + étiquettes), filtres : domaines, types, supertype, coût en
// énergie, puissance ; filtres communs : extension, rareté, format ; tri.
// ============================================================

export interface RiftboundFilters {
  domains?: string[] // la carte a tous ces domaines
  colorless?: boolean
  types?: string[] // 'Unit', 'Spell'… (OU)
  supertype?: string // 'Champion' | 'Signature' | 'Token' | 'Basic'
  energy?: NumericFilter
  might?: NumericFilter
}

export const RB_SUPERTYPES = ['Champion', 'Signature', 'Token', 'Basic']
const RB_RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Showcase', 'Promo']

const DOMAINS = new Set(['Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order'])

// texte libre → requête FTS5 sûre (« kai sa » trouve Kai'Sa ; cf. search/common)
function rbFtsQuery(text: string, field: 'name' | 'effect'): string | null {
  return ftsMatch(text, field === 'effect' ? '{text tags}' : 'name')
}

function numeric(column: string, f: NumericFilter | undefined, out: string[], params: unknown[]) {
  if (f && NUMERIC_OPS.has(f.op) && Number.isFinite(f.value)) {
    out.push(`${column} ${f.op} ?`)
    params.push(f.value)
  }
}

function buildQuery(p: SearchParams) {
  const f = (p.filters ?? {}) as RiftboundFilters
  const common = p.common ?? {}
  const conditions: string[] = []
  const params: unknown[] = []
  let ftsJoin = ''

  const match = p.query ? rbFtsQuery(p.query, p.field === 'effect' ? 'effect' : 'name') : null
  if (match) {
    ftsJoin = `JOIN rb_cards_fts ON rb_cards_fts.rowid = o.rowid AND rb_cards_fts MATCH ?`
    params.push(match)
  }
  for (const d of f.domains ?? []) {
    if (!DOMAINS.has(d)) continue
    conditions.push(`(',' || o.domains || ',') LIKE ?`)
    params.push(`%,${d},%`)
  }
  if (f.colorless) conditions.push(`o.domains = ''`)
  if (f.types?.length) {
    conditions.push(`o.type IN (${f.types.map(() => '?').join(', ')})`)
    params.push(...f.types)
  }
  if (f.supertype) {
    conditions.push(`o.supertype = ?`)
    params.push(f.supertype)
  }
  numeric('o.energy', f.energy, conditions, params)
  numeric('o.might', f.might, conditions, params)
  const printConds: string[] = []
  const printParams: unknown[] = []
  if (common.set) {
    printConds.push(`p.set_code = ?`)
    printParams.push(common.set.toLowerCase())
  }
  if (common.rarity) {
    printConds.push(`p.rarity = ? COLLATE NOCASE`)
    printParams.push(common.rarity)
  }
  if (printConds.length) {
    conditions.push(`EXISTS (SELECT 1 FROM rb_prints p WHERE p.oracle_id = o.oracle_id AND ${printConds.join(' AND ')})`)
    params.push(...printParams)
  }
  if (common.format) {
    conditions.push(`NOT EXISTS (SELECT 1 FROM card_legality l
      WHERE l.card_id = o.oracle_id AND l.format = ? AND l.status IN ('banned', 'not_legal'))`)
    params.push(common.format)
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  return {
    ftsJoin,
    where,
    params,
    ranked: !!match,
    exact: (p.query ?? '').trim(),
    printConds,
    printParams,
  }
}

const FIRST_RELEASE = `(SELECT MIN(r.released_at) FROM rb_prints r WHERE r.oracle_id = o.oracle_id)`

async function search(p: SearchParams): Promise<CardSearchResult[]> {
  const db = (await useDatabase()).cards('riftbound')
  const { ftsJoin, where, params, ranked, exact, printConds, printParams } = buildQuery(p)
  // nom exact d'abord, puis le nom avant la virgule (« Jinx » → « Jinx, … »)
  const sort = resolvedSort(p, ranked)
  const order = orderClause(sort, {
    name: 'o.name',
    released: FIRST_RELEASE,
    rank: ranked ? 'rb_cards_fts.rank' : undefined,
    exactFirst: ranked ? `(o.name = ? COLLATE NOCASE) DESC, (o.name LIKE ? || ',%') DESC` : undefined,
  })
  const shown = printConds.length
    ? `COALESCE((SELECT p.card_id FROM rb_prints p WHERE p.oracle_id = o.oracle_id AND ${printConds.join(' AND ')}
         ORDER BY (p.card_id = o.default_print) DESC, p.released_at ASC LIMIT 1), o.default_print)`
    : 'o.default_print'
  const rows = await db.select<{ id: string; name: string }[]>(
    `SELECT ${shown} AS id, o.name FROM rb_cards o ${ftsJoin} ${where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [
      ...(printConds.length ? printParams : []),
      ...params,
      ...(sort === 'relevance' && ranked ? [exact, exact] : []),
      p.limit ?? 48,
      p.offset ?? 0,
    ]
  )
  return rows.map((r) => ({ game: 'riftbound', id: r.id, name: r.name, imageUrl: '' }))
}

async function count(p: SearchParams): Promise<number> {
  const db = (await useDatabase()).cards('riftbound')
  const { ftsJoin, where, params } = buildQuery(p)
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM rb_cards o ${ftsJoin} ${where}`,
    params
  )
  return rows[0]?.n ?? 0
}

// extensions présentes dans la base (filtre « Set »), les plus récentes d'abord
async function riftboundSets(): Promise<{ code: string; name: string }[]> {
  const db = (await useDatabase()).cards('riftbound')
  return db.select<{ code: string; name: string }[]>(
    `SELECT set_code AS code, set_name AS name FROM rb_prints
     GROUP BY set_code ORDER BY MIN(released_at) DESC, set_code`
  )
}

async function options(): Promise<SearchOptions> {
  const db = (await useDatabase()).cards('riftbound')
  const present = (
    await db.select<{ rarity: string }[]>(`SELECT DISTINCT rarity FROM rb_prints WHERE rarity IS NOT NULL`)
  ).map((r) => r.rarity)
  const rank = (r: string) => {
    const i = RB_RARITIES.findIndex((x) => x.toLowerCase() === r.toLowerCase())
    return i < 0 ? RB_RARITIES.length : i
  }
  return {
    sets: (await riftboundSets()).map((s) => ({ code: s.code, name: `${s.name} (${s.code.toUpperCase()})` })),
    rarities: present.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)),
    formats: riftboundDeckEngine.rules.formats.filter((f) => f.id !== 'casual'),
  }
}

export const riftboundSearchEngine: CardSearchEngine = { search, count, options }
