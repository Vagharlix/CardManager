import { useDatabase } from '~/composables/useDatabase'
import type {
  DeckEngine,
  DeckRules,
  CardForPlacement,
  DeckForIssues,
  DeckIssue,
} from './types'

// ============================================================
// MAGIC DECK ENGINE
// Statuts (card_legality, sur la carte logique) : banned | restricted |
// not_legal ; plus 'deck_limit' (copies max hors règle du format :
// terrains de base et « any number of cards named » → -1, Seven Dwarves → 7).
// Formats à une copie (commander) : 1 exemplaire sauf deck_limit.
// Commander (règles du deck entier, deckIssues) : 1 ou 2 commandants
// (créature légendaire, ou carte qui dit « can be your commander » ; deux :
// Partner, Partner with l'un l'autre, Friends forever, ou « Choose a
// Background » + un Background, Doctor's companion + un Doctor) ;
// 100 cartes tout compris ; identité de couleur de chaque carte comprise
// dans celle des commandants. Autres formats : zone Commander vide.
// ============================================================

const RULES: DeckRules = {
  boards: [
    { id: 'main', label: 'Main Deck', shortLabel: 'Main', min: 60, max: 250 },
    { id: 'side', label: 'Sideboard', shortLabel: 'Side', min: 0, max: 15 },
    { id: 'commander', label: 'Commander', shortLabel: 'Cmdr', min: 0, max: 2, pickable: true },
  ],
  formats: [
    { id: 'casual', label: 'Casual (no restrictions)' },
    { id: 'standard', label: 'Standard' },
    { id: 'pioneer', label: 'Pioneer' },
    { id: 'modern', label: 'Modern' },
    { id: 'legacy', label: 'Legacy' },
    { id: 'vintage', label: 'Vintage' },
    { id: 'pauper', label: 'Pauper' },
    { id: 'commander', label: 'Commander' },
  ],
  defaultFormat: 'casual',
  defaultMaxCopies: 4,
}

const SINGLETON = new Set(['commander'])
const UNLIMITED = 999

function deckLimit(card: CardForPlacement): number | null {
  const raw = card.banlist?.deck_limit
  if (raw === undefined || raw === null) return null
  const n = Number(raw)
  return n < 0 ? UNLIMITED : n
}

export const COMMANDER_DECK = 100

// ce que les règles Commander lisent d'une carte logique (mtg_oracle)
export interface MtgDeckCard {
  oracle_id: string
  name: string
  type_line: string | null
  oracle_text: string | null
  color_identity: string // 'WUBRG'
  keywords: string // 'Flying, Partner'
}

const count = (cards: { quantity: number }[] | undefined) =>
  (cards ?? []).reduce((n, c) => n + c.quantity, 0)

const kw = (c: MtgDeckCard, word: string) =>
  c.keywords
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .includes(word.toLowerCase())

// peut être commandant : créature légendaire (face avant), ou le texte le dit
export function canBeCommander(c: MtgDeckCard): boolean {
  const front = (c.type_line ?? '').split('//')[0] ?? ''
  if (/\bLegendary\b/.test(front) && /\bCreature\b/.test(front)) return true
  if (/can be your commander/i.test(c.oracle_text ?? '')) return true
  // « Background » : seulement avec un commandant qui le demande (cf. pairOk)
  return /\bLegendary\b/.test(front) && /\bBackground\b/.test(front)
}

const escapeRe = (s: string) => s.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&')

// deux commandants autorisés ensemble
export function pairOk(a: MtgDeckCard, b: MtgDeckCard): boolean {
  const text = (c: MtgDeckCard) => c.oracle_text ?? ''
  const partnerWith = (x: MtgDeckCard, y: MtgDeckCard) =>
    new RegExp('Partner with ' + escapeRe(y.name), 'i').test(text(x))
  if (partnerWith(a, b) && partnerWith(b, a)) return true
  const plainPartner = (c: MtgDeckCard) => kw(c, 'Partner') && !/Partner with/i.test(text(c))
  if (plainPartner(a) && plainPartner(b)) return true
  if (kw(a, 'Friends forever') && kw(b, 'Friends forever')) return true
  const background = (c: MtgDeckCard) => /\bBackground\b/.test(c.type_line ?? '')
  const choosesBg = (c: MtgDeckCard) => /Choose a Background/i.test(text(c))
  if ((choosesBg(a) && background(b)) || (choosesBg(b) && background(a))) return true
  const doctor = (c: MtgDeckCard) => /\bTime Lord Doctor\b/.test(c.type_line ?? '')
  const companion = (c: MtgDeckCard) => kw(c, "Doctor's companion")
  return (companion(a) && doctor(b)) || (companion(b) && doctor(a))
}

