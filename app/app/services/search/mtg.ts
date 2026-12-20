import { useDatabase } from '~/composables/useDatabase'
import { mtgDeckEngine } from '~/services/deck/mtg'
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
// RECHERCHE MAGIC — une ligne par carte logique (mtg_oracle), montrée
// avec son impression par défaut (avec un filtre d'extension ou de rareté :
// une impression de cette extension / de cette rareté). Texte via FTS5 (nom
// ou texte de règles), filtres sur couleurs, types, valeur de mana ;
// filtres communs : extension, rareté, légale dans un format ; tri.
// ============================================================

export interface MtgFilters {
  colors?: string[] // lettres WUBRG : la carte a toutes ces couleurs
  colorless?: boolean
  types?: string[] // 'Creature', 'Instant'… (OU)
  cmc?: NumericFilter
}

export const MTG_TYPES = [
  'Creature',
  'Instant',
  'Sorcery',
  'Artifact',
  'Enchantment',
  'Planeswalker',
  'Land',
  'Battle',
  'Legendary',
]

const MTG_RARITIES = ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus']

// texte libre → requête FTS5 sûre (cf. search/common)
export function ftsQuery(text: string, column: 'name' | 'oracle_text'): string | null {
  return ftsMatch(text, column)
}

const TABLES: PrintingTables = {
  game: 'mtg',
  cards: 'mtg_oracle',
  prints: 'mtg_prints',
  key: 'oracle_id',
  name: 'o.name',
  shown: 'DESC',
}

function buildQuery(p: SearchParams) {
  const f = (p.filters ?? {}) as MtgFilters
  const common = p.common ?? {}
  const conditions: string[] = []
  const params: unknown[] = []
  let ftsJoin = ''

  const match = p.query ? ftsQuery(p.query, p.field === 'effect' ? 'oracle_text' : 'name') : null
  if (match) {
    ftsJoin = `JOIN mtg_oracle_fts ON mtg_oracle_fts.rowid = o.rowid AND mtg_oracle_fts MATCH ?`
    params.push(match)
  }
  for (const c of f.colors ?? []) {
    if (!/^[WUBRG]$/.test(c)) continue
    conditions.push(`o.colors LIKE ?`)
    params.push(`%${c}%`)
  }
  if (f.colorless) conditions.push(`o.colors = ''`)
  if (f.types?.length) {
    conditions.push(`(${f.types.map(() => `o.type_line LIKE ?`).join(' OR ')})`)
    params.push(...f.types.map((t) => `%${t}%`))
  }
  if (f.cmc && NUMERIC_OPS.has(f.cmc.op) && Number.isFinite(f.cmc.value)) {
    conditions.push(`o.cmc ${f.cmc.op} ?`)
    params.push(f.cmc.value)
  }
  // impressions qui correspondent aux filtres d'extension / de rareté
  const printConds: string[] = []
  const printParams: unknown[] = []
  if (common.set) {
    printConds.push(`p.set_code = ?`)
    printParams.push(common.set.toLowerCase())
  }
  if (common.rarity) {
    printConds.push(`p.rarity = ?`)
    printParams.push(common.rarity.toLowerCase())
  }
  // nom exact d'abord (« Lightning Bolt » avant « Lightning Bolt // … »)
  return printingQuery(TABLES, {
    ftsJoin,
    conditions,
    params,
    rank: match ? 'mtg_oracle_fts.rank' : undefined,
    exactFirst: match ? '(o.name = ? COLLATE NOCASE) DESC' : undefined,
    exactParams: [(p.query ?? '').trim()],
    printConds,
    printParams,
    format: common.format,
  })
}

const search = (p: SearchParams) => searchPrintings(TABLES, buildQuery(p), p)
const count = (p: SearchParams) => countPrintings(TABLES, buildQuery(p))

async function options(): Promise<SearchOptions> {
  const db = (await useDatabase()).cards('mtg')
  const sets = await db.select<{ code: string; name: string }[]>(
    `SELECT set_code AS code, MIN(set_name) AS name FROM mtg_prints
     GROUP BY set_code ORDER BY MAX(released_at) DESC, set_code`
  )
  const present = new Set(
    (await db.select<{ rarity: string }[]>(`SELECT DISTINCT rarity FROM mtg_prints WHERE rarity IS NOT NULL`)).map(
      (r) => r.rarity
    )
  )
  return {
    sets: sets.map((s) => ({ code: s.code, name: `${s.name} (${s.code.toUpperCase()})` })),
    rarities: MTG_RARITIES.filter((r) => present.has(r)),
    formats: mtgDeckEngine.rules.formats.filter((f) => f.id !== 'casual'),
  }
}

export const mtgSearchEngine: CardSearchEngine = { search, count, options }
