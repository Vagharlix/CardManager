import { useDatabase } from '~/composables/useDatabase'
import { riftboundDeckEngine } from '~/services/deck/riftbound'
import {
  NUMERIC_OPS,
  countPrintings,
  ftsMatch,
  printingQuery,
  searchPrintings,
  type PrintingTables,
} from './common'
import type { CardSearchEngine, NumericFilter, SearchOptions, SearchParams } from './types'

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

const TABLES: PrintingTables = {
  game: 'riftbound',
  cards: 'rb_cards',
  prints: 'rb_prints',
  key: 'oracle_id',
  name: 'o.name',
  shown: 'ASC',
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
  // nom exact d'abord, puis le nom avant la virgule (« Jinx » → « Jinx, … »)
  const exact = (p.query ?? '').trim()
  return printingQuery(TABLES, {
    ftsJoin,
    conditions,
    params,
    rank: match ? 'rb_cards_fts.rank' : undefined,
    exactFirst: match ? `(o.name = ? COLLATE NOCASE) DESC, (o.name LIKE ? || ',%') DESC` : undefined,
    exactParams: [exact, exact],
    printConds,
    printParams,
    format: common.format,
  })
}

const search = (p: SearchParams) => searchPrintings(TABLES, buildQuery(p), p)
const count = (p: SearchParams) => countPrintings(TABLES, buildQuery(p))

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
