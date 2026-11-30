import { invoke } from '@tauri-apps/api/core'
import { useDatabase } from '~/composables/useDatabase'
import {
  syncProgress,
  syncStatus,
  syncError,
  isSyncing,
} from '~/services/cardDataProgress'
import type { CardDataReport } from '~/services/game/modules'
import { writePrices } from '~/services/prices'
import type { PriceWrite } from '~/services/priceRows'
import { hashString } from '~/utils/hash'
import {
  CARD_COLS,
  CARD_ROW_COLS,
  PK_CATEGORIES,
  PRINT_COLS,
  cardColumns,
  logicalColumns,
  mapPokemon,
  metaType,
  pokemonPriceRows,
  printColumns,
  printHash,
  type PokemonData,
  type TcgdexCard,
  type TcgdexPricing,
  type TcgdexSet,
} from './import'

// ============================================================
// MISE À JOUR DE LA BASE POKÉMON depuis TCGdex — incrémentale.
//  - Vérification (au plus une fois par AUTO_HOURS au lancement) : la liste
//    des extensions en GraphQL (une requête). Inchangée et catalogue relu il
//    y a moins de FULL_DAYS jours → rien d'autre.
//  - Catalogue (installation, « Force », extension nouvelle ou complétée,
//    au moins tous les FULL_DAYS jours : légalités) : toutes les cartes en
//    GraphQL (~50 pages de 500), comparées impression par impression
//    (empreintes) : seules les nouvelles / modifiées sont écrites.
//    TCGdex répond parfois 503 : nouvel essai après 2, 4, 8, 16, 32 s ; une
//    page dont quelques champs manquent (erreurs GraphQL partielles) est
//    gardée telle quelle.
//  - Prix : carte par carte (REST), pour les cartes possédées (chaque
//    semaine) et la fiche ouverte (cf. GameModule.prices).
// ============================================================

const GRAPHQL = 'https://api.tcgdex.net/v2/graphql'
const REST = 'https://api.tcgdex.net/v2/en'
export const AUTO_HOURS = 24
export const FULL_DAYS = 30
const PAGE_SIZE = 500
const PAGE_DELAY_MS = 200
const PRICE_DELAY_MS = 120
// au plus autant de prix relus en une fois (le reste à la mise à jour suivante)
export const PRICE_BATCH = 1500
const RETRIES = 5
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

const CARD_FIELDS = `id localId name category hp types stage rarity regulationMark illustrator image suffix
  evolveFrom trainerType energyType effect
  set { id name cardCount { official total } }
  legal { standard expanded }
  variants { normal reverse holo firstEdition }
  attacks { name cost damage effect }
  abilities { type name effect }
  weaknesses { type value }
  resistances { type value }
  retreat`

type CardDb = import('@tauri-apps/plugin-sql').default

// ce qu'il faut lire chez TCGdex (injecté dans les tests)
export interface PokemonSource {
  sets(): Promise<TcgdexSet[]>
  cards(onPage?: (done: number) => void): Promise<TcgdexCard[]>
}

export interface PokemonStats {
  changed: number
  removed: number
  unchanged: number
  catalog: boolean
}

function setProgress(value: number, status: string) {
  syncProgress.value = value
  syncStatus.value = status
}

async function meta(db: CardDb, key: string): Promise<string | null> {
  const rows = await db.select<{ value: string }[]>(`SELECT value FROM sync_meta WHERE key = ?`, [
    key,
  ])
  return rows[0]?.value ?? null
}

async function setMeta(db: CardDb, entries: [string, string][]): Promise<void> {
  for (const [key, value] of entries)
    await db.execute(`INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)`, [key, value])
}

export async function localPokemonVersion(): Promise<string | null> {
  return meta((await useDatabase()).cards('pokemon'), 'db_version')
}

async function insertRows(db: CardDb, table: string, columns: string[], rows: unknown[][]) {
  const one = `(${columns.map(() => '?').join(', ')})`
  const per = Math.max(1, Math.floor(900 / columns.length))
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per)
    await db.execute(
      `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES ${part.map(() => one).join(', ')}`,
      part.flat()
    )
  }
}

