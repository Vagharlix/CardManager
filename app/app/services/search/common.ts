import type { SearchParams, SearchSort } from './types'

// ============================================================
// Outils communs aux moteurs de recherche.
// ============================================================

export const NUMERIC_OPS = new Set(['=', '<', '>', '<=', '>='])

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
