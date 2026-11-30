import { ref } from 'vue'
import { useDatabase } from '~/composables/useDatabase'
import { gameModuleOrNull, type PriceSource } from '~/services/game/modules'
import { runCardDataTask } from '~/services/cardDataQueue'
import { CURRENCIES, type Currency } from '~/utils/currency'

export { CURRENCIES, CURRENCY_LABELS, defaultCurrency, formatPrice } from '~/utils/currency'
export type { Currency } from '~/utils/currency'

// ============================================================
// PRIX DES CARTES — commun à tous les jeux.
// Chaque base de cartes a une table card_prices (contrat commun, cf.
// migrations) : une ligne par carte (et, pour YGO, par code d'impression,
// éventuellement « code@rareté ») et par devise, prix normal et foil,
// source et date. Chaque module de jeu la remplit (GameModule.prices) ;
// ici on la lit :
//  - prix d'un exemplaire (carte + impression + rareté + foil) dans la
//    devise choisie (réglage price_currency), à défaut dans la devise que le
//    jeu fournit (Lorcana : USD seulement) — jamais de conversion ;
//  - valeur d'une liste d'exemplaires (collection, rangement) ;
//  - mise à jour (automatique à l'âge prévu par la source, ou demandée).
// ============================================================

export interface CardPrice {
  currency: Currency
  normal: number | null
  foil: number | null
  source: string // 'cardmarket' | 'tcgplayer'
  updatedAt: string
}

// prix retenu pour un exemplaire
export interface PickedPrice {
  amount: number
  currency: Currency
  source: string
  foil: boolean // prix foil utilisé
  updatedAt: string
}

// un exemplaire à chiffrer (entrée de collection ou carte affichée)
export interface PricedItem {
  cardId: string
  printingId?: string | null
  rarity?: string | null
  foil?: boolean
  quantity?: number
}

// incrémenté après chaque écriture de prix : les écrans qui en montrent
// les relisent (sans remonter la page)
export const pricesVersion = ref(0)

// cartes par requête (SQLite accepte 32 766 paramètres) : 5 000 cartes = 6 requêtes
const CHUNK = 900
const DAY_MS = 86_400_000

interface PriceRow {
  card_id: string
  printing: string
  currency: Currency
  normal: number | null
  foil: number | null
  source: string
  updated_at: string
}

export const priceKey = (cardId: string, printing?: string | null, rarity?: string | null) =>
  `${cardId}|${printing ?? ''}${printing && rarity ? `@${rarity}` : ''}`

// tous les prix connus des cartes demandées : clé « carte|impression » →
// prix par devise (lignes de la carte entière comprises, clé « carte| »)
export async function pricesOf(
  game: string,
  items: Iterable<{ cardId: string }>
): Promise<Map<string, CardPrice[]>> {
  const out = new Map<string, CardPrice[]>()
  const ids = [...new Set([...items].map((i) => i.cardId))]
  if (!ids.length) return out
  let db
  try {
    db = (await useDatabase()).cards(game)
  } catch {
    return out
  }
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK)
    let rows: PriceRow[] = []
    try {
      rows = await db.select<PriceRow[]>(
        `SELECT card_id, printing, currency, normal, foil, source, updated_at FROM card_prices
         WHERE card_id IN (${part.map(() => '?').join(', ')})`,
        part
      )
    } catch {
      return out // base sans prix (jeu de test)
    }
    for (const r of rows) {
      const k = `${r.card_id}|${r.printing}`
      const list = out.get(k) ?? []
      list.push({
        currency: r.currency,
        normal: r.normal,
        foil: r.foil,
        source: r.source,
        updatedAt: r.updated_at,
      })
      out.set(k, list)
    }
  }
  return out
}

// devises que le jeu fournit (par défaut : les deux)
export function gameCurrencies(game: string): Currency[] {
  return gameModuleOrNull(game)?.prices?.currencies ?? CURRENCIES
}