// règles du deck entier (pures) : `info` = carte logique → caractéristiques
export function mtgIssues(
  deck: DeckForIssues,
  format: string,
  info: Map<string, MtgDeckCard>
): DeckIssue[] {
  const issues: DeckIssue[] = []
  const commanders = deck.commander ?? []
  if (format !== 'commander') {
    if (commanders.length)
      issues.push({
        code: 'zone',
        message: 'The Commander zone is only used in Commander decks',
        cardIds: commanders.map((c) => c.cardId),
      })
    return issues
  }

  const n = count(commanders)
  if (n === 0)
    issues.push({
      code: 'commander',
      message: 'Choose your commander (menu of a card → Move to Commander)',
    })
  else if (n > 2) issues.push({ code: 'commander', message: 'Two commanders at most' })

  const cmdInfo = commanders.map((c) => ({ c, i: info.get(c.root) }))
  const notCommander = cmdInfo.filter(({ i }) => i && !canBeCommander(i))
  if (notCommander.length)
    issues.push({
      code: 'commander-type',
      message: `Not a legendary creature: ${notCommander.map(({ c }) => c.name).join(', ')}`,
      cardIds: notCommander.map(({ c }) => c.cardId),
    })
  if (n === 2) {
    const [a, b] = cmdInfo
    if (a?.i && b?.i && !pairOk(a.i, b.i))
      issues.push({
        code: 'partner',
        message: `${a.c.name} and ${b.c.name} can't be commanders together (they need Partner, Friends forever or a Background)`,
        cardIds: [a.c.cardId, b.c.cardId],
      })
  }

  const total = count(deck.main) + n
  if (total !== COMMANDER_DECK)
    issues.push({
      code: 'main',
      message: `Commander decks have exactly ${COMMANDER_DECK} cards, commander included (now ${total})`,
    })

  // identité de couleur : chaque carte ⊂ celle des commandants
  if (n > 0 && cmdInfo.every(({ i }) => i)) {
    const identity = new Set(cmdInfo.flatMap(({ i }) => [...i!.color_identity]))
    const outside: { cardId: string; name: string }[] = []
    for (const c of [...(deck.main ?? []), ...(deck.side ?? [])]) {
      const ci = info.get(c.root)
      if (ci && ![...ci.color_identity].every((x) => identity.has(x))) outside.push(c)
    }
    if (outside.length)
      issues.push({
        code: 'identity',
        message: `Outside your commander's color identity (${identity.size ? [...identity].join('') : 'colorless'}): ${[...new Set(outside.map((c) => c.name))].join(', ')}`,
        cardIds: outside.map((c) => c.cardId),
      })
  }
  return issues
}

async function readInfo(roots: string[]): Promise<Map<string, MtgDeckCard>> {
  const out = new Map<string, MtgDeckCard>()
  if (!roots.length) return out
  const db = (await useDatabase()).cards('mtg')
  for (let i = 0; i < roots.length; i += 500) {
    const part = roots.slice(i, i + 500)
    const rows = await db.select<MtgDeckCard[]>(
      `SELECT oracle_id, name, type_line, oracle_text, color_identity, keywords FROM mtg_oracle
       WHERE oracle_id IN (${part.map(() => '?').join(', ')})`,
      part
    )
    for (const r of rows) out.set(r.oracle_id, { ...r, color_identity: r.color_identity ?? '', keywords: r.keywords ?? '' })
  }
  return out
}

export const mtgDeckEngine: DeckEngine = {
  rules: RULES,

  // un commandant se choisit (déplacement), jamais automatiquement
  boardForCard: () => 'main',

  maxCopiesForCard(card, format) {
    const status = format === 'casual' ? undefined : card.banlist?.[format]
    if (status === 'banned' || status === 'not_legal') return 0
    if (status === 'restricted') return 1
    const own = deckLimit(card)
    if (own !== null) return own
    return SINGLETON.has(format) ? 1 : RULES.defaultMaxCopies
  },

  limitLabel(limit, status) {
    if (status === 'banned') return 'banned'
    if (status === 'not_legal') return 'not legal'
    if (status === 'restricted') return 'restricted (1)'
    return `max ${limit}`
  },

  limitMessage(limit, status) {
    if (status === 'banned') return 'Card banned in this format'
    if (status === 'not_legal') return 'Card not legal in this format'
    if (status === 'restricted') return 'Card restricted to 1 copy'
    return limit === 1 ? 'Only 1 copy allowed in this format' : `${limit}-copy limit reached`
  },

  // Commander : la taille se vérifie sur le deck entier (deckIssues) ;
  // zone Commander hors Commander : signalée par deckIssues (« zone »)
  boardSize(board, format) {
    if (board === 'commander' || format === 'commander') return null
    const b = RULES.boards.find((x) => x.id === board)
    return b ? { min: b.min, max: b.max } : null
  },

  async deckIssues(deck, format) {
    if (format !== 'commander') return mtgIssues(deck, format, new Map())
    const roots = new Set<string>()
    for (const cards of Object.values(deck)) for (const c of cards ?? []) roots.add(c.root)
    return mtgIssues(deck, format, await readInfo([...roots]))
  },
}
