import { invoke } from '@tauri-apps/api/core'
import { useDatabase } from '~/composables/useDatabase'
import {
  syncProgress,
  syncStatus,
  syncError,
  isSyncing,
} from '~/services/cardDataProgress'
import type { CardDataReport } from '~/services/game/modules'
import { markPricesRefreshed, writePrices } from '~/services/prices'
import { hashString } from '~/utils/hash'
import { supportsAvif } from '~/utils/avif'
import {
  CARD_COLS,
  CARD_ROW_COLS,
  PRINT_COLS,
  cardColumns,
  logicalColumns,
  mapLorcana,
  metaType,
  printColumns,
  printHash,
  type LorcanaData,
  type LorcastCard,
  type LorcastSet,
} from './import'

// ============================================================
// MISE À JOUR DE LA BASE LORCANA depuis Lorcast — incrémentale.
//  - Vérification (au plus une fois par AUTO_HOURS au lancement) : la liste
//    des extensions (une requête, ~4 Ko). Inchangée et catalogue relu il y
//    a moins de FULL_DAYS jours → rien d'autre.
//  - Catalogue (installation, « Force », extension nouvelle, et au moins
//    tous les FULL_DAYS jours : errata, légalités, prix) : les cartes de
//    chaque extension (~30 requêtes, PAGE_DELAY_MS entre deux), comparées
//    impression par impression (empreintes) : seules les nouvelles /
//    modifiées sont écrites, les disparues supprimées ; prix réécrits.
// Une transaction : l'ancienne base reste lisible pendant la mise à jour.
// Images : indices envoyés à Rust (image_sources_set) après chaque écriture
// (AVIF de Lorcast, ou JPEG de TCGplayer si l'AVIF n'est pas décodé).
// ============================================================

const API = 'https://api.lorcast.com/v0'
export const AUTO_HOURS = 24
export const FULL_DAYS = 7
// Lorcast : « 50 à 100 ms entre deux requêtes »
const PAGE_DELAY_MS = 150
const RETRIES = 4
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

type CardDb = import('@tauri-apps/plugin-sql').default

// ce qu'il faut lire chez Lorcast (injecté dans les tests)
export interface LorcanaSource {
  sets(): Promise<LorcastSet[]>
  cards(sets: LorcastSet[], onSet?: (done: number, total: number) => void): Promise<LorcastCard[]>
}

export interface LorcanaStats {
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

export async function localLorcanaVersion(): Promise<string | null> {
  return meta((await useDatabase()).cards('lorcana'), 'db_version')
}

async function insertRows(
  db: CardDb,
  table: string,
  columns: string[],
  rows: unknown[][],
  chunk = 300
): Promise<void> {
  const one = `(${columns.map(() => '?').join(', ')})`
  const per = Math.max(1, Math.min(chunk, Math.floor(900 / columns.length)))
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per)
    await db.execute(
      `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES ${part.map(() => one).join(', ')}`,
      part.flat()
    )
  }
}

async function deleteIds(db: CardDb, table: string, column: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500)
    await db.execute(
      `DELETE FROM ${table} WHERE ${column} IN (${part.map(() => '?').join(', ')})`,
      part
    )
  }
}