export function hasPrices(game: string): boolean {
  return !!gameModuleOrNull(game)?.prices
}

// devise affichée pour un jeu : la préférence si le jeu la fournit, sinon
// la première qu'il fournit
export function displayCurrency(game: string, preferred: Currency): Currency {
  const available = gameCurrencies(game)
  return available.includes(preferred) ? preferred : (available[0] ?? preferred)
}

// prix d'un exemplaire : impression + rareté, impression, puis la carte
// entière ; devise demandée (jamais convertie) ; foil s'il est coté, sinon
// le prix normal
export function pickPrice(
  prices: Map<string, CardPrice[]>,
  item: PricedItem,
  currency: Currency
): PickedPrice | null {
  const keys = [
    ...(item.printingId && item.rarity ? [priceKey(item.cardId, item.printingId, item.rarity)] : []),
    ...(item.printingId ? [priceKey(item.cardId, item.printingId)] : []),
    priceKey(item.cardId),
  ]
  const candidates = keys
    .flatMap((k) => prices.get(k) ?? [])
    .filter((p) => p.currency === currency)
  // foil demandé : le 1er prix foil coté, sinon le prix normal
  if (item.foil) {
    const f = candidates.find((p) => p.foil != null)
    if (f) return { amount: f.foil!, currency, source: f.source, foil: true, updatedAt: f.updatedAt }
  }
  for (const p of candidates) {
    if (p.normal != null)
      return { amount: p.normal, currency, source: p.source, foil: false, updatedAt: p.updatedAt }
  }
  // carte cotée seulement en foil (certaines raretés Riftbound / Lorcana / Magic)
  const f = candidates.find((p) => p.foil != null)
  return f ? { amount: f.foil!, currency, source: f.source, foil: true, updatedAt: f.updatedAt } : null
}

// ligne de prix affichée pour une carte (normal et foil ensemble) : même
// ordre de recherche que pickPrice, 1re ligne de la devise
export function priceRowFor(
  prices: Map<string, CardPrice[]>,
  item: PricedItem,
  currency: Currency
): CardPrice | null {
  const keys = [
    ...(item.printingId && item.rarity ? [priceKey(item.cardId, item.printingId, item.rarity)] : []),
    ...(item.printingId ? [priceKey(item.cardId, item.printingId)] : []),
    priceKey(item.cardId),
  ]
  for (const k of keys) {
    const row = (prices.get(k) ?? []).find((p) => p.currency === currency)
    if (row && (row.normal != null || row.foil != null)) return row
  }
  return null
}

export interface ValueSummary {
  total: number
  currency: Currency
  priced: number // exemplaires chiffrés
  unpriced: number // exemplaires sans prix dans cette devise
}

// valeur d'une liste d'exemplaires (quantité comprise)
export async function valueOf(
  game: string,
  items: PricedItem[],
  preferred: Currency
): Promise<ValueSummary & { byItem: (PickedPrice | null)[] }> {
  const currency = displayCurrency(game, preferred)
  const prices = await pricesOf(game, items)
  return summarize(prices, items, currency)
}

export function summarize(
  prices: Map<string, CardPrice[]>,
  items: PricedItem[],
  currency: Currency
): ValueSummary & { byItem: (PickedPrice | null)[] } {
  let total = 0
  let priced = 0
  let unpriced = 0
  const byItem = items.map((it) => {
    const p = pickPrice(prices, it, currency)
    const qty = it.quantity ?? 1
    if (p) {
      total += p.amount * qty
      priced += qty
    } else unpriced += qty
    return p
  })
  return { total: Math.round(total * 100) / 100, currency, priced, unpriced, byItem }
}

export const PRICE_SOURCES: Record<string, string> = {
  cardmarket: 'Cardmarket',
  tcgplayer: 'TCGplayer',
}