async function deleteIds(db: CardDb, table: string, column: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500)
    await db.execute(
      `DELETE FROM ${table} WHERE ${column} IN (${part.map(() => '?').join(', ')})`,
      part
    )
  }
}

// signature des extensions (hors TCG Pocket) : change quand une extension
// sort ou que TCGdex y ajoute des cartes
export function setsSignature(sets: TcgdexSet[]): string {
  return hashString(
    JSON.stringify(
      sets
        .filter((s) => s.serie?.id !== 'tcgp')
        .map((s) => [s.id, s.cardCount?.total ?? null, s.releaseDate ?? null])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    )
  )
}

export function recentEnough(at: string | null, now: number, ms: number): boolean {
  if (!at) return false
  const t = Date.parse(at)
  return Number.isFinite(t) && now - t < ms
}

// écrit le catalogue (seulement ce qui a changé) ; force = tout réécrire
export async function writePokemon(
  db: CardDb,
  data: PokemonData,
  opts: { force?: boolean; setsSig?: string; now?: Date } = {}
): Promise<Omit<PokemonStats, 'catalog'>> {
  const at = (opts.now ?? new Date()).toISOString()
  const known = new Map(
    (await db.select<{ card_id: string; hash: string }[]>(`SELECT card_id, hash FROM card_hashes`)).map(
      (r) => [r.card_id, r.hash]
    )
  )
  const existing = await db.select<{ id: string; root: string }[]>(
    `SELECT card_id AS id, root FROM pk_prints`
  )
  const rootOfExisting = new Map(existing.map((r) => [r.id, r.root]))
  const incoming = new Set(data.prints.map((p) => p.id))
  const changed = data.prints
    .map((p) => {
      const c = data.cards.get(p.root)
      return { p, hash: printHash(p, c, c?.defaultPrint === p.id) }
    })
    .filter(({ p, hash }) => opts.force || known.get(p.id) !== hash)
  const removed = existing.map((r) => r.id).filter((id) => !incoming.has(id))
  const touched = new Set(changed.map((c) => c.p.root))
  for (const id of removed) touched.add(rootOfExisting.get(id)!)
  const goneRoots = [...touched].filter((r) => !data.cards.has(r))
  const rewrite = [...touched].filter((r) => data.cards.has(r))

  await db.execute('BEGIN TRANSACTION')
  try {
    await db.execute(`DELETE FROM pk_sets`)
    await insertRows(
      db,
      'pk_sets',
      ['id', 'name', 'serie', 'released_at', 'official', 'total'],
      data.sets.map((s) => [
        s.id,
        s.name,
        s.serie?.id ?? null,
        s.releaseDate?.slice(0, 10) ?? null,
        s.cardCount?.official ?? null,
        s.cardCount?.total ?? null,
      ])
    )
    if (removed.length) {
      setProgress(60, 'Removing withdrawn cards…')
      for (const t of ['pk_prints', 'card_meta', 'card_hashes', 'card_prices'])
        await deleteIds(db, t, 'card_id', removed)
      await deleteIds(db, 'cards', 'id', removed)
    }
    if (goneRoots.length) await deleteIds(db, 'pk_cards', 'root', goneRoots)
    if (changed.length) {
      setProgress(70, `Writing ${changed.length.toLocaleString('en')} card(s)…`)
      await insertRows(db, 'cards', CARD_COLS, changed.map(({ p }) => cardColumns(p, data.cards.get(p.root))))
      await insertRows(db, 'pk_prints', PRINT_COLS, changed.map(({ p }) => printColumns(p)))
      await insertRows(
        db,
        'card_meta',
        ['card_id', 'root', 'type'],
        changed.map(({ p }) => [p.id, p.root, metaType(data.cards.get(p.root))])
      )
      await insertRows(db, 'card_hashes', ['card_id', 'hash'], changed.map(({ p, hash }) => [p.id, hash]))
    }
    if (rewrite.length)
      await insertRows(db, 'pk_cards', CARD_ROW_COLS, rewrite.map((r) => logicalColumns(data.cards.get(r)!)))
    await db.execute(`DELETE FROM pk_legality`)
    await insertRows(
      db,
      'pk_legality',
      ['root', 'format', 'status'],
      data.legality.map((l) => [l.root, l.format, l.status])
    )
    if (touched.size) {
      setProgress(90, 'Building the search index…')
      await db.execute(`INSERT INTO pk_cards_fts(pk_cards_fts) VALUES ('rebuild')`)
    }
    const entries: [string, string][] = [
      ['db_version', at],
      ['synced_at', at],
      ['checked_at', at],
      ['full_at', at],
    ]
    if (opts.setsSig) entries.push(['sets_sig', opts.setsSig])
    await setMeta(db, entries)
    await db.execute('COMMIT')
  } catch (err) {
    await db.execute('ROLLBACK').catch(() => {})
    throw err
  }
  return { changed: changed.length, removed: removed.length, unchanged: data.prints.length - changed.length }
}

