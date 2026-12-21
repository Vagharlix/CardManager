import { useDatabase } from '~/composables/useDatabase'
import { readableText } from '~/games/lorcana/import'
import type { CardBadge, CardDetail, CardFact, CardPrinting } from '~/services/card/detail'

// ============================================================
// Fiche d'une carte Lorcana : l'impression affichée + toutes les
// impressions de la même carte logique (même nom complet : rééditions,
// Enchanted, promos…), caractéristiques et légalités (Core, Infinity).
// Symboles du texte rendus lisibles ({I} → [Ink], {E} → [Exert]…).
// ============================================================

interface Row {
  card_id: string
  root: string
  full_name: string
  set_code: string
  set_name: string
  collector_number: string
  rarity: string | null
  released_at: string | null
  artist: string | null
  flavor: string | null
  layout: string | null
  type: string
  inks: string
  cost: number | null
  inkable: number
  strength: number | null
  willpower: number | null
  lore: number | null
  move_cost: number | null
  classifications: string
  keywords: string
  text: string | null
}

const FORMAT_LABELS: Record<string, string> = { core: 'Core', infinity: 'Infinity' }

export function lorPrintCode(set: string, number: string): string {
  return `${set} #${number}`
}

export async function getLorcanaDetail(id: string): Promise<CardDetail | null> {
  const db = (await useDatabase()).cards('lorcana')
  const rows = await db.select<Row[]>(
    `SELECT p.card_id, p.root, o.full_name, p.set_code, p.set_name, p.collector_number, p.rarity,
            p.released_at, p.artist, p.flavor, p.layout, o.type, o.inks, o.cost, o.inkable,
            o.strength, o.willpower, o.lore, o.move_cost, o.classifications, o.keywords, o.text
     FROM lor_prints p JOIN lor_cards o ON o.root = p.root
     WHERE p.card_id = ?`,
    [id]
  )
  const r = rows[0]
  if (!r) return null

  const prints = await db.select<
    { card_id: string; set_code: string; set_name: string; collector_number: string; rarity: string | null }[]
  >(
    `SELECT card_id, set_code, set_name, collector_number, rarity FROM lor_prints WHERE root = ?
     ORDER BY released_at, set_code, CAST(collector_number AS INTEGER), collector_number`,
    [r.root]
  )
  const printings: CardPrinting[] = prints.map((p) => ({
    id: p.card_id,
    cardId: p.card_id,
    setName: p.rarity && ['Enchanted', 'Epic', 'Iconic'].includes(p.rarity) ? `${p.set_name} · ${p.rarity}` : p.set_name,
    setCode: lorPrintCode(p.set_code, p.collector_number),
    rarity: p.rarity,
    rarities: p.rarity ? [p.rarity] : [],
  }))

  const restrictions = await db.select<{ format: string; status: string }[]>(
    `SELECT format, status FROM card_legality WHERE card_id = ? AND format != 'deck_limit'`,
    [r.root]
  )

  return {
    game: 'lorcana',
    id: r.card_id,
    name: r.full_name,
    legalText: readableText(r.text),
    facts: lorcanaFacts(r),
    badges: lorcanaBadges(restrictions),
    printings,
    artworks: [],
    landscape: r.layout === 'landscape',
  }
}

function lorcanaFacts(r: Row): CardFact[] {
  const n = (v: number | null) => (v === null ? null : String(v))
  const facts: [string, string | null][] = [
    ['Type', r.type],
    ['Ink', r.inks ? r.inks.split(',').join(' / ') : null],
    ['Cost', n(r.cost)],
    ['Inkable', r.inkable ? 'Yes' : 'No'],
    ['Strength', n(r.strength)],
    ['Willpower', n(r.willpower)],
    ['Lore', n(r.lore)],
    ['Move cost', n(r.move_cost)],
    ['Classifications', r.classifications || null],
    ['Keywords', r.keywords || null],
    ['Set', `${r.set_name} (${lorPrintCode(r.set_code, r.collector_number)})`],
    ['Rarity', r.rarity],
    ['Released', r.released_at],
    ['Artist', r.artist],
  ]
  return facts.filter(([, v]) => v).map(([label, value]) => ({ label, value: value! }))
}

function lorcanaBadges(restrictions: { format: string; status: string }[]): CardBadge[] {
  const out: CardBadge[] = []
  for (const { format, status } of restrictions) {
    const label = FORMAT_LABELS[format] ?? format
    if (status === 'banned') out.push({ label: `Banned in ${label}`, color: 'error' })
    else if (status === 'not_legal') out.push({ label: `Not legal in ${label}`, color: 'neutral' })
  }
  return out
}
