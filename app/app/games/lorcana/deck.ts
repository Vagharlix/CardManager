import { byCodeUnit } from '~/utils/sort'
import { useDatabase } from '~/composables/useDatabase'
import {
  UNBOUNDED,
  type DeckEngine,
  type DeckRules,
  type CardForPlacement,
  type DeckForIssues,
  type DeckIssue,
} from '~/services/deck/types'

// ============================================================
// LORCANA DECK ENGINE — règles de construction :
//  - 60 cartes au moins ;
//  - 4 copies au plus d'un même nom complet (« Ariel - On Human Legs ») ;
//    exceptions écrites sur la carte (deck_limit : Dalmatian Puppy 99,
//    Microbots illimité) ;
//  - une ou deux encres (une carte bicolore compte pour ses deux encres).
// Formats : Core (tournant), Infinity (toutes les extensions), casual.
// Statuts (card_legality, sur la carte logique) : banned | not_legal.
// ============================================================

const RULES: DeckRules = {
  boards: [{ id: 'main', label: 'Deck', shortLabel: 'Deck', min: 60, max: UNBOUNDED }],
  formats: [
    { id: 'core', label: 'Core Constructed' },
    { id: 'infinity', label: 'Infinity Constructed' },
    { id: 'casual', label: 'Casual (no ban list)' },
  ],
  defaultFormat: 'core',
  defaultMaxCopies: 4,
}

const LOR_MAX_INKS = 2

function deckLimit(card: CardForPlacement): number | null {
  const raw = card.banlist?.deck_limit
  if (raw === undefined || raw === null) return null
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  return n < 0 ? UNBOUNDED : n
}

const inksOf = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

// règle des encres (pure) : `inks` = carte logique → « Amber,Steel »
export function lorcanaIssues(deck: DeckForIssues, inks: Map<string, string>): DeckIssue[] {
  const weight = new Map<string, number>()
  const cards = Object.values(deck).flatMap((list) => list ?? [])
  for (const c of cards)
    for (const ink of inksOf(inks.get(c.root) ?? '')) weight.set(ink, (weight.get(ink) ?? 0) + c.quantity)
  if (weight.size <= LOR_MAX_INKS) return []
  // les deux encres les plus présentes ; les cartes des autres sont en cause
  const keep = new Set(
    [...weight.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, LOR_MAX_INKS)
      .map(([ink]) => ink)
  )
  const outside = cards.filter((c) => inksOf(inks.get(c.root) ?? '').some((i) => !keep.has(i)))
  return [
    {
      code: 'inks',
      message: `${LOR_MAX_INKS} inks at most (this deck uses ${[...weight.keys()].sort(byCodeUnit).join(', ')})`,
      cardIds: outside.map((c) => c.cardId),
    },
  ]
}

async function readInks(roots: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  if (!roots.length) return out
  const db = (await useDatabase()).cards('lorcana')
  for (let i = 0; i < roots.length; i += 500) {
    const part = roots.slice(i, i + 500)
    const rows = await db.select<{ root: string; inks: string }[]>(
      `SELECT root, inks FROM lor_cards WHERE root IN (${part.map(() => '?').join(', ')})`,
      part
    )
    for (const r of rows) out.set(r.root, r.inks)
  }
  return out
}

export const lorcanaDeckEngine: DeckEngine = {
  rules: RULES,

  boardForCard: () => 'main',

  maxCopiesForCard(card, format) {
    const status = format === 'casual' ? undefined : card.banlist?.[format]
    if (status === 'banned' || status === 'not_legal') return 0
    return deckLimit(card) ?? RULES.defaultMaxCopies
  },

  limitLabel(limit, status) {
    if (status === 'banned') return 'banned'
    if (status === 'not_legal') return 'not legal'
    return `max ${limit}`
  },

  limitMessage(limit, status) {
    if (status === 'banned') return 'Card banned in this format'
    if (status === 'not_legal') return 'Card not legal in this format'
    return limit === 1 ? 'Only 1 copy allowed' : `${limit}-copy limit reached`
  },

  async deckIssues(deck) {
    const roots = new Set<string>()
    for (const cards of Object.values(deck)) for (const c of cards ?? []) roots.add(c.root)
    return lorcanaIssues(deck, await readInks([...roots]))
  },
}
