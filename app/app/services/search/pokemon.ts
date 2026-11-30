import { useDatabase } from '~/composables/useDatabase'
import { pokemonDeckEngine } from '~/services/deck/pokemon'
import { PK_RARITIES } from '~/services/pokemonData/import'
import { NUMERIC_OPS, ftsMatch, orderClause, resolvedSort } from './common'
import type {
  CardSearchEngine,
  CardSearchResult,
  NumericFilter,
  SearchOptions,
  SearchParams,
} from './types'

// ============================================================
// RECHERCHE POKÉMON — une ligne par carte logique (pk_cards), montrée avec
// son impression par défaut (avec un filtre d'extension ou de rareté : une
// impression de cette extension / de cette rareté). Texte via FTS5 (nom, ou
// talents / attaques / effet) ; filtres : catégorie, types, stade, type de
// Dresseur, PV, retraite, marque de règlement ; filtres communs ; tri.
// ============================================================

export interface PokemonFilters {
  category?: string // Pokemon | Trainer | Energy
  types?: string[] // 'Fire', 'Water'… (OU)
  stage?: string // Basic | Stage1 | Stage2 | VSTAR | VMAX…
  trainerType?: string // Supporter | Item | Tool | Stadium
  hp?: NumericFilter
  retreat?: NumericFilter
  regulation?: string // marque de règlement d'une impression : 'G', 'H'…
}

export const PK_STAGES = ['Basic', 'Stage1', 'Stage2', 'VSTAR', 'VMAX', 'MEGA', 'BREAK', 'LEVEL-UP', 'V-UNION']
export const PK_TRAINER_TYPES = ['Supporter', 'Item', 'Tool', 'Stadium']

function numeric(column: string, f: NumericFilter | undefined, out: string[], params: unknown[]) {
  if (f && NUMERIC_OPS.has(f.op) && Number.isFinite(f.value)) {
    out.push(`${column} ${f.op} ?`)
    params.push(f.value)
  }
}

function buildQuery(p: SearchParams) {
  const f = (p.filters ?? {}) as PokemonFilters
  const common = p.common ?? {}
  const conditions: string[] = []
  const params: unknown[] = []
  let ftsJoin = ''

  const match = ftsMatch(p.query, p.field === 'effect' ? 'text' : 'name')
  if (match) {
    ftsJoin = `JOIN pk_cards_fts ON pk_cards_fts.rowid = o.rowid AND pk_cards_fts MATCH ?`
    params.push(match)
  }
  if (f.category) {
    conditions.push(`o.category = ?`)
    params.push(f.category)
  }
  if (f.types?.length) {
    conditions.push(`(${f.types.map(() => `(',' || o.types || ',') LIKE ?`).join(' OR ')})`)
    params.push(...f.types.map((t) => `%,${t},%`))
  }
  if (f.stage) {
    conditions.push(`o.stage = ?`)
    params.push(f.stage)
  }
  if (f.trainerType) {
    conditions.push(`o.trainer_type = ?`)
    params.push(f.trainerType)
  }
  numeric('o.hp', f.hp, conditions, params)
  numeric('o.retreat', f.retreat, conditions, params)
  const printConds: string[] = []
  const printParams: unknown[] = []
  if (f.regulation) {
    printConds.push(`p.regulation_mark = ?`)
    printParams.push(f.regulation.toUpperCase())
  }
  if (common.set) {
    printConds.push(`p.set_id = ?`)
    printParams.push(common.set)
  }
  if (common.rarity) {
    printConds.push(`p.rarity = ? COLLATE NOCASE`)
    printParams.push(common.rarity)
  }
  if (printConds.length) {
    conditions.push(`EXISTS (SELECT 1 FROM pk_prints p WHERE p.root = o.root AND ${printConds.join(' AND ')})`)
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

const FIRST_RELEASE = `(SELECT MIN(r.released_at) FROM pk_prints r WHERE r.root = o.root)`

async function search(p: SearchParams): Promise<CardSearchResult[]> {
  const db = (await useDatabase()).cards('pokemon')
  const { ftsJoin, where, params, ranked, exact, printConds, printParams } = buildQuery(p)
  const sort = resolvedSort(p, ranked)
  const order = orderClause(sort, {
    name: 'o.name',
    released: FIRST_RELEASE,
    rank: ranked ? 'pk_cards_fts.rank' : undefined,
    exactFirst: ranked ? '(o.name = ? COLLATE NOCASE) DESC' : undefined,
  })
  const shown = printConds.length
    ? `COALESCE((SELECT p.card_id FROM pk_prints p WHERE p.root = o.root AND ${printConds.join(' AND ')}
         ORDER BY (p.card_id = o.default_print) DESC, p.released_at DESC LIMIT 1), o.default_print)`
    : 'o.default_print'
  const rows = await db.select<{ id: string; name: string }[]>(
    `SELECT ${shown} AS id, o.name FROM pk_cards o ${ftsJoin} ${where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [
      ...(printConds.length ? printParams : []),
      ...params,
      ...(sort === 'relevance' && ranked ? [exact] : []),
      p.limit ?? 48,
      p.offset ?? 0,
    ]
  )
  return rows.map((r) => ({ game: 'pokemon', id: r.id, name: r.name, imageUrl: '' }))
}

async function count(p: SearchParams): Promise<number> {
  const db = (await useDatabase()).cards('pokemon')
  const { ftsJoin, where, params } = buildQuery(p)
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM pk_cards o ${ftsJoin} ${where}`,
    params
  )
  return rows[0]?.n ?? 0
}

// marques de règlement présentes (filtre), les plus récentes d'abord
export async function pokemonRegulationMarks(): Promise<string[]> {
  const db = (await useDatabase()).cards('pokemon')
  const rows = await db.select<{ m: string }[]>(
    `SELECT DISTINCT regulation_mark AS m FROM pk_prints WHERE regulation_mark IS NOT NULL ORDER BY m DESC`
  )
  return rows.map((r) => r.m)
}

async function options(): Promise<SearchOptions> {
  const db = (await useDatabase()).cards('pokemon')
  const sets = await db.select<{ code: string; name: string }[]>(
    `SELECT id AS code, name FROM pk_sets
     WHERE id IN (SELECT DISTINCT set_id FROM pk_prints) ORDER BY released_at DESC, id`
  )
  const present = (
    await db.select<{ rarity: string; n: number }[]>(
      `SELECT rarity, COUNT(*) AS n FROM pk_prints WHERE rarity IS NOT NULL GROUP BY rarity`
    )
  ).map((r) => r.rarity)
  const rank = (r: string) => {
    const i = PK_RARITIES.findIndex((x) => x.toLowerCase() === r.toLowerCase())
    return i < 0 ? PK_RARITIES.length : i
  }
  return {
    sets: sets.map((s) => ({ code: s.code, name: `${s.name} (${s.code})` })),
    rarities: present.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)),
    formats: pokemonDeckEngine.rules.formats.filter((f) => f.id !== 'casual'),
  }
}

export const pokemonSearchEngine: CardSearchEngine = { search, count, options }