// « today », « 3 days ago »
export function priceAge(iso: string, now = Date.now()): string {
  const days = Math.floor((now - Date.parse(iso)) / DAY_MS)
  if (!Number.isFinite(days) || days <= 0) return 'today'
  return days === 1 ? 'yesterday' : `${days} days ago`
}

// ── écriture (modules de jeu) ───────────────────────────────

export { priceNumber, type PriceWrite } from './priceRows'
import type { PriceWrite } from './priceRows'

type CardDb = import('@tauri-apps/plugin-sql').default

// écrit des prix (remplace ceux des mêmes clés) ; replaceAll : vide d'abord
// la table (source qui fournit tout le catalogue d'un coup). Hors
// transaction : à l'appelant d'en ouvrir une s'il le faut.
export async function writePrices(
  db: CardDb,
  rows: PriceWrite[],
  opts: { replaceAll?: boolean; at?: string } = {}
): Promise<number> {
  const at = opts.at ?? new Date().toISOString()
  if (opts.replaceAll) await db.execute(`DELETE FROM card_prices`)
  const kept = rows.filter((r) => r.normal != null || r.foil != null)
  const per = Math.floor(800 / 7)
  for (let i = 0; i < kept.length; i += per) {
    const part = kept.slice(i, i + per)
    await db.execute(
      `INSERT OR REPLACE INTO card_prices (card_id, printing, currency, normal, foil, source, updated_at)
       VALUES ${part.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
      part.flatMap((r) => [r.cardId, r.printing ?? '', r.currency, r.normal, r.foil, r.source, at])
    )
  }
  return kept.length
}

// date de la dernière mise à jour complète des prix d'un jeu
export async function markPricesRefreshed(db: CardDb, at = new Date().toISOString()) {
  await db.execute(`INSERT OR REPLACE INTO sync_meta (key, value) VALUES ('prices_at', ?)`, [at])
}

// date de la dernière mise à jour des prix d'un jeu (null = jamais)
export async function pricesUpdatedAt(game: string): Promise<string | null> {
  try {
    const db = (await useDatabase()).cards(game)
    const rows = await db.select<{ value: string }[]>(
      `SELECT value FROM sync_meta WHERE key = 'prices_at'`
    )
    return rows[0]?.value ?? null
  } catch {
    return null
  }
}

// ── mise à jour ─────────────────────────────────────────────

// cartes possédées d'un jeu (les sources qui chiffrent carte par carte ne
// lisent que celles-ci)
async function ownedIds(game: string): Promise<string[]> {
  const { user } = await useDatabase()
  const rows = await user.select<{ card_id: string }[]>(
    `SELECT DISTINCT card_id FROM collection WHERE deleted_at IS NULL AND game = ?`,
    [game]
  )
  return rows.map((r) => r.card_id)
}

// met à jour les prix d'un jeu : rien si la dernière mise à jour est plus
// récente que ce que la source prévoit (sauf force). Dans la file des mises
// à jour de bases de cartes (jamais en même temps qu'un import). Renvoie le
// nombre de prix écrits (null = pas de prix pour ce jeu).
export async function refreshPrices(
  game: string,
  opts: { force?: boolean } = {}
): Promise<number | null> {
  const src = gameModuleOrNull(game)?.prices
  if (!src) return null
  // carte par carte (Magic, Pokémon) : hors de la file — écritures courtes,
  // sans transaction ; l'installation d'un autre jeu n'attend pas ces
  // requêtes (une par carte possédée chez TCGdex)
  if (src.perCard) return refreshOwnedPrices(game, src, opts)
  return runCardDataTask(async () => {
    const db = (await useDatabase()).cards(game)
    if (!opts.force) {
      const at = await pricesUpdatedAt(game)
      if (at && Date.now() - Date.parse(at) < src.maxAgeDays * DAY_MS) return 0
    }
    const n = await src.refresh({ owned: await ownedIds(game) })
    await markPricesRefreshed(db)
    pricesVersion.value++
    return n
  })
}

// cartes possédées, les plus anciennement chiffrées d'abord (une source qui
// plafonne le nombre de cartes par passage relit ainsi les plus vieilles ;
// les suivantes au passage d'après)
const ownedRunning = new Set<string>()
async function refreshOwnedPrices(
  game: string,
  src: PriceSource,
  opts: { force?: boolean }
): Promise<number> {
  if (ownedRunning.has(game)) return 0
  if (!opts.force) {
    const at = await pricesUpdatedAt(game)
    if (at && Date.now() - Date.parse(at) < src.maxAgeDays * DAY_MS) return 0
  }
  ownedRunning.add(game)
  try {
    const owned = await ownedIds(game)
    const known = await pricesOf(
      game,
      owned.map((cardId) => ({ cardId }))
    )
    const age = (id: string) =>
      Math.max(0, ...(known.get(priceKey(id)) ?? []).map((r) => Date.parse(r.updatedAt) || 0))
    const now = Date.now()
    const todo = owned
      .filter((id) => opts.force || now - age(id) > src.maxAgeDays * DAY_MS)
      .sort((a, b) => age(a) - age(b))
    const n = todo.length ? await src.refresh({ owned: todo }) : 0
    await markPricesRefreshed((await useDatabase()).cards(game))
    pricesVersion.value++
    return n
  } finally {
    ownedRunning.delete(game)
  }
}

// fiche ouverte : prix de ces cartes relus tout de suite s'ils manquent ou
// sont trop vieux, pour les sources qui savent chiffrer carte par carte
const recentlyAsked = new Map<string, number>()
export async function refreshCardPrices(game: string, cardIds: string[]): Promise<boolean> {
  const src = gameModuleOrNull(game)?.prices
  if (!src?.perCard || !cardIds.length) return false
  const prices = await pricesOf(
    game,
    cardIds.map((cardId) => ({ cardId }))
  )
  const now = Date.now()
  const stale = cardIds.filter((id) => {
    const k = `${game}|${id}`
    if (now - (recentlyAsked.get(k) ?? 0) < 10 * 60_000) return false // déjà demandé
    const rows = prices.get(priceKey(id)) ?? []
    const newest = Math.max(0, ...rows.map((r) => Date.parse(r.updatedAt) || 0))
    return now - newest > src.maxAgeDays * DAY_MS
  })
  if (!stale.length) return false
  for (const id of stale) recentlyAsked.set(`${game}|${id}`, now)
  try {
    await src.refresh({ cardIds: stale })
    pricesVersion.value++
    return true
  } catch {
    return false // hors ligne : les prix gardés restent affichés
  }
}

// ── valeur par groupe (lignes d'une liste : carte logique) ──

export interface GroupedValue {
  byGroup: Map<string, number> // valeur de chaque groupe (absent = aucun prix)
  summary: ValueSummary
}

// items : exemplaires (quantité dans la vue) rattachés à un groupe
export async function valuesByGroup(
  game: string,
  items: (PricedItem & { group: string })[],
  preferred?: Currency
): Promise<GroupedValue> {
  const currency = displayCurrency(game, preferred ?? (await preferredCurrency()))
  const prices = await pricesOf(game, items)
  const summary = summarize(prices, items, currency)
  const byGroup = new Map<string, number>()
  items.forEach((it, i) => {
    const p = summary.byItem[i]
    if (!p) return
    byGroup.set(it.group, (byGroup.get(it.group) ?? 0) + p.amount * (it.quantity ?? 1))
  })
  for (const [k, v] of byGroup) byGroup.set(k, Math.round(v * 100) / 100)
  const { byItem: _, ...rest } = summary
  return { byGroup, summary: rest }
}

// devise choisie dans les réglages
export async function preferredCurrency(): Promise<Currency> {
  const { getGlobalSettings } = await import('~/services/settings')
  return (await getGlobalSettings()).priceCurrency
}
