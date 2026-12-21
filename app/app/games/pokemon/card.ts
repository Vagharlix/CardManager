import { useDatabase } from '~/composables/useDatabase'
import type { CardBadge, CardDetail, CardFact, CardPrinting } from '~/services/card/detail'

// ============================================================
// Fiche d'une carte Pokémon : l'impression affichée + toutes les
// impressions de la même carte logique (rééditions identiques), les
// caractéristiques (PV, types, faiblesse, retraite…), talents et attaques,
// légalités (Standard, Expanded).
// ============================================================

interface Row {
  card_id: string
  root: string
  name: string
  set_id: string
  set_code: string | null
  lang: string
  set_name: string
  local_id: string
  set_official: number | null
  rarity: string | null
  regulation_mark: string | null
  illustrator: string | null
  released_at: string | null
  variants: string | null
  category: string
  stage: string | null
  trainer_type: string | null
  energy_type: string | null
  hp: number | null
  types: string
  retreat: number | null
  evolve_from: string | null
  weaknesses: string | null
  resistances: string | null
  text: string | null
  ace_spec: number
  radiant: number
}

const FORMAT_LABELS: Record<string, string> = { standard: 'Standard', expanded: 'Expanded' }
const STAGE_LABELS: Record<string, string> = { Stage1: 'Stage 1', Stage2: 'Stage 2' }

// « sv03.5 025/165 », « base1 58/102 » : la taille prend la largeur du numéro
// (comme imprimé sur la carte)
export function pkPrintCode(set: string, number: string, official: number | null): string {
  if (!official) return `${set} ${number}`
  const total = /^\d+$/.test(number) ? String(official).padStart(number.length, '0') : String(official)
  return `${set} ${number}/${total}`
}

export async function getPokemonDetail(id: string): Promise<CardDetail | null> {
  const db = (await useDatabase()).cards('pokemon')
  const rows = await db.select<Row[]>(
    `SELECT p.card_id, p.root, o.name, p.set_id, p.set_code, p.lang, p.set_name, p.local_id, p.set_official, p.rarity,
            p.regulation_mark, p.illustrator, p.released_at, p.variants, o.category, o.stage,
            o.trainer_type, o.energy_type, o.hp, o.types, o.retreat, o.evolve_from, o.weaknesses,
            o.resistances, o.text, o.ace_spec, o.radiant
     FROM pk_prints p JOIN pk_cards o ON o.root = p.root
     WHERE p.card_id = ?`,
    [id]
  )
  const r = rows[0]
  if (!r) return null

  const prints = await db.select<
    {
      card_id: string
      set_id: string
      set_code: string | null
      set_name: string
      local_id: string
      set_official: number | null
      rarity: string | null
    }[]
  >(
    `SELECT card_id, set_id, set_code, set_name, local_id, set_official, rarity FROM pk_prints WHERE root = ?
     ORDER BY released_at, set_id, CAST(local_id AS INTEGER), local_id`,
    [r.root]
  )
  const printings: CardPrinting[] = prints.map((p) => ({
    id: p.card_id,
    cardId: p.card_id,
    setName: p.set_name,
    setCode: pkPrintCode(p.set_code ?? p.set_id, p.local_id, p.set_official),
    rarity: p.rarity,
    rarities: p.rarity ? [p.rarity] : [],
  }))

  const restrictions = await db.select<{ format: string; status: string }[]>(
    `SELECT format, status FROM card_legality WHERE card_id = ? AND format != 'deck_limit'`,
    [r.root]
  )
  // nom de l'impression dans les autres langues
  const names = await db.select<{ lang: string; name: string }[]>(
    `SELECT lang, name FROM pk_names WHERE card_id = ? AND name != ? ORDER BY lang`,
    [r.card_id, r.name]
  )

  return {
    game: 'pokemon',
    id: r.card_id,
    name: r.name,
    legalText: r.text,
    facts: pokemonFacts(r, names),
    badges: pokemonBadges(r, restrictions),
    printings,
    artworks: [],
  }
}

const LANG_LABELS: Record<string, string> = {
  fr: 'French',
  de: 'German',
  it: 'Italian',
  es: 'Spanish',
  pt: 'Portuguese',
  ja: 'Japanese',
  ko: 'Korean',
  'zh-tw': 'Chinese (Traditional)',
  'zh-cn': 'Chinese (Simplified)',
  th: 'Thai',
  id: 'Indonesian',
}

function pokemonFacts(r: Row, names: { lang: string; name: string }[]): CardFact[] {
  const kind =
    r.category === 'Pokemon'
      ? ['Pokémon', r.stage ? (STAGE_LABELS[r.stage] ?? r.stage) : null]
      : r.category === 'Trainer'
        ? ['Trainer', r.trainer_type]
        : ['Energy', r.energy_type === 'Normal' ? 'Basic' : r.energy_type]
  const facts: [string, string | null][] = [
    ['Category', kind.filter(Boolean).join(' · ')],
    ['HP', r.hp === null ? null : String(r.hp)],
    ['Type', r.types ? r.types.split(',').join(' / ') : null],
    ['Evolves from', r.evolve_from],
    ['Weakness', r.weaknesses],
    ['Resistance', r.resistances],
    ['Retreat', r.retreat === null ? null : String(r.retreat)],
    ['Set', `${r.set_name} (${pkPrintCode(r.set_code ?? r.set_id, r.local_id, r.set_official)})`],
    // impressions asiatiques : extensions propres à l'Asie
    ['Edition', r.lang === 'en' ? null : `Asian (${LANG_LABELS[r.lang] ?? r.lang})`],
    [
      'Other names',
      names.length ? names.map((n) => `${n.name} (${LANG_LABELS[n.lang] ?? n.lang})`).join(' · ') : null,
    ],
    ['Rarity', r.rarity],
    ['Regulation mark', r.regulation_mark],
    ['Released', r.released_at],
    ['Illustrator', r.illustrator],
  ]
  return facts.filter(([, v]) => v).map(([label, value]) => ({ label, value: value! }))
}

function pokemonBadges(r: Row, restrictions: { format: string; status: string }[]): CardBadge[] {
  const out: CardBadge[] = []
  for (const { format, status } of restrictions)
    if (status === 'not_legal' || status === 'banned')
      out.push({
        label: `${status === 'banned' ? 'Banned' : 'Not legal'} in ${FORMAT_LABELS[format] ?? format}`,
        color: status === 'banned' ? 'error' : 'neutral',
      })
  if (r.ace_spec) out.push({ label: 'ACE SPEC (1 per deck)', color: 'warning' })
  if (r.radiant) out.push({ label: 'Radiant (1 per deck)', color: 'warning' })
  return out
}
