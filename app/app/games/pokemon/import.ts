import { byCodeUnit } from '~/utils/sort'
import { hashString } from '~/utils/hash'
import { priceNumber, type PriceWrite } from '~/services/priceRows'

// ============================================================
// IMPORT POKÉMON (pur, sans base) — données de TCGdex (api.tcgdex.net :
// gratuit, sans clé) :
//  - GraphQL « sets » : extensions (série, date, nombre de cartes) ;
//  - GraphQL « cards » par catégorie (Pokémon, Dresseur, Énergie), pages de
//    500 : toutes les cartes, textes, légalités, variantes, images ;
//  - REST /v2/en/cards/<id> : les prix (Cardmarket, TCGplayer), carte par
//    carte (cf. sync.ts).
// Le jeu numérique TCG Pocket (série « tcgp ») est écarté.
// Une carte = une impression ; carte logique = empreinte de la carte en jeu.
// Deux catalogues (cf. migration pokemon 002) :
//  - international : les cartes anglaises, et le nom de chacune en français,
//    allemand, italien, espagnol, portugais (mêmes extensions, mêmes numéros) ;
//  - asiatique (facultatif) : japonais, chinois, thaï, indonésien, coréen —
//    d'autres extensions, numérotées autrement. Une impression par id
//    TCGdex, préfixé « asia- », données de la 1re langue qui l'a (le
//    japonais est le plus complet), nom dans chaque langue.
// ============================================================

export interface TcgdexSet {
  id: string
  name: string
  releaseDate?: string | null
  serie?: { id: string } | null
  cardCount?: { official?: number | null; total?: number | null } | null
}

interface Attack {
  name?: string | null
  cost?: string[] | null
  damage?: string | number | null
  effect?: string | null
}

export interface TcgdexCard {
  id: string
  localId: string
  name: string
  category: string // Pokemon | Trainer | Energy
  hp?: number | null
  types?: string[] | null
  stage?: string | null
  rarity?: string | null
  regulationMark?: string | null
  illustrator?: string | null
  image?: string | null
  suffix?: string | null
  evolveFrom?: string | null
  trainerType?: string | null
  energyType?: string | null
  effect?: string | null
  set: { id: string; name: string; cardCount?: { official?: number | null; total?: number | null } | null }
  legal?: { standard?: boolean | null; expanded?: boolean | null } | null
  variants?: Record<string, boolean | null> | null
  attacks?: (Attack | null)[] | null
  abilities?: ({ type?: string | null; name?: string | null; effect?: string | null } | null)[] | null
  weaknesses?: ({ type?: string | null; value?: string | null } | null)[] | null
  resistances?: ({ type?: string | null; value?: string | null } | null)[] | null
  retreat?: number | null
}

const PK_POCKET_SERIE = 'tcgp'

// catalogue international : langues dont on ne prend que les noms
export const PK_INTL_LANGS = ['fr', 'de', 'it', 'es', 'pt'] as const
// catalogue asiatique : langues de TCGdex, dans l'ordre où l'on prend les
// données d'une carte présente dans plusieurs
export const PK_ASIAN_LANGS = ['ja', 'zh-tw', 'th', 'id', 'zh-cn', 'ko'] as const
export const ASIA_PREFIX = 'asia-'
// édition facultative (réglage '<jeu>.editions') : les cartes asiatiques.
// Ici (module pur) et pas dans sync.ts : le module du jeu la lit au
// chargement, et sync.ts est dans le cycle prices → modules (cf. docs/architecture.md, « Known pitfalls »)
export const ASIA_EDITION = 'asia'
const asiaId = (id: string) => `${ASIA_PREFIX}${id}`
export const isAsianId = (id: string) => id.startsWith(ASIA_PREFIX)
// langue d'un exemplaire (langues de l'appli) d'après la langue d'un catalogue
export function pkCopyLanguage(catalogLang: string): string {
  return catalogLang === 'zh-cn' ? 'zh' : catalogLang
}
export const PK_CATEGORIES = ['Pokemon', 'Trainer', 'Energy'] as const
export const PK_TYPES = [
  'Grass',
  'Fire',
  'Water',
  'Lightning',
  'Psychic',
  'Fighting',
  'Darkness',
  'Metal',
  'Fairy',
  'Dragon',
  'Colorless',
] as const
const PK_FORMATS = ['standard', 'expanded'] as const
// ordre des raretés (filtre de recherche), les autres ensuite
export const PK_RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Holo Rare',
  'Rare Holo',
  'Double rare',
  'Ultra Rare',
  'Illustration rare',
  'Special illustration rare',
  'Hyper rare',
  'Secret Rare',
  'Shiny rare',
  'ACE SPEC Rare',
  'Promo',
]
// raretés d'illustration / spéciales : jamais l'impression par défaut
const SPECIAL = /illustration|hyper|secret|shiny|gold|rainbow|ultra|full art|special|crown/i

