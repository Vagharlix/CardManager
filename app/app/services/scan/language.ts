// ============================================================
// LANGUE D'UNE CARTE DEVINÉE D'APRÈS SON TEXTE (scan) — pour les jeux qui
// n'impriment pas de code de langue lisible (Riftbound, Pokémon), ou quand
// le code n'a pas été lu. Mots courants du texte de règles par langue ;
// écritures (japonais, coréen, chinois) reconnues à leurs caractères.
// Prudent : rien tant que le texte ne penche pas nettement d'un côté.
// ============================================================

const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'you', 'your', 'of', 'to', 'this', 'card', 'target', 'each', 'when', 'if',
    'from', 'with', 'that', 'can', 'may', 'its', 'deal', 'damage', 'turn', 'draw', 'opponent',
    'play', 'it', 'an', 'all', 'until', 'end', 'gets', 'into', 'one'],
  fr: ['le', 'les', 'des', 'du', 'et', 'vous', 'votre', 'une', 'un', 'cette', 'carte', 'cible',
    'chaque', 'quand', 'est', 'au', 'aux', 'sur', 'pour', 'qui', 'ce', 'tour', 'adversaire',
    'dégâts', 'piochez', 'joueur', 'vos', 'jusqu', 'fin', 'peut'],
  de: ['der', 'die', 'das', 'und', 'du', 'deine', 'dein', 'deinen', 'eine', 'ein', 'karte', 'ziel',
    'jede', 'jeden', 'wenn', 'ist', 'mit', 'auf', 'von', 'zu', 'für', 'schaden', 'zug', 'gegner',
    'ziehe', 'nicht', 'sie', 'bis', 'zum', 'ende'],
  es: ['el', 'los', 'las', 'del', 'y', 'tu', 'una', 'esta', 'carta', 'objetivo', 'cada', 'cuando',
    'con', 'por', 'para', 'que', 'daño', 'turno', 'oponente', 'roba', 'tus', 'hasta', 'final',
    'puede', 'jugador'],
  it: ['il', 'gli', 'di', 'della', 'del', 'e', 'tua', 'tuo', 'questa', 'carta', 'bersaglio', 'ogni',
    'quando', 'se', 'è', 'con', 'per', 'che', 'danno', 'turno', 'avversario', 'pesca', 'fino',
    'alla', 'fine', 'può', 'giocatore'],
  pt: ['o', 'os', 'do', 'da', 'e', 'você', 'seu', 'sua', 'um', 'uma', 'esta', 'carta', 'alvo',
    'cada', 'quando', 'se', 'é', 'em', 'com', 'por', 'para', 'que', 'dano', 'turno', 'oponente',
    'compre', 'até', 'final', 'pode', 'jogador'],
}

const SETS = Object.fromEntries(Object.entries(STOPWORDS).map(([l, w]) => [l, new Set(w)]))

// langue du texte, parmi `allowed` (langues du jeu) ; null = pas assez sûr
export function guessLanguage(text: string, allowed?: string[]): string | null {
  const ok = (l: string) => !allowed || allowed.includes(l)
  // écritures : quelques caractères suffisent
  const kana = (text.match(/[぀-ヿ]/g) ?? []).length
  const hangul = (text.match(/[가-힯]/g) ?? []).length
  const han = (text.match(/[一-鿿]/g) ?? []).length
  if (kana >= 3 && ok('ja')) return 'ja'
  if (hangul >= 3 && ok('ko')) return 'ko'
  if (han >= 4 && !kana && ok('zh')) return 'zh'

  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? []
  const scores: [string, number][] = Object.entries(SETS)
    .filter(([l]) => ok(l))
    .map(([l, set]) => [l, words.filter((w) => set.has(w)).length])
  scores.sort((a, b) => b[1] - a[1])
  const [best, second] = scores
  if (!best || best[1] < 3) return null
  if (second && best[1] < second[1] * 1.5 + 1) return null
  return best[0]
}
