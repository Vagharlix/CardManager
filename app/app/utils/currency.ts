// ============================================================
// Devises des prix (module feuille, sans dépendance : importé par les
// réglages comme par le service des prix, sans cycle d'imports).
// ============================================================

export type Currency = 'eur' | 'usd'
export const CURRENCIES: Currency[] = ['eur', 'usd']

export const CURRENCY_LABELS: Record<Currency, string> = {
  eur: 'Euro (€) · Cardmarket',
  usd: 'US dollar ($) · TCGplayer',
}

// devise par défaut d'un nouvel utilisateur : l'euro en Europe, le dollar ailleurs
export function defaultCurrency(
  language = typeof navigator !== 'undefined' ? navigator.language : ''
): Currency {
  return /^(fr|de|es|it|nl|pt|pl|fi|el|sk|sl|et|lv|lt|mt|ga|hr|ro|bg|cs|da|sv|hu)\b/i.test(
    language
  )
    ? 'eur'
    : 'usd'
}

// « €12.34 » / « $12.34 » (interface en anglais)
export function formatPrice(amount: number, currency: Currency): string {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency.toUpperCase()}`
  }
}
