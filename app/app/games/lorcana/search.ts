import { useDatabase } from '~/composables/useDatabase'
import { lorcanaDeckEngine } from '~/games/lorcana/deck'
import { LOR_INKS, LOR_RARITIES } from '~/games/lorcana/import'
import { NUMERIC_OPS, ftsMatch, orderClause, resolvedSort } from '~/services/search/common'
import type {
  CardSearchEngine,
  CardSearchResult,
  NumericFilter,
  SearchOptions,
  SearchParams,
} from '~/services/search/types'

// ============================================================
// RECHERCHE LORCANA — une ligne par carte logique (lor_cards : nom complet),
// montrée avec son impression par défaut (avec un filtre d'extension ou de
// rareté : une impression de cette extension / de cette rareté). Texte via
// FTS5 (nom complet, ou texte + classifications) ; filtres : encres (cartes
// jouables avec ces encres), types, coût, encrable, force, volonté, lore,
// classification ; filtres communs : extension, rareté, format ; tri.
// ============================================================

export interface LorcanaFilters {
  inks?: string[] // cartes jouables avec ces encres (leurs encres ⊂ celles-ci)
  types?: string[] // 'Character', 'Song'… (OU)
  cost?: NumericFilter
  inkable?: boolean // true : encrables seulement ; false : non encrables
  strength?: NumericFilter
  willpower?: NumericFilter
  lore?: NumericFilter
  classification?: string // 'Hero', 'Princess'…
}

function numeric(column: string, f: NumericFilter | undefined, out: string[], params: unknown[]) {
  if (f && NUMERIC_OPS.has(f.op) && Number.isFinite(f.value)) {
    out.push(`${column} ${f.op} ?`)
    params.push(f.value)
  }
}

