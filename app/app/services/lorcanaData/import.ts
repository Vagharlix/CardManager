import { hashString } from '~/utils/hash'
import { priceNumber, type PriceWrite } from '~/services/priceRows'

// ============================================================
// IMPORT LORCANA (pur, sans base) — données de Lorcast (api.lorcast.com :
// gratuit, sans clé ; « 50 à 100 ms entre deux requêtes ») :
//  - /v0/sets : les extensions (code, nom, date de sortie) ;
//  - /v0/sets/<code>/cards : toutes les impressions d'une extension.
// Une carte = une impression (id « crd_… ») ; carte logique = nom complet
// normalisé (« ariel - on human legs »).
// ============================================================

export interface LorcastSet {
  id?: string
  code: string // '1', 'P1', 'D23'
  name: string
  released_at?: string | null
}

export interface LorcastCard {
  id: string
  name: string
  version?: string | null
  layout?: string | null // normal | landscape
  released_at?: string | null
  image_uris?: { digital?: { small?: string; normal?: string; large?: string } }
  cost?: number | null
  inkwell?: boolean | null
  ink?: string | null
  inks?: string[] | null
  type?: string[] | null
  classifications?: string[] | null
  text?: string | null
  keywords?: string[] | null
  move_cost?: number | null
  strength?: number | null
  willpower?: number | null
  lore?: number | null
  rarity?: string | null
  illustrators?: string[] | null
  collector_number: string
  lang?: string | null
  flavor_text?: string | null
  tcgplayer_id?: number | null
  legalities?: { core?: string | null; infinity?: string | null } | null
  set: { code: string; name: string }
  prices?: { usd?: string | null; usd_foil?: string | null } | null
}

export const LOR_INKS = ['Amber', 'Amethyst', 'Emerald', 'Ruby', 'Sapphire', 'Steel'] as const
export const LOR_TYPES = ['Character', 'Action', 'Song', 'Item', 'Location'] as const
export const LOR_FORMATS = ['core', 'infinity'] as const
// ordre des raretés (filtre de recherche)
export const LOR_RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Super Rare',
  'Legendary',
  'Epic',
  'Enchanted',
  'Iconic',
  'Promo',
]
// variantes d'illustration d'une carte (jamais l'impression par défaut)
const ALT_RARITIES = new Set(['Enchanted', 'Epic', 'Iconic', 'Promo'])

const IMAGE_PREFIX = 'https://cards.lorcast.io/card/digital/small/'