// signature de la liste des extensions (une nouvelle extension la change)
export function setsSignature(sets: LorcastSet[]): string {
  return hashString(
    JSON.stringify(
      sets.map((s) => [s.code, s.released_at ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    )
  )
}

export function recentEnough(at: string | null, now: number, ms: number): boolean {
  if (!at) return false
  const t = Date.parse(at)
  return Number.isFinite(t) && now - t < ms
}

// écrit le catalogue (seulement ce qui a changé) ; force = tout réécrire
export async function writeLorcana(
  db: CardDb,
  data: LorcanaData,
  opts: { force?: boolean; setsSig?: string; now?: Date } = {}
): Promise<Omit<LorcanaStats, 'catalog'>> {
  const at = (opts.now ?? new Date()).toISOString()
  const known = new Map(
    (await db.select<{ card_id: string; hash: string }[]>(`SELECT card_id, hash FROM card_hashes`)).map(
      (r) => [r.card_id, r.hash]
    )
  )
  const existing = await db.select<{ id: string; root: string }[]>(
    `SELECT card_id AS id, root FROM lor_prints`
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
    if (removed.length) {
      setProgress(60, 'Removing withdrawn cards…')
      for (const t of ['lor_prints', 'card_meta', 'card_hashes'])
        await deleteIds(db, t, 'card_id', removed)
      await deleteIds(db, 'cards', 'id', removed)
    }
    if (goneRoots.length) await deleteIds(db, 'lor_cards', 'root', goneRoots)
    if (changed.length) {
      setProgress(70, `Writing ${changed.length.toLocaleString('en')} card(s)…`)
      await insertRows(
        db,
        'cards',
        CARD_COLS,
        changed.map(({ p }) => cardColumns(p, data.cards.get(p.root)))
      )
      await insertRows(db, 'lor_prints', PRINT_COLS, changed.map(({ p }) => printColumns(p)))
      await insertRows(
        db,
        'card_meta',
        ['card_id', 'root', 'type'],
        changed.map(({ p }) => [p.id, p.root, metaType(data.cards.get(p.root))])
      )
      await insertRows(
        db,
        'card_hashes',
        ['card_id', 'hash'],
        changed.map(({ p, hash }) => [p.id, hash])
      )
    }
    if (rewrite.length)
      await insertRows(
        db,
        'lor_cards',
        CARD_ROW_COLS,
        rewrite.map((r) => logicalColumns(data.cards.get(r)!))
      )
    // légalités : petite table, réécrite entièrement
    await db.execute(`DELETE FROM lor_legality`)
    await insertRows(
      db,
      'lor_legality',
      ['root', 'format', 'status'],
      data.legality.map((l) => [l.root, l.format, l.status])
    )
    // prix : tout le catalogue vient d'être lu
    await writePrices(db, data.prices, { replaceAll: true, at })
    await markPricesRefreshed(db, at)
    if (touched.size) {
      setProgress(90, 'Building the search index…')
      await db.execute(`INSERT INTO lor_cards_fts(lor_cards_fts) VALUES ('rebuild')`)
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
  return {
    changed: changed.length,
    removed: removed.length,
    unchanged: data.prints.length - changed.length,
  }
}

// mise à jour complète ou vérification seule, selon la source (testé sans réseau)
export async function updateLorcana(
  db: CardDb,
  source: LorcanaSource,
  opts: { force?: boolean; now?: Date } = {}
): Promise<LorcanaStats> {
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
  const cards = await source.cards(sets, (done, total) =>
    setProgress(5 + Math.round((done / Math.max(1, total)) * 50), 'Downloading card data…')
  )
  const data = mapLorcana(sets, cards)
  if (!data.prints.length) throw new Error('Lorcast returned no cards')
  const stats = await writeLorcana(db, data, { force: opts.force, setsSig: sig, now })
  return { ...stats, catalog: true }
}

// ── images : indices envoyés à Rust ─────────────────────────
// « l/<fichier>.avif?… » (Lorcast) ou « t/<id> » (TCGplayer, si l'AVIF
// n'est pas décodé par le moteur d'affichage et que la carte y est)

export async function imageSources(db: CardDb, avif: boolean): Promise<Record<string, string>> {
  const rows = await db.select<{ id: string; hint: string | null; tcg: number | null }[]>(
    `SELECT card_id AS id, image_hint AS hint, tcgplayer_id AS tcg FROM lor_prints`
  )
  const out: Record<string, string> = {}
  for (const r of rows) {
    if (!avif && r.tcg) out[r.id] = `t/${r.tcg}`
    else if (r.hint) out[r.id] = `l/${r.hint}`
    else if (r.tcg) out[r.id] = `t/${r.tcg}`
  }
  return out
}

const AVIF_KEY = 'lorcanaImagesAvif'

async function pushImageSources(db: CardDb, always: boolean): Promise<void> {
  const avif = await supportsAvif()
  // le choix AVIF / JPEG a changé (autre moteur) : tout renvoyer
  let previous: string | null = null
  try {
    previous = localStorage.getItem(AVIF_KEY)
    localStorage.setItem(AVIF_KEY, String(avif))
  } catch {}
  const sources = await imageSources(db, avif)
  if (!always && previous === String(avif)) {
    const known = await invoke<number>('image_sources_count', { game: 'lorcana' }).catch(() => -1)
    if (known === Object.keys(sources).length) return
  }
  await invoke('image_sources_set', { game: 'lorcana', sources })
}

// ── source réelle (Lorcast, via la commande Rust card_data_get) ─────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function getJson<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return JSON.parse(await invoke<string>('card_data_get', { url: `${API}${path}` })) as T
    } catch (e) {
      if (attempt >= RETRIES || !/\b(429|50[234])\b/.test(String(e))) throw e
      await sleep(2000 * 2 ** attempt)
    }
  }
}

export const lorcastSource: LorcanaSource = {
  async sets() {
    const r = await getJson<{ results?: LorcastSet[] }>('/sets')
    return (r.results ?? []).filter((s) => s.code)
  },
  async cards(sets, onSet) {
    const out: LorcastCard[] = []
    for (const [i, s] of sets.entries()) {
      if (i) await sleep(PAGE_DELAY_MS)
      const list = await getJson<LorcastCard[] | { results?: LorcastCard[] }>(
        `/sets/${encodeURIComponent(s.code)}/cards`
      )
      out.push(...(Array.isArray(list) ? list : (list.results ?? [])))
      onSet?.(i + 1, sets.length)
    }
    return out
  },
}

export async function syncLorcana(
  options: { force?: boolean; auto?: boolean } = {},
  source: LorcanaSource = lorcastSource
): Promise<CardDataReport | null> {
  if (isSyncing.value) return null
  const db = (await useDatabase()).cards('lorcana')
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
    const stats = await updateLorcana(db, source, { force: options.force })
    await pushImageSources(db, stats.changed > 0 || !!options.force)
    setProgress(
      100,
      stats.changed || stats.removed
        ? `${stats.changed.toLocaleString('en')} card(s) updated`
        : 'Up to date'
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

// prix seuls (GameModule.prices, « Update prices now ») : le catalogue relu,
// prix réécrits
export async function refreshLorcanaPrices(source: LorcanaSource = lorcastSource): Promise<number> {
  const db = (await useDatabase()).cards('lorcana')
  const sets = await source.sets()
  const data = mapLorcana(sets, await source.cards(sets))
  await db.execute('BEGIN TRANSACTION')
  try {
    const n = await writePrices(db, data.prices, { replaceAll: true })
    await db.execute('COMMIT')
    return n
  } catch (err) {
    await db.execute('ROLLBACK').catch(() => {})
    throw err
  }
}

// base de test (E2E, tests) : écrit un catalogue fourni, sans réseau
export async function seedLorcana(
  sets: LorcastSet[],
  cards: LorcastCard[]
): Promise<Omit<LorcanaStats, 'catalog'>> {
  const db = (await useDatabase()).cards('lorcana')
  const stats = await writeLorcana(db, mapLorcana(sets, cards), { setsSig: setsSignature(sets) })
  await pushImageSources(db, true).catch(() => {})
  return stats
}
