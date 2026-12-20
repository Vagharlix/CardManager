import { useDatabase } from '~/composables/useDatabase'
import { mtgDeckEngine } from '~/games/mtg/deck'
import { NUMERIC_OPS, ftsMatch, orderClause, resolvedSort } from '~/services/search/common'
import type {
  CardSearchEngine,
  CardSearchResult,
  NumericFilter,
  SearchOptions,
  SearchParams,
} from '~/services/search/types'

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
  if (printConds.length) {
    conditions.push(`EXISTS (SELECT 1 FROM mtg_prints p WHERE p.oracle_id = o.oracle_id AND ${printConds.join(' AND ')})`)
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

// 1re sortie de la carte logique
const FIRST_RELEASE = `(SELECT MIN(r.released_at) FROM mtg_prints r WHERE r.oracle_id = o.oracle_id)`

async function search(p: SearchParams): Promise<CardSearchResult[]> {
  const db = (await useDatabase()).cards('mtg')
  const { ftsJoin, where, params, ranked, exact, printConds, printParams } = buildQuery(p)
  // nom exact d'abord (« Lightning Bolt » avant « Lightning Bolt // … »)
  const sort = resolvedSort(p, ranked)
  const order = orderClause(sort, {
    name: 'o.name',
    released: FIRST_RELEASE,
    rank: ranked ? 'mtg_oracle_fts.rank' : undefined,
    exactFirst: ranked ? '(o.name = ? COLLATE NOCASE) DESC' : undefined,
  })
  // impression montrée : par défaut, ou la plus récente qui correspond aux filtres
  const shown = printConds.length
    ? `COALESCE((SELECT p.card_id FROM mtg_prints p WHERE p.oracle_id = o.oracle_id AND ${printConds.join(' AND ')}
         ORDER BY (p.card_id = o.default_print) DESC, p.released_at DESC LIMIT 1), o.default_print)`
    : 'o.default_print'
  const rows = await db.select<{ id: string; name: string }[]>(
    `SELECT ${shown} AS id, o.name FROM mtg_oracle o ${ftsJoin} ${where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [
      ...(printConds.length ? printParams : []),
      ...params,
      ...(sort === 'relevance' && ranked ? [exact] : []),
      p.limit ?? 48,
      p.offset ?? 0,
    ]
  )
  return rows.map((r) => ({ game: 'mtg', id: r.id, name: r.name, imageUrl: '' }))
}

async function count(p: SearchParams): Promise<number> {
  const db = (await useDatabase()).cards('mtg')
  const { ftsJoin, where, params } = buildQuery(p)
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM mtg_oracle o ${ftsJoin} ${where}`,
    params
  )
  return rows[0]?.n ?? 0
}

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