const IMAGE_PREFIX = 'https://assets.tcgdex.net/'

// indice d'image : « en/sv/sv03.5/025 » (Rust ajoute /low.webp ou /high.webp)
export function imageHint(url: string | null | undefined): string | null {
  if (!url?.startsWith(IMAGE_PREFIX)) return null
  const rest = url.slice(IMAGE_PREFIX.length)
  return /^[A-Za-z0-9_.\-/]+$/.test(rest) && !rest.includes('..') ? rest : null
}

// coût d'attaque lisible : « [Grass][Colorless] »
const cost = (c: string[] | null | undefined) => (c ?? []).map((t) => `[${t}]`).join('')

// texte de la carte : talents, attaques, effet (Dresseur, Énergie)
function cardText(c: TcgdexCard): string | null {
  const lines: string[] = []
  for (const a of c.abilities ?? []) {
    if (!a?.name && !a?.effect) continue
    lines.push(`${a.type ?? 'Ability'}: ${a.name ?? ''}${a.effect ? ` — ${a.effect}` : ''}`.trim())
  }
  for (const a of c.attacks ?? []) {
    if (!a?.name) continue
    const dmg = a.damage !== null && a.damage !== undefined && a.damage !== '' ? ` ${a.damage}` : ''
    lines.push(`${cost(a.cost)} ${a.name}${dmg}${a.effect ? `: ${a.effect}` : ''}`.trim())
  }
  if (c.effect) lines.push(c.effect)
  return lines.length ? lines.join('\n') : null
}

// carte logique : ce qui fait la carte en jeu (les rééditions identiques
// partagent l'empreinte)
function rootOf(c: TcgdexCard): string {
  return (
    'pk_' +
    hashString(
      JSON.stringify([
        c.name.trim().toLowerCase(),
        c.category,
        c.hp ?? null,
        [...(c.types ?? [])].sort(byCodeUnit),
        c.stage ?? null,
        c.trainerType ?? null,
        c.energyType ?? null,
        (c.abilities ?? []).map((a) => [a?.name ?? null, (a?.effect ?? '').trim()]),
        (c.attacks ?? []).map((a) => [a?.name ?? null, a?.cost ?? null, a?.damage ?? null, (a?.effect ?? '').trim()]),
        (c.effect ?? '').trim(),
      ])
    )
  )
}

export interface CardRow {
  root: string
  name: string
  category: string
  stage: string | null
  trainerType: string | null
  energyType: string | null
  suffix: string | null
  hp: number | null
  types: string
  retreat: number | null
  evolveFrom: string | null
  weaknesses: string | null
  resistances: string | null
  text: string | null
  aceSpec: boolean
  radiant: boolean
  deckLimit: number | null
}

export interface PrintRow {
  id: string
  root: string
  lang: string // 'en' (catalogue international) ou langue asiatique d'où viennent les données
  tcgdexId: string // id TCGdex (sans « asia- »)
  setCode: string | null // code d'extension imprimé (« SV4a ») : impressions asiatiques
  setId: string
  setName: string
  localId: string
  setOfficial: number | null
  rarity: string | null
  regulationMark: string | null
  illustrator: string | null
  releasedAt: string | null
  variants: string
  imageHint: string | null
}

export interface LegalityRow {
  root: string
  format: string
  status: string
}

// nom d'une impression dans une autre langue (« Bulbizarre », « エモンガ »)
export interface NameRow {
  cardId: string
  lang: string
  name: string
}

export interface PokemonData {
  sets: (TcgdexSet & { lang?: string })[]
  prints: PrintRow[]
  cards: Map<string, CardRow & { defaultPrint: string }>
  legality: LegalityRow[]
  names: NameRow[]
}