export async function updatePokemon(
  db: CardDb,
  source: PokemonSource,
  opts: { force?: boolean; now?: Date } = {}
): Promise<PokemonStats> {
  const now = opts.now ?? new Date()
  const local = await meta(db, 'db_version')
  setProgress(2, 'Checking for updates…')
  const sets = await source.sets()
  const sig = setsSignature(sets)
  const due =
    !!opts.force ||
    !local ||
    (await meta(db, 'sets_sig')) !== sig ||
    !recentEnough(await meta(db, 'full_at'), now.getTime(), FULL_DAYS * DAY_MS)
  if (!due) {
    await setMeta(db, [['checked_at', now.toISOString()]])
    return { changed: 0, removed: 0, unchanged: 0, catalog: false }
  }
  setProgress(5, 'Downloading card data…')
  const cards = await source.cards((done) =>
    setProgress(5 + Math.min(50, Math.round(done / 500)), `Downloading card data… ${done.toLocaleString('en')}`)
  )
  const data = mapPokemon(sets, cards)
  if (!data.prints.length) throw new Error('TCGdex returned no cards')
  const stats = await writePokemon(db, data, { force: opts.force, setsSig: sig, now })
  return { ...stats, catalog: true }
}

// ── images : indices envoyés à Rust ─────────────────────────

async function pushImageSources(db: CardDb, always: boolean): Promise<void> {
  const rows = await db.select<{ id: string; image_url: string }[]>(
    `SELECT id, image_url FROM cards WHERE image_url IS NOT NULL`
  )
  if (!always) {
    const known = await invoke<number>('image_sources_count', { game: 'pokemon' }).catch(() => -1)
    if (known === rows.length) return
  }
  await invoke('image_sources_set', {
    game: 'pokemon',
    sources: Object.fromEntries(rows.map((r) => [r.id, r.image_url])),
  })
}

// ── source réelle (TCGdex, via les commandes Rust) ──────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const retryable = (e: unknown) => /\b(429|50[0234])\b|timed? ?out|connection/i.test(String(e))

async function withRetries<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run()
    } catch (e) {
      if (attempt >= RETRIES || !retryable(e)) throw e
      await sleep(2000 * 2 ** attempt)
    }
  }
}

interface GraphQlAnswer<T> {
  data?: T | null
  errors?: { message?: string }[]
}

async function graphql<T>(query: string): Promise<T> {
  return withRetries(async () => {
    const answer = JSON.parse(
      await invoke<string>('card_data_post', { url: GRAPHQL, body: JSON.stringify({ query }) })
    ) as GraphQlAnswer<T>
    // erreurs partielles (un champ manquant sur une carte) : on garde les données
    if (!answer.data) throw new Error(answer.errors?.[0]?.message ?? 'TCGdex: empty answer')
    return answer.data
  })
}