// « Super_rare » → « Super Rare »
export function rarityLabel(r: string | null | undefined): string | null {
  if (!r) return null
  return r
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

const norm = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[‐-―]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

// nom complet (« Ariel - On Human Legs ») et sa forme normalisée (carte logique)
export function fullName(name: string, version?: string | null): string {
  return version ? `${name} - ${version}` : name
}
export function rootOf(name: string, version?: string | null): string {
  return norm(fullName(name, version))
}

// « You may have up to 99 copies of … in your deck » → 99 ;
// « You may have any number of cards named … » → -1
export function deckLimitOf(text: string | null | undefined): number | null {
  if (!text) return null
  if (/may have any number of cards named/i.test(text)) return -1
  const m = /may have up to (\d+) copies of/i.exec(text)
  return m ? Number(m[1]) : null
}

// indice d'image : « crd_….avif?1709690747 » (sans l'adresse du serveur)
export function imageHint(card: LorcastCard): string | null {
  const url = card.image_uris?.digital?.small
  if (!url?.startsWith(IMAGE_PREFIX)) return null
  const rest = url.slice(IMAGE_PREFIX.length)
  return /^[A-Za-z0-9_.?=-]+$/.test(rest) ? rest : null
}

export interface CardRow {
  root: string
  name: string
  version: string | null
  fullName: string
  type: string // « Character », « Action · Song »
  types: string // 'Action,Song'
  inks: string // 'Amber' | 'Amethyst,Sapphire'
  cost: number | null
  inkable: boolean
  strength: number | null
  willpower: number | null
  lore: number | null
  moveCost: number | null
  classifications: string
  keywords: string
  text: string | null
  deckLimit: number | null
}

export interface PrintRow {
  id: string
  root: string
  setCode: string
  setName: string
  collectorNumber: string
  rarity: string | null
  lang: string | null
  artist: string | null
  flavor: string | null
  tcgplayerId: number | null
  releasedAt: string | null
  layout: string | null
  imageHint: string | null
}

export interface LegalityRow {
  root: string
  format: string // core | infinity
  status: string // banned | not_legal
}

export interface LorcanaData {
  prints: PrintRow[]
  cards: Map<string, CardRow & { defaultPrint: string }>
  legality: LegalityRow[]
  prices: PriceWrite[]
}

function cardRow(c: LorcastCard): CardRow {
  const types = (c.type ?? []).filter(Boolean)
  const inks = c.inks?.length ? c.inks : c.ink ? [c.ink] : []
  const keywords = [...new Set((c.keywords ?? []).map((k) => k.charAt(0).toUpperCase() + k.slice(1)))]
  return {
    root: rootOf(c.name, c.version),
    name: c.name,
    version: c.version ?? null,
    fullName: fullName(c.name, c.version),
    type: types.join(' · ') || 'Card',
    types: types.join(','),
    inks: inks.join(','),
    cost: c.cost ?? null,
    inkable: !!c.inkwell,
    strength: c.strength ?? null,
    willpower: c.willpower ?? null,
    lore: c.lore ?? null,
    moveCost: c.move_cost ?? null,
    classifications: (c.classifications ?? []).join(', '),
    keywords: keywords.join(', '),
    text: c.text ?? null,
    deckLimit: deckLimitOf(c.text),
  }
}

function printRow(c: LorcastCard, setDates: Map<string, string | null>): PrintRow {
  return {
    id: c.id,
    root: rootOf(c.name, c.version),
    setCode: c.set.code,
    setName: c.set.name,
    collectorNumber: String(c.collector_number),
    rarity: rarityLabel(c.rarity),
    lang: c.lang ?? null,
    artist: (c.illustrators ?? []).join(', ') || null,
    flavor: c.flavor_text ?? null,
    tcgplayerId: c.tcgplayer_id ?? null,
    releasedAt: c.released_at ?? setDates.get(c.set.code) ?? null,
    layout: c.layout ?? null,
    imageHint: imageHint(c),
  }
}

// impression par défaut : extension principale (code numérique), pas une
// variante d'illustration (Enchanted, Epic, Iconic, promo), anglais, la plus
// ancienne, plus petit numéro
function printKey(p: PrintRow): string {
  const num = parseInt(p.collectorNumber, 10)
  return [
    /^\d+$/.test(p.setCode) ? 0 : 1,
    ALT_RARITIES.has(p.rarity ?? '') ? 1 : 0,
    /^\d+$/.test(p.collectorNumber) ? 0 : 1,
    p.lang === 'en' || !p.lang ? 0 : 1,
    p.releasedAt ?? '9999',
    String(Number.isFinite(num) ? num : 99999).padStart(6, '0'),
    p.id,
  ].join('|')
}

export function mapLorcana(sets: LorcastSet[], cards: Iterable<LorcastCard>): LorcanaData {
  const setDates = new Map(sets.map((s) => [s.code, s.released_at?.slice(0, 10) ?? null]))
  const prints: PrintRow[] = []
  const logical = new Map<string, CardRow & { defaultPrint: string; best: PrintRow }>()
  const core = new Map<string, Set<string>>() // statuts Core de chaque impression
  const infinity = new Map<string, Set<string>>()
  const prices: PriceWrite[] = []
  const seen = new Set<string>()

  for (const c of cards) {
    if (!c?.id || !c.name || seen.has(c.id)) continue
    seen.add(c.id)
    const p = printRow(c, setDates)
    prints.push(p)
    const known = logical.get(p.root)
    if (!known) logical.set(p.root, { ...cardRow(c), defaultPrint: p.id, best: p })
    else if (printKey(p) < printKey(known.best)) {
      // la carte logique prend les caractéristiques de son impression par défaut
      logical.set(p.root, { ...cardRow(c), defaultPrint: p.id, best: p })
    }
    const add = (m: Map<string, Set<string>>, v: string | null | undefined) => {
      const set = m.get(p.root) ?? new Set<string>()
      set.add(v ?? 'unknown')
      m.set(p.root, set)
    }
    add(core, c.legalities?.core)
    add(infinity, c.legalities?.infinity)
    const normal = priceNumber(c.prices?.usd)
    const foil = priceNumber(c.prices?.usd_foil)
    if (normal != null || foil != null)
      prices.push({ cardId: c.id, currency: 'usd', normal, foil, source: 'tcgplayer' })
  }

  // légalité de la carte logique : bannie si une impression l'est, légale si
  // une impression l'est (réédition dans une extension du format), sinon pas
  // légale ; Infinity : absente = légale (extensions récentes, promos)
  const legality: LegalityRow[] = []
  for (const root of logical.keys()) {
    const c = core.get(root) ?? new Set()
    if (c.has('banned')) legality.push({ root, format: 'core', status: 'banned' })
    else if (!c.has('legal')) legality.push({ root, format: 'core', status: 'not_legal' })
    const i = infinity.get(root) ?? new Set()
    if (i.has('banned')) legality.push({ root, format: 'infinity', status: 'banned' })
    else if (!i.has('legal') && i.has('not_legal')) legality.push({ root, format: 'infinity', status: 'not_legal' })
  }

  const out = new Map<string, CardRow & { defaultPrint: string }>()
  for (const [root, { best: _, ...row }] of logical) out.set(root, row)
  return { prints, cards: out, legality, prices }
}

// empreinte d'une impression (+ sa carte logique et son statut d'impression
// par défaut) : seules les nouvelles / modifiées sont réécrites
export function printHash(p: PrintRow, c: CardRow | undefined, isDefault: boolean): string {
  return hashString(JSON.stringify([p, c ?? null, isDefault]))
}

// texte avec symboles lisibles : {I} encre, {S} force, {W} volonté, {L} lore,
// {E} épuiser, {IW} inkwell
const SYMBOLS: Record<string, string> = {
  I: '[Ink]',
  S: '[Strength]',
  W: '[Willpower]',
  L: '[Lore]',
  E: '[Exert]',
  IW: '[Inkwell]',
}
export function readableText(text: string | null): string | null {
  if (!text) return text
  return text.replace(/\{([A-Z0-9]+)\}/g, (all, code: string) => SYMBOLS[code] ?? `[${code}]`)
}

export const CARD_COLS = ['id', 'name', 'image_url', 'image_url_small', 'image_url_cropped', 'legal_text']
export const PRINT_COLS = [
  'card_id',
  'root',
  'set_code',
  'set_name',
  'collector_number',
  'rarity',
  'lang',
  'artist',
  'flavor',
  'tcgplayer_id',
  'released_at',
  'layout',
  'image_hint',
]
export const CARD_ROW_COLS = [
  'root',
  'name',
  'version',
  'full_name',
  'default_print',
  'type',
  'types',
  'inks',
  'cost',
  'inkable',
  'strength',
  'willpower',
  'lore',
  'move_cost',
  'classifications',
  'keywords',
  'text',
  'deck_limit',
]

export function cardColumns(p: PrintRow, c: CardRow | undefined): unknown[] {
  return [p.id, c?.fullName ?? p.root, p.imageHint, null, null, c?.text ?? null]
}

export function printColumns(p: PrintRow): unknown[] {
  return [
    p.id,
    p.root,
    p.setCode,
    p.setName,
    p.collectorNumber,
    p.rarity,
    p.lang,
    p.artist,
    p.flavor,
    p.tcgplayerId,
    p.releasedAt,
    p.layout,
    p.imageHint,
  ]
}

export function logicalColumns(c: CardRow & { defaultPrint: string }): unknown[] {
  return [
    c.root,
    c.name,
    c.version,
    c.fullName,
    c.defaultPrint,
    c.type,
    c.types,
    c.inks,
    c.cost,
    c.inkable ? 1 : 0,
    c.strength,
    c.willpower,
    c.lore,
    c.moveCost,
    c.classifications,
    c.keywords,
    c.text,
    c.deckLimit,
  ]
}

// type pour le moteur de deck (card_meta.type) : « Character », « Location »…
export function metaType(c: CardRow | undefined): string | null {
  return c?.type ?? null
}