const pairs = (list: TcgdexCard['weaknesses']) =>
  (list ?? [])
    .filter((w): w is { type?: string | null; value?: string | null } => !!w?.type)
    .map((w) => `${w.type}${w.value ? ` ${w.value}` : ''}`)
    .join(', ') || null

function cardRow(c: TcgdexCard): CardRow {
  return {
    root: rootOf(c),
    name: c.name.trim(),
    category: c.category,
    stage: c.stage ?? null,
    trainerType: c.trainerType ?? null,
    energyType: c.energyType ?? null,
    suffix: c.suffix ?? null,
    hp: c.hp ?? null,
    types: (c.types ?? []).join(','),
    retreat: c.retreat ?? null,
    evolveFrom: c.evolveFrom ?? null,
    weaknesses: pairs(c.weaknesses),
    resistances: pairs(c.resistances),
    text: cardText(c),
    aceSpec: /ACE SPEC/i.test(c.rarity ?? ''),
    radiant: c.category === 'Pokemon' && /^Radiant\s/.test(c.name),
    deckLimit: c.category === 'Energy' && c.energyType === 'Normal' ? -1 : null,
  }
}

const isPromo = (p: PrintRow) => /promo/i.test(p.rarity ?? '') || /p$/.test(p.setId)

// impression par défaut : avec image, pas promo, rareté ordinaire, la plus
// récente (illustration actuelle), plus petit numéro
function printKey(p: PrintRow): string {
  const num = Number.parseInt(p.localId, 10)
  return [
    p.imageHint ? 0 : 1,
    isPromo(p) ? 1 : 0,
    SPECIAL.test(p.rarity ?? '') ? 1 : 0,
    // date inversée : la plus récente d'abord
    p.releasedAt ? String(99999999 - Number(p.releasedAt.replace(/-/g, ''))).padStart(8, '0') : '99999999',
    String(Number.isFinite(num) ? num : 99999).padStart(6, '0'),
    p.id,
  ].join('|')
}

// names : nom de chaque carte (par id) dans les autres langues du catalogue
// international ; seuls ceux qui diffèrent du nom anglais sont gardés
export function mapPokemon(
  allSets: TcgdexSet[],
  cards: Iterable<TcgdexCard>,
  names?: Map<string, Map<string, string>>
): PokemonData {
  const pocket = new Set(allSets.filter((s) => s.serie?.id === PK_POCKET_SERIE).map((s) => s.id))
  const sets = allSets.filter((s) => !pocket.has(s.id))
  const setById = new Map(sets.map((s) => [s.id, s]))
  const prints: PrintRow[] = []
  const logical = new Map<string, CardRow & { defaultPrint: string; best: PrintRow }>()
  const standard = new Map<string, boolean>()
  const expanded = new Map<string, boolean>()
  const seen = new Set<string>()
  for (const c of cards) {
    if (!c?.id || !c.name || !c.set?.id || seen.has(c.id)) continue
    if (pocket.has(c.set.id) || !setById.has(c.set.id)) continue
    seen.add(c.id)
    const row = cardRow(c)
    const set = setById.get(c.set.id)!
    const p: PrintRow = {
      id: c.id,
      root: row.root,
      lang: 'en',
      tcgdexId: c.id,
      setCode: null,
      setId: c.set.id,
      setName: c.set.name ?? set.name,
      localId: String(c.localId),
      setOfficial: c.set.cardCount?.official ?? set.cardCount?.official ?? null,
      rarity: c.rarity && c.rarity !== 'None' ? c.rarity : null,
      regulationMark: c.regulationMark && c.regulationMark !== 'None' ? c.regulationMark.toUpperCase() : null,
      illustrator: c.illustrator ?? null,
      releasedAt: set.releaseDate?.slice(0, 10) ?? null,
      variants: Object.entries(c.variants ?? {})
        .filter(([, on]) => on)
        .map(([k]) => k)
        .join(','),
      imageHint: imageHint(c.image),
    }
    prints.push(p)
    const known = logical.get(row.root)
    // ACE SPEC : une impression suffit (les rééditions gardent la règle)
    const aceSpec = row.aceSpec || !!known?.aceSpec
    if (!known || printKey(p) < printKey(known.best))
      logical.set(row.root, { ...row, aceSpec, defaultPrint: p.id, best: p })
    else known.aceSpec = aceSpec
    standard.set(row.root, !!standard.get(row.root) || !!c.legal?.standard)
    expanded.set(row.root, !!expanded.get(row.root) || !!c.legal?.expanded)
  }
  const legality: LegalityRow[] = []
  for (const root of logical.keys()) {
    if (!standard.get(root)) legality.push({ root, format: 'standard', status: 'not_legal' })
    if (!expanded.get(root)) legality.push({ root, format: 'expanded', status: 'not_legal' })
  }
  const out = new Map<string, CardRow & { defaultPrint: string }>()
  for (const [root, { best: _, ...row }] of logical) out.set(root, row)
  const nameRows: NameRow[] = []
  for (const [lang, byId] of names ?? []) {
    for (const p of prints) {
      const local = byId.get(p.id)?.trim()
      const english = out.get(p.root)?.name
      if (local && local.toLowerCase() !== english?.toLowerCase()) nameRows.push({ cardId: p.id, lang, name: local })
    }
  }
  return { sets, prints, cards: out, legality, names: nameRows }
}

