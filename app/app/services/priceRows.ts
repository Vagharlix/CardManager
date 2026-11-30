import type { Currency } from '~/utils/currency'

// ============================================================
// Lignes de prix écrites par les sources de données (module feuille, sans
// dépendance vers les modules de jeu : importé par les importeurs de chaque
// jeu sans cycle d'imports). Lecture et écriture : services/prices.
// ============================================================

export interface PriceWrite {
  cardId: string
  printing?: string
  currency: Currency
  normal: number | null
  foil: number | null
  source: string
}

// nombre lu dans une source (« 0.25 », 0.25, null, « », 0 → null)
export function priceNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}
