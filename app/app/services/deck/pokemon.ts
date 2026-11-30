import { useDatabase } from '~/composables/useDatabase'
import type { DeckEngine, DeckRules, CardForPlacement, DeckForIssues, DeckIssue } from './types'

// ============================================================
// POKÉMON DECK ENGINE — règles de construction :
//  - exactement 60 cartes ;
//  - 4 copies au plus d'un même NOM (toutes cartes de ce nom confondues :
//    deux « Pikachu » d'extensions différentes comptent ensemble), sauf
//    les Énergies de base (illimitées) ;
//  - 1 carte ACE SPEC au plus, 1 Pokémon Radieux au plus ;
//  - au moins un Pokémon de base.
// Formats : Standard, Expanded, casual (Unlimited). Statut : not_legal.
// ============================================================

const RULES: DeckRules = {
  boards: [{ id: 'main', label: 'Deck', shortLabel: 'Deck', min: 60, max: 60 }],
  formats: [
    { id: 'standard', label: 'Standard' },
    { id: 'expanded', label: 'Expanded' },
    { id: 'casual', label: 'Casual (any card)' },
  ],
  defaultFormat: 'standard',
  defaultMaxCopies: 4,
}

export const PK_SAME_NAME = 4
const UNLIMITED = 999

function deckLimit(card: CardForPlacement): number | null {
  const raw = card.banlist?.deck_limit
  if (raw === undefined || raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? (n < 0 ? UNLIMITED : n) : null
}

// ce que les règles lisent d'une carte logique
export interface PkDeckCard {
  root: string
  name: string
  category: string
  stage: string | null
  energy_type: string | null
  ace_spec: number
  radiant: number
}

const count = (cards: { quantity: number }[]) => cards.reduce((n, c) => n + c.quantity, 0)

// règles du deck entier (pures)
export function pokemonIssues(deck: DeckForIssues, info: Map<string, PkDeckCard>): DeckIssue[] {
  const issues: DeckIssue[] = []
  const cards = Object.values(deck).flatMap((l) => l ?? [])
  // même nom (Énergies de base exceptées)
  const byName = new Map<string, typeof cards>()
  for (const c of cards) {
    const i = info.get(c.root)
    if (!i || (i.category === 'Energy' && i.energy_type === 'Normal')) continue
    const key = i.name.toLowerCase()
    byName.set(key, [...(byName.get(key) ?? []), c])
  }
  for (const list of byName.values()) {
    const n = count(list)
    if (n > PK_SAME_NAME)
      issues.push({
        code: 'name',
        message: `${n} cards named ${info.get(list[0]!.root)!.name}: ${PK_SAME_NAME} at most`,
        cardIds: list.map((c) => c.cardId),
      })
  }
  const ace = cards.filter((c) => info.get(c.root)?.ace_spec)
  if (count(ace) > 1)
    issues.push({
      code: 'ace-spec',
      message: `${count(ace)} ACE SPEC cards: 1 at most`,
      cardIds: ace.map((c) => c.cardId),
    })
  const radiant = cards.filter((c) => info.get(c.root)?.radiant)
  if (count(radiant) > 1)
    issues.push({
      code: 'radiant',
      message: `${count(radiant)} Radiant Pokémon: 1 at most`,
      cardIds: radiant.map((c) => c.cardId),
    })
  if (
    cards.length &&
    !cards.some((c) => {
      const i = info.get(c.root)
      return i?.category === 'Pokemon' && i.stage === 'Basic'
    })
  )
    issues.push({ code: 'basic', message: 'A deck needs at least one Basic Pokémon' })
  return issues
}

async function readInfo(roots: string[]): Promise<Map<string, PkDeckCard>> {
  const out = new Map<string, PkDeckCard>()
  if (!roots.length) return out
  const db = (await useDatabase()).cards('pokemon')
  for (let i = 0; i < roots.length; i += 500) {
    const part = roots.slice(i, i + 500)
    const rows = await db.select<PkDeckCard[]>(
      `SELECT root, name, category, stage, energy_type, ace_spec, radiant FROM pk_cards
       WHERE root IN (${part.map(() => '?').join(', ')})`,
      part
    )
    for (const r of rows) out.set(r.root, r)
  }
  return out
}

export const pokemonDeckEngine: DeckEngine = {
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
    return `${limit}-copy limit reached`
  },

  async deckIssues(deck) {
    const roots = new Set<string>()
    for (const cards of Object.values(deck)) for (const c of cards ?? []) roots.add(c.root)
    return pokemonIssues(deck, await readInfo([...roots]))
  },
}
