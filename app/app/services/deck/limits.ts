import { UNBOUNDED, type CardForPlacement, type DeckEngine } from './types'

// limite propre à une carte (card_meta deck_limit) : négative = illimitée,
// absente ou illisible = limite du jeu
function deckLimit(card: CardForPlacement): number | null {
  const raw = card.banlist?.deck_limit
  if (raw === undefined || raw === null) return null
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  return n < 0 ? UNBOUNDED : n
}

// limites d'un jeu dont la liste ne connaît que « banned » et « not_legal »
// (Lorcana, Pokémon) ; oneCopy = message quand la limite est d'une copie
export function banListLimits(
  defaultMax: number,
  oneCopy: string
): Pick<DeckEngine, 'maxCopiesForCard' | 'limitLabel' | 'limitMessage'> {
  return {
    maxCopiesForCard(card, format) {
      const status = format === 'casual' ? undefined : card.banlist?.[format]
      if (status === 'banned' || status === 'not_legal') return 0
      return deckLimit(card) ?? defaultMax
    },

    limitLabel(limit, status) {
      if (status === 'banned') return 'banned'
      if (status === 'not_legal') return 'not legal'
      return `max ${limit}`
    },

    limitMessage(limit, status) {
      if (status === 'banned') return 'Card banned in this format'
      if (status === 'not_legal') return 'Card not legal in this format'
      return limit === 1 ? oneCopy : `${limit}-copy limit reached`
    },
  }
}
