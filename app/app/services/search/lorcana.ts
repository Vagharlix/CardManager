import { useDatabase } from '~/composables/useDatabase'
import { lorcanaDeckEngine } from '~/services/deck/lorcana'
import { LOR_INKS, LOR_RARITIES } from '~/services/lorcanaData/import'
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

const TABLES: PrintingTables = {
  game: 'lorcana',
  cards: 'lor_cards',
  prints: 'lor_prints',
  key: 'root',
  name: 'o.full_name',
  shown: 'ASC',
}

function buildQuery(p: SearchParams) {
  const f = (p.filters ?? {}) as LorcanaFilters
  const common = p.common ?? {}
  const conditions: string[] = []
  const params: unknown[] = []
  let ftsJoin = ''

  const match = ftsMatch(p.query, p.field === 'effect' ? '{text classifications}' : 'full_name')
  const exact = (p.query ?? '').trim()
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
  // nom complet exact d'abord, puis le nom seul (« Ariel » → « Ariel - … »)
  return printingQuery(TABLES, {
    ftsJoin,
    conditions,
    params,
    rank: match ? 'lor_cards_fts.rank' : undefined,
    exactFirst: match ? `(o.full_name = ? COLLATE NOCASE) DESC, (o.name = ? COLLATE NOCASE) DESC` : undefined,
    exactParams: [exact, exact],
    printConds,
    printParams,
    format: common.format,
  })
}

const search = (p: SearchParams) => searchPrintings(TABLES, buildQuery(p), p)
const count = (p: SearchParams) => countPrintings(TABLES, buildQuery(p))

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