function buildQuery(p: SearchParams) {
  const f = (p.filters ?? {}) as LorcanaFilters
  const common = p.common ?? {}
  const conditions: string[] = []
  const params: unknown[] = []
  let ftsJoin = ''

  const match = ftsMatch(p.query, p.field === 'effect' ? '{text classifications}' : 'full_name')
  if (match) {
    ftsJoin = `JOIN lor_cards_fts ON lor_cards_fts.rowid = o.rowid AND lor_cards_fts MATCH ?`
    params.push(match)
  }
  // (LOR_INKS lu à l'appel, pas au chargement : imports circulaires possibles)
  const inks = (f.inks ?? []).filter((i) => (LOR_INKS as readonly string[]).includes(i))
  if (inks.length) {
    // aucune encre hors de celles choisies (une carte bicolore a les deux)
    for (const ink of LOR_INKS) {
      if (inks.includes(ink)) continue
      conditions.push(`(',' || o.inks || ',') NOT LIKE ?`)
      params.push(`%,${ink},%`)
    }
    conditions.push(`o.inks <> ''`)
  }
  if (f.types?.length) {
    conditions.push(`(${f.types.map(() => `(',' || o.types || ',') LIKE ?`).join(' OR ')})`)
    params.push(...f.types.map((t) => `%,${t},%`))
  }
  numeric('o.cost', f.cost, conditions, params)
  numeric('o.strength', f.strength, conditions, params)
  numeric('o.willpower', f.willpower, conditions, params)
  numeric('o.lore', f.lore, conditions, params)
  if (f.inkable === true || f.inkable === false) {
    conditions.push(`o.inkable = ?`)
    params.push(f.inkable ? 1 : 0)
  }
  if (f.classification) {
    conditions.push(`(', ' || o.classifications || ',') LIKE ?`)
    params.push(`%, ${f.classification},%`)
  }
  const printConds: string[] = []
  const printParams: unknown[] = []
  if (common.set) {
    printConds.push(`p.set_code = ?`)
    printParams.push(common.set)
  }
  if (common.rarity) {
    printConds.push(`p.rarity = ? COLLATE NOCASE`)
    printParams.push(common.rarity)
  }
  if (printConds.length) {
    conditions.push(`EXISTS (SELECT 1 FROM lor_prints p WHERE p.root = o.root AND ${printConds.join(' AND ')})`)
    params.push(...printParams)
  }
  if (common.format) {
    conditions.push(`NOT EXISTS (SELECT 1 FROM card_legality l
      WHERE l.card_id = o.root AND l.format = ? AND l.status IN ('banned', 'not_legal'))`)
    params.push(common.format)
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  return { ftsJoin, where, params, ranked: !!match, exact: (p.query ?? '').trim(), printConds, printParams }
}

const FIRST_RELEASE = `(SELECT MIN(r.released_at) FROM lor_prints r WHERE r.root = o.root)`

async function search(p: SearchParams): Promise<CardSearchResult[]> {
  const db = (await useDatabase()).cards('lorcana')
  const { ftsJoin, where, params, ranked, exact, printConds, printParams } = buildQuery(p)
  // nom complet exact d'abord, puis le nom seul (« Ariel » → « Ariel - … »)
  const sort = resolvedSort(p, ranked)
  const order = orderClause(sort, {
    name: 'o.full_name',
    released: FIRST_RELEASE,
    rank: ranked ? 'lor_cards_fts.rank' : undefined,
    exactFirst: ranked ? `(o.full_name = ? COLLATE NOCASE) DESC, (o.name = ? COLLATE NOCASE) DESC` : undefined,
  })
  const shown = printConds.length
    ? `COALESCE((SELECT p.card_id FROM lor_prints p WHERE p.root = o.root AND ${printConds.join(' AND ')}
         ORDER BY (p.card_id = o.default_print) DESC, p.released_at ASC LIMIT 1), o.default_print)`
    : 'o.default_print'
  const rows = await db.select<{ id: string; name: string }[]>(
    `SELECT ${shown} AS id, o.full_name AS name FROM lor_cards o ${ftsJoin} ${where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [
      ...(printConds.length ? printParams : []),
      ...params,
      ...(sort === 'relevance' && ranked ? [exact, exact] : []),
      p.limit ?? 48,
      p.offset ?? 0,
    ]
  )
  return rows.map((r) => ({ game: 'lorcana', id: r.id, name: r.name, imageUrl: '' }))
}

async function count(p: SearchParams): Promise<number> {
  const db = (await useDatabase()).cards('lorcana')
  const { ftsJoin, where, params } = buildQuery(p)
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM lor_cards o ${ftsJoin} ${where}`,
    params
  )
  return rows[0]?.n ?? 0
}

// classifications présentes (filtre « Classification »), les plus courantes d'abord
export async function lorcanaClassifications(): Promise<string[]> {
  const db = (await useDatabase()).cards('lorcana')
  const rows = await db.select<{ classifications: string }[]>(
    `SELECT classifications FROM lor_cards WHERE classifications <> ''`
  )
  const counts = new Map<string, number>()
  for (const r of rows)
    for (const c of r.classifications.split(',').map((x) => x.trim()).filter(Boolean))
      counts.set(c, (counts.get(c) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c)
}

async function options(): Promise<SearchOptions> {
  const db = (await useDatabase()).cards('lorcana')
  const sets = await db.select<{ code: string; name: string }[]>(
    `SELECT set_code AS code, MIN(set_name) AS name FROM lor_prints
     GROUP BY set_code ORDER BY MAX(released_at) DESC, set_code`
  )
  const present = new Set(
    (await db.select<{ rarity: string }[]>(`SELECT DISTINCT rarity FROM lor_prints WHERE rarity IS NOT NULL`)).map(
      (r) => r.rarity
    )
  )
  return {
    sets: sets.map((s) => ({ code: s.code, name: `${s.name} (${s.code})` })),
    rarities: LOR_RARITIES.filter((r) => present.has(r)),
    formats: lorcanaDeckEngine.rules.formats.filter((f) => f.id !== 'casual'),
  }
}

export const lorcanaSearchEngine: CardSearchEngine = { search, count, options }