export interface AsianCatalog {
  lang: string // 'ja', 'zh-tw'…
  sets: TcgdexSet[]
  cards: Iterable<TcgdexCard>
}

// catalogue asiatique : `catalogs` dans l'ordre de PK_ASIAN_LANGS (la 1re
// langue qui a une carte en donne les données ; l'image d'une autre langue
// quand elle n'en a pas). Cartes logiques à part (« pka_ » : les noms et
// textes ne sont pas les mêmes qu'en anglais), jamais légales en Standard /
// Expanded (tournois internationaux).
export function mapPokemonAsia(catalogs: AsianCatalog[]): PokemonData {
  const setById = new Map<string, TcgdexSet & { lang: string }>()
  for (const cat of catalogs)
    for (const s of cat.sets)
      if (s?.id && s.serie?.id !== PK_POCKET_SERIE && !setById.has(s.id))
        setById.set(s.id, { ...s, lang: cat.lang })
  const prints = new Map<string, PrintRow>()
  const logical = new Map<string, CardRow & { defaultPrint: string; best: PrintRow }>()
  const names = new Map<string, NameRow>()
  for (const cat of catalogs) {
    for (const c of cat.cards) {
      if (!c?.id || !c.name || !c.set?.id) continue
      const set = setById.get(c.set.id)
      if (!set) continue
      const id = asiaId(c.id)
      names.set(`${id}|${cat.lang}`, { cardId: id, lang: cat.lang, name: c.name.trim() })
      const known = prints.get(id)
      if (known) {
        // carte déjà vue dans une langue prioritaire : son image, si elle n'en a pas
        if (!known.imageHint) known.imageHint = imageHint(c.image)
        continue
      }
      const row = { ...cardRow(c), root: `pka_${rootOf(c).slice(3)}` }
      const p: PrintRow = {
        id,
        root: row.root,
        lang: cat.lang,
        tcgdexId: c.id,
        setCode: c.set.id,
        setId: asiaId(c.set.id),
        setName: set.name ?? c.set.name,
        localId: String(c.localId),
        setOfficial: set.cardCount?.official ?? c.set.cardCount?.official ?? null,
        rarity: c.rarity && c.rarity !== 'None' ? c.rarity : null,
        regulationMark: c.regulationMark && c.regulationMark !== 'None' ? c.regulationMark.toUpperCase() : null,
        illustrator: c.illustrator ?? null,
        releasedAt: set.releaseDate?.slice(0, 10) ?? null,
        variants: Object.entries(c.variants ?? {})
          .filter(([, on]) => on)
          .map(([k]) => k)
          .join(','),
        imageHint: imageHint(c.image),
      }
      prints.set(id, p)
      const best = logical.get(row.root)
      if (!best || printKey(p) < printKey(best.best)) logical.set(row.root, { ...row, defaultPrint: p.id, best: p })
    }
  }
  // impression par défaut recalculée : une image a pu arriver d'une autre langue
  for (const p of prints.values()) {
    const l = logical.get(p.root)!
    if (printKey(p) < printKey(l.best)) logical.set(p.root, { ...l, defaultPrint: p.id, best: p })
  }
  const out = new Map<string, CardRow & { defaultPrint: string }>()
  const legality: LegalityRow[] = []
  for (const [root, { best: _, ...row }] of logical) {
    out.set(root, row)
    for (const format of PK_FORMATS) legality.push({ root, format, status: 'not_legal' })
  }
  return {
    sets: [...setById.values()].map((s) => ({ ...s, id: asiaId(s.id) })),
    prints: [...prints.values()],
    cards: out,
    legality,
    names: [...names.values()],
  }
}

