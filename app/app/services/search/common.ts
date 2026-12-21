import { useDatabase } from '~/composables/useDatabase'
import type { CardSearchResult, NumericFilter, SearchParams, SearchSort } from './types'

// ============================================================
// Outils communs aux moteurs de recherche.
// ============================================================

const NUMERIC_OPS = new Set(['=', '<', '>', '<=', '>='])

// filtre numérique (coût, PV…) : ignoré si l'opérateur ou la valeur n'est pas valide
export function numericFilter(column: string, f: NumericFilter | undefined, out: string[], params: unknown[]) {
  if (f && NUMERIC_OPS.has(f.op) && Number.isFinite(f.value)) {
    out.push(`${column} ${f.op} ?`)
    params.push(f.value)
  }
}

// texte libre → requête FTS5 sûre : chaque mot entre guillemets, en préfixe
// (« light bol » trouve Lightning Bolt ; apostrophes, tirets, guillemets,
// opérateurs FTS ignorés : jamais d'erreur de syntaxe)
export function ftsMatch(text: string | undefined, columns: string): string | null {
  const words = (text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu)
  if (!words?.length) return null
  return words.map((w) => `${columns} : "${w}"*`).join(' AND ')
}

// tri demandé, résolu : pertinence sans texte = nom
export function resolvedSort(p: SearchParams, ranked: boolean): Exclude<SearchSort, 'relevance'> | 'relevance' {
  const s = p.sort ?? 'relevance'
  return s === 'relevance' && !ranked ? 'name' : s
}

// ORDER BY commun : pertinence (nom exact d'abord, puis rang FTS), nom, date
// de sortie (cartes sans date à la fin)
export function orderClause(
  sort: ReturnType<typeof resolvedSort>,
  cols: { name: string; released: string; rank?: string; exactFirst?: string }
): string {
  const byName = `${cols.name} COLLATE NOCASE`
  if (sort === 'newest') return `(${cols.released} IS NULL), ${cols.released} DESC, ${byName}`
  if (sort === 'oldest') return `(${cols.released} IS NULL), ${cols.released} ASC, ${byName}`
  if (sort === 'relevance' && cols.rank)
    return [cols.exactFirst, cols.rank, byName].filter(Boolean).join(', ')
  return byName
}

// ============================================================
// Jeux stockés par impression (Magic, Riftbound, Lorcana, Pokémon) : une
// ligne par carte logique (`o`), montrée avec son impression par défaut, ou
// avec un filtre d'extension / de rareté, une impression qui y correspond.
// ============================================================

export interface PrintingTables {
  game: string
  cards: string // cartes logiques (alias o)
  prints: string // impressions (alias p)
  key: string // colonne qui relie une impression à sa carte logique
  name: string // nom affiché et trié
  shown: 'ASC' | 'DESC' // impression montrée avec un filtre : la plus ancienne ou la plus récente
}

// requête d'un moteur : le texte (jointure FTS, rang, nom exact d'abord),
// ses filtres propres, puis les filtres sur les impressions
interface PrintingQueryParts {
  ftsJoin: string
  conditions: string[]
  params: unknown[]
  rank?: string // rang FTS, seulement avec un texte
  exactFirst?: string
  exactParams: unknown[]
  printConds: string[]
  printParams: unknown[]
  format?: string
}

interface PrintingQuery {
  ftsJoin: string
  where: string
  params: unknown[]
  rank?: string
  exactFirst?: string
  exactParams: unknown[]
  printConds: string[]
  printParams: unknown[]
}

// ajoute les filtres d'impression et le format (cartes ni bannies ni hors format)
export function printingQuery(t: PrintingTables, q: PrintingQueryParts): PrintingQuery {
  const { conditions, params } = q
  if (q.printConds.length) {
    conditions.push(
      `EXISTS (SELECT 1 FROM ${t.prints} p WHERE p.${t.key} = o.${t.key} AND ${q.printConds.join(' AND ')})`
    )
    params.push(...q.printParams)
  }
  if (q.format) {
    conditions.push(`NOT EXISTS (SELECT 1 FROM card_legality l
      WHERE l.card_id = o.${t.key} AND l.format = ? AND l.status IN ('banned', 'not_legal'))`)
    params.push(q.format)
  }
  return {
    ftsJoin: q.ftsJoin,
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
    rank: q.rank,
    exactFirst: q.exactFirst,
    exactParams: q.exactParams,
    printConds: q.printConds,
    printParams: q.printParams,
  }
}

export async function searchPrintings(
  t: PrintingTables,
  q: PrintingQuery,
  p: SearchParams
): Promise<CardSearchResult[]> {
  const db = (await useDatabase()).cards(t.game)
  const ranked = q.rank !== undefined
  const sort = resolvedSort(p, ranked)
  const order = orderClause(sort, {
    name: t.name,
    // 1re sortie de la carte logique
    released: `(SELECT MIN(r.released_at) FROM ${t.prints} r WHERE r.${t.key} = o.${t.key})`,
    rank: q.rank,
    exactFirst: q.exactFirst,
  })
  const shown = q.printConds.length
    ? `COALESCE((SELECT p.card_id FROM ${t.prints} p WHERE p.${t.key} = o.${t.key} AND ${q.printConds.join(' AND ')}
         ORDER BY (p.card_id = o.default_print) DESC, p.released_at ${t.shown} LIMIT 1), o.default_print)`
    : 'o.default_print'
  const rows = await db.select<{ id: string; name: string }[]>(
    `SELECT ${shown} AS id, ${t.name} AS name FROM ${t.cards} o ${q.ftsJoin} ${q.where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [
      ...(q.printConds.length ? q.printParams : []),
      ...q.params,
      ...(sort === 'relevance' && ranked ? q.exactParams : []),
      p.limit ?? 48,
      p.offset ?? 0,
    ]
  )
  return rows.map((r) => ({ game: t.game, id: r.id, name: r.name, imageUrl: '' }))
}

export async function countPrintings(t: PrintingTables, q: PrintingQuery): Promise<number> {
  const db = (await useDatabase()).cards(t.game)
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM ${t.cards} o ${q.ftsJoin} ${q.where}`,
    q.params
  )
  return rows[0]?.n ?? 0
}
