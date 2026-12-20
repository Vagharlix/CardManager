import { useDatabase } from '~/composables/useDatabase'
import { ygoDeckEngine } from '~/games/ygo/deck'
import { NUMERIC_OPS, ftsMatch, orderClause, resolvedSort } from '~/services/search/common'
import type {
  CardSearchEngine,
  CardSearchResult,
  SearchOptions,
  SearchParams,
  YgoFilters,
  NumericFilter,
} from '~/services/search/types'

// ============================================================
// YGO SEARCH ENGINE
// search() and count() share the same WHERE/JOIN builder so the
// two queries can never diverge. Adding a filter = one place.
// Une ligne par carte logique : l'artwork principal (alias NULL) ; les
// filtres d'extension / de rareté portent sur les impressions de tous ses
// artworks (card_meta.root).
// ============================================================

interface QueryParts {
  ftsJoin: string
  where: string
  params: unknown[]
  hasFts: boolean
}

// impressions d'une carte logique (tous ses artworks)
const PRINTS_OF = `SELECT p.set_code, p.set_name, p.rarity FROM printings p
  JOIN card_meta m ON m.card_id = p.card_id WHERE m.root = c.id`

// Builds the JOIN + WHERE + bound params from the search request.
// Shared by both search() and count().
function buildQuery(p: SearchParams): QueryParts {
  const f = (p.filters ?? {}) as YgoFilters
  const common = p.common ?? {}
  const field = p.field ?? 'name'

  // une ligne par carte logique : l'artwork principal
  const conditions: string[] = ['d.alias IS NULL']
  const params: unknown[] = []
  let ftsJoin = ''
  let hasFts = false

  // ── text query via FTS5 (mots entre guillemets : jamais d'erreur de syntaxe) ──
  const match = ftsMatch(p.query, field === 'effect' ? 'legal_text' : 'name')
  if (match) {
    params.push(match)
    ftsJoin = `JOIN cards_fts ON cards_fts.rowid = c.rowid AND cards_fts MATCH ?`
    hasFts = true
  }

  // ── category ──────────────────────────────────────────────
  if (f.category) {
    params.push(`%${f.category}%`)
    conditions.push(`d.type LIKE ?`)
  }

  // ── monster subtypes (OR) ─────────────────────────────────
  if (f.monsterTypes?.length) {
    const ors = f.monsterTypes.map((t) => {
      params.push(`%${t}%`)
      return `d.type LIKE ?`
    })
    conditions.push(`(${ors.join(' OR ')})`)
  }

  // ── spell/trap subtypes (OR) ──────────────────────────────
  if (f.spellTrapTypes?.length) {
    const ors = f.spellTrapTypes.map((t) => {
      params.push(`%${t}%`)
      return `d.type LIKE ?`
    })
    conditions.push(`(${ors.join(' OR ')})`)
  }

  // ── exact-match strings ───────────────────────────────────
  if (f.attribute) {
    params.push(f.attribute)
    conditions.push(`d.attribute = ?`)
  }
  if (f.race) {
    params.push(f.race)
    conditions.push(`d.race = ?`)
  }
  if (f.archetype) {
    params.push(f.archetype)
    conditions.push(`d.archetype = ?`)
  }
  if (f.banlist) {
    params.push(f.banlist)
    conditions.push(`d.banlist_tcg = ?`)
  }

  // ── numeric filters ───────────────────────────────────────
  const numerics: [keyof YgoFilters, string][] = [
    ['level', 'level'],
    ['atk', 'atk'],
    ['def', 'def'],
    ['scale', 'pendulum_scale'],
    ['linkRating', 'link_value'],
  ]
  for (const [key, column] of numerics) {
    const nf = f[key] as NumericFilter | undefined
    if (nf && NUMERIC_OPS.has(nf.op) && Number.isFinite(nf.value)) {
      params.push(nf.value)
      conditions.push(`d.${column} ${nf.op} ?`)
    }
  }

  // ── link markers (must have all selected) ─────────────────
  if (f.linkMarkers?.length) {
    const ands = f.linkMarkers.map((m) => {
      params.push(`%"${m}"%`)
      return `d.link_markers LIKE ?`
    })
    conditions.push(`(${ands.join(' AND ')})`)
  }

  // ── filtres communs : extension (nom), rareté, format (banlist) ──
  if (common.set) {
    params.push(common.set)
    conditions.push(`EXISTS (SELECT 1 FROM (${PRINTS_OF}) x WHERE x.set_name = ?)`)
  }
  if (common.rarity) {
    params.push(common.rarity, common.rarity)
    conditions.push(`EXISTS (SELECT 1 FROM (${PRINTS_OF}) x
      LEFT JOIN printing_rarities r ON r.set_code = x.set_code
      WHERE x.rarity = ? OR r.rarity = ?)`)
  }
  if (common.format === 'tcg' || common.format === 'ocg') {
    conditions.push(`(d.banlist_${common.format} IS NULL OR d.banlist_${common.format} <> 'Forbidden')`)
  }

  const where = `WHERE ${conditions.join(' AND ')}`
  return { ftsJoin, where, params, hasFts }
}