export function printHash(p: PrintRow, c: CardRow | undefined, isDefault: boolean): string {
  return hashString(JSON.stringify([p, c ?? null, isDefault]))
}

// ── prix (REST /v2/en/cards/<id>) ───────────────────────────

interface TcgPlayerVariant {
  marketPrice?: number | null
  midPrice?: number | null
}

export interface TcgdexPricing {
  cardmarket?: Record<string, number | string | null> | null
  tcgplayer?: Record<string, TcgPlayerVariant | string | null> | null
}

// Cardmarket (€) : tendance, « -holo » pour la version brillante ;
// TCGplayer ($) : prix du marché, normal (ou holo pour une rare holo) et
// reverse ; la case « foil » d'un exemplaire = la version reverse
export function pokemonPriceRows(cardId: string, pricing: TcgdexPricing | null | undefined): PriceWrite[] {
  const rows: PriceWrite[] = []
  const cm = pricing?.cardmarket
  if (cm) {
    const normal = priceNumber(cm.trend) ?? priceNumber(cm.avg)
    const foil = priceNumber(cm['trend-holo']) ?? priceNumber(cm['avg-holo'])
    if (normal != null || foil != null)
      rows.push({ cardId, currency: 'eur', normal, foil, source: 'cardmarket' })
  }
  const tp = pricing?.tcgplayer
  if (tp) {
    const v = (k: string) => {
      const x = tp[k]
      return x && typeof x === 'object' ? (priceNumber(x.marketPrice) ?? priceNumber(x.midPrice)) : null
    }
    const normal = v('normal') ?? v('holofoil') ?? v('1st-edition-holofoil') ?? v('1st-edition')
    const foil = v('reverse-holofoil') ?? (v('normal') != null ? v('holofoil') : null)
    if (normal != null || foil != null)
      rows.push({ cardId, currency: 'usd', normal, foil, source: 'tcgplayer' })
  }
  return rows
}

export const CARD_COLS = ['id', 'name', 'image_url', 'image_url_small', 'image_url_cropped', 'legal_text']
export const PRINT_COLS = [
  'card_id',
  'root',
  'lang',
  'tcgdex_id',
  'set_code',
  'set_id',
  'set_name',
  'local_id',
  'set_official',
  'rarity',
  'regulation_mark',
  'illustrator',
  'released_at',
  'variants',
  'image_hint',
]
export const CARD_ROW_COLS = [
  'root',
  'name',
  'default_print',
  'category',
  'stage',
  'trainer_type',
  'energy_type',
  'suffix',
  'hp',
  'types',
  'retreat',
  'evolve_from',
  'weaknesses',
  'resistances',
  'text',
  'ace_spec',
  'radiant',
  'deck_limit',
]

export function cardColumns(p: PrintRow, c: CardRow | undefined): unknown[] {
  return [p.id, c?.name ?? p.id, p.imageHint, null, null, c?.text ?? null]
}

export function printColumns(p: PrintRow): unknown[] {
  return [
    p.id,
    p.root,
    p.lang,
    p.tcgdexId,
    p.setCode,
    p.setId,
    p.setName,
    p.localId,
    p.setOfficial,
    p.rarity,
    p.regulationMark,
    p.illustrator,
    p.releasedAt,
    p.variants,
    p.imageHint,
  ]
}

export function logicalColumns(c: CardRow & { defaultPrint: string }): unknown[] {
  return [
    c.root,
    c.name,
    c.defaultPrint,
    c.category,
    c.stage,
    c.trainerType,
    c.energyType,
    c.suffix,
    c.hp,
    c.types,
    c.retreat,
    c.evolveFrom,
    c.weaknesses,
    c.resistances,
    c.text,
    c.aceSpec ? 1 : 0,
    c.radiant ? 1 : 0,
    c.deckLimit,
  ]
}

// type pour le moteur de deck (card_meta.type) : « Pokemon Basic »,
// « Trainer Supporter », « Energy Normal »
export function metaType(c: CardRow | undefined): string | null {
  if (!c) return null
  return [c.category, c.stage ?? c.trainerType ?? c.energyType].filter(Boolean).join(' ')
}