export const tcgdexSource: PokemonSource = {
  async sets() {
    const d = await graphql<{ sets?: TcgdexSet[] | null }>(
      `{ sets { id name releaseDate serie { id } cardCount { official total } } }`
    )
    return (d.sets ?? []).filter((s): s is TcgdexSet => !!s?.id)
  },
  async cards(onPage) {
    const out: TcgdexCard[] = []
    for (const category of PK_CATEGORIES) {
      for (let page = 1; ; page++) {
        const d = await graphql<{ cards?: (TcgdexCard | null)[] | null }>(
          `{ cards(filters: {category: "${category}"}, pagination: {page: ${page}, itemsPerPage: ${PAGE_SIZE}}) { ${CARD_FIELDS} } }`
        )
        const list = (d.cards ?? []).filter((c): c is TcgdexCard => !!c?.id)
        out.push(...list)
        onPage?.(out.length)
        if ((d.cards ?? []).length < PAGE_SIZE) break
        await sleep(PAGE_DELAY_MS)
      }
    }
    return out
  },
}

export async function syncPokemon(
  options: { force?: boolean; auto?: boolean } = {},
  source: PokemonSource = tcgdexSource
): Promise<CardDataReport | null> {
  if (isSyncing.value) return null
  const db = (await useDatabase()).cards('pokemon')
  const local = await meta(db, 'db_version')
  if (
    options.auto &&
    local &&
    recentEnough(await meta(db, 'checked_at'), Date.now(), AUTO_HOURS * HOUR_MS)
  ) {
    await pushImageSources(db, false).catch(() => {})
    return null
  }
  isSyncing.value = true
  syncError.value = null
  try {
    const stats = await updatePokemon(db, source, { force: options.force })
    await pushImageSources(db, stats.changed > 0 || !!options.force)
    setProgress(
      100,
      stats.changed || stats.removed ? `${stats.changed.toLocaleString('en')} card(s) updated` : 'Up to date'
    )
    return { changed: stats.changed, removed: stats.removed }
  } catch (err) {
    syncError.value = err instanceof Error ? err.message : String(err)
    setProgress(0, 'Sync failed')
    throw err
  } finally {
    isSyncing.value = false
  }
}

// ── prix (GameModule.prices) : carte par carte, REST ────────

export async function fetchPokemonPrices(
  ids: string[],
  get: (url: string) => Promise<string> = (url) => withRetries(() => invoke<string>('card_data_get', { url })),
  delayMs = PRICE_DELAY_MS
): Promise<PriceWrite[]> {
  const rows: PriceWrite[] = []
  for (const [i, id] of [...new Set(ids)].slice(0, PRICE_BATCH).entries()) {
    if (i && delayMs) await sleep(delayMs)
    try {
      const card = JSON.parse(await get(`${REST}/cards/${encodeURIComponent(id)}`)) as {
        pricing?: TcgdexPricing | null
      }
      rows.push(...pokemonPriceRows(id, card.pricing))
    } catch (e) {
      // carte inconnue de TCGdex : on passe ; panne réseau : on arrête là
      if (!/\b404\b/.test(String(e))) throw e
    }
  }
  return rows
}

export async function refreshPokemonPrices(opts: { owned?: string[]; cardIds?: string[] }) {
  const ids = opts.cardIds ?? opts.owned ?? []
  if (!ids.length) return 0
  const rows = await fetchPokemonPrices(ids)
  return writePrices((await useDatabase()).cards('pokemon'), rows)
}

// base de test (E2E, tests) : écrit un catalogue fourni, sans réseau
export async function seedPokemon(
  sets: TcgdexSet[],
  cards: TcgdexCard[]
): Promise<Omit<PokemonStats, 'catalog'>> {
  const db = (await useDatabase()).cards('pokemon')
  const stats = await writePokemon(db, mapPokemon(sets, cards), { setsSig: setsSignature(sets) })
  await pushImageSources(db, true).catch(() => {})
  return stats
}