// ── search: returns a page of results ───────────────────────
async function search(p: SearchParams): Promise<CardSearchResult[]> {
  const ygo = (await useDatabase()).cards('ygo')
  const { ftsJoin, where, params, hasFts } = buildQuery(p)

  const limit = p.limit ?? 48
  const offset = p.offset ?? 0
  // nom exact d'abord (« Dark Magician » avant « Dark Magician Girl »)
  const orderBy = orderClause(resolvedSort(p, hasFts), {
    name: 'c.name',
    released: 'd.released_at',
    rank: hasFts ? 'cards_fts.rank' : undefined,
    exactFirst: hasFts ? '(c.name = ? COLLATE NOCASE) DESC' : undefined,
  })
  const exact = hasFts && orderBy.includes('(c.name = ?') ? [(p.query ?? '').trim()] : []

  const sql = `
    SELECT c.id, c.name, c.image_url_small AS imageUrl
    FROM cards c
    JOIN ygo_details d ON d.card_id = c.id
    ${ftsJoin}
    ${where}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `
  const rows = await ygo.select<{ id: string; name: string; imageUrl: string }[]>(sql, [
    ...params,
    ...exact,
    limit,
    offset,
  ])

  return rows.map((r) => ({ game: 'ygo', id: r.id, name: r.name, imageUrl: r.imageUrl }))
}

// ── count: total matching cards (for pagination) ────────────
async function count(p: SearchParams): Promise<number> {
  const ygo = (await useDatabase()).cards('ygo')
  const { ftsJoin, where, params } = buildQuery(p)

  const sql = `
    SELECT COUNT(*) AS n
    FROM cards c
    JOIN ygo_details d ON d.card_id = c.id
    ${ftsJoin}
    ${where}
  `
  const rows = await ygo.select<{ n: number }[]>(sql, params)
  return rows[0]?.n ?? 0
}

// raretés dans l'ordre des plus courantes aux plus rares
const RARITY_ORDER = [
  'Common',
  'Short Print',
  'Rare',
  'Super Rare',
  'Ultra Rare',
  'Secret Rare',
  'Ultimate Rare',
  'Ghost Rare',
  'Starlight Rare',
  "Collector's Rare",
  'Quarter Century Secret Rare',
]

async function options(): Promise<SearchOptions> {
  const ygo = (await useDatabase()).cards('ygo')
  const sets = await ygo.select<{ name: string }[]>(
    `SELECT set_name AS name FROM printings GROUP BY set_name ORDER BY set_name COLLATE NOCASE`
  )
  const rarities = await ygo.select<{ rarity: string }[]>(
    `SELECT rarity FROM printings WHERE rarity <> '' UNION SELECT rarity FROM printing_rarities`
  )
  const rank = (r: string) => {
    const i = RARITY_ORDER.indexOf(r)
    return i < 0 ? RARITY_ORDER.length : i
  }
  return {
    // l'extension est désignée par son nom (YGOPRODeck n'a pas de code d'extension)
    sets: sets.map((s) => ({ code: s.name, name: s.name })),
    rarities: rarities
      .map((r) => r.rarity)
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)),
    formats: ygoDeckEngine.rules.formats.filter((f) => f.id !== 'casual'),
  }
}

export const ygoSearchEngine: CardSearchEngine = { search, count, options }

// ============================================================
// FILTER OPTIONS
// Derives the available filter values from the lookup tables
// (and the type column for atomic subtypes), so the UI is always
// in sync with the actual synced data.
// ============================================================

// Known atomic subtype keywords (stable, rarely changes).
// We only surface the ones that actually appear in the data.
const MONSTER_SUBTYPE_KEYWORDS = [
  'Normal',
  'Effect',
  'Fusion',
  'Synchro',
  'Xyz',
  'Link',
  'Pendulum',
  'Ritual',
  'Tuner',
  'Flip',
  'Toon',
  'Spirit',
  'Union',
  'Gemini',
]
const SPELLTRAP_SUBTYPE_KEYWORDS = [
  'Normal',
  'Continuous',
  'Quick-Play',
  'Field',
  'Equip',
  'Ritual',
  'Counter',
]

export interface YgoFilterOptions {
  attributes: string[]
  races: string[]
  archetypes: string[]
  monsterTypes: string[]
  spellTrapTypes: string[]
}

export async function getYgoFilterOptions(): Promise<YgoFilterOptions> {
  const ygo = (await useDatabase()).cards('ygo')

  // simple lookups
  const attributes = await ygo.select<{ value: string }[]>(
    `SELECT value FROM card_attributes ORDER BY value`
  )
  const races = await ygo.select<{ value: string }[]>(`SELECT value FROM card_races ORDER BY value`)
  const archetypes = await ygo.select<{ archetype: string }[]>(
    `SELECT DISTINCT archetype FROM ygo_details
     WHERE archetype IS NOT NULL ORDER BY archetype`
  )

  // derive which atomic subtypes actually appear in the type column
  const allTypes = await ygo.select<{ value: string }[]>(`SELECT value FROM card_types`)
  // insensible à la casse : la donnée écrit « XYZ Monster » (le filtre SQL
  // LIKE l'est aussi pour l'ASCII)
  const typeBlob = allTypes
    .map((t) => t.value)
    .join(' | ')
    .toLowerCase()
  const present = (kw: string) => typeBlob.includes(kw.toLowerCase())

  const monsterTypes = MONSTER_SUBTYPE_KEYWORDS.filter(present)
  const spellTrapTypes = SPELLTRAP_SUBTYPE_KEYWORDS.filter(present)

  return {
    attributes: attributes.map((r) => r.value),
    races: races.map((r) => r.value),
    archetypes: archetypes.map((r) => r.archetype),
    monsterTypes,
    spellTrapTypes,
  }
}

