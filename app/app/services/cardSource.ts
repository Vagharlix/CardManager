import { invoke } from '@tauri-apps/api/core'
import { syncProgress, syncStatus } from '~/services/cardDataProgress'

// ============================================================
// Outils communs aux sources de données de cartes (téléchargement et
// écriture dans la base d'un jeu). Ce qui est propre à une source reste
// dans son dossier services/<jeu>Data/.
// ============================================================

export type CardDb = import('@tauri-apps/plugin-sql').default

export function setProgress(value: number, status: string) {
  syncProgress.value = value
  syncStatus.value = status
}

export async function meta(db: CardDb, key: string): Promise<string | null> {
  const rows = await db.select<{ value: string }[]>(`SELECT value FROM sync_meta WHERE key = ?`, [
    key,
  ])
  return rows[0]?.value ?? null
}

export async function setMeta(db: CardDb, entries: [string, string][]): Promise<void> {
  for (const [key, value] of entries)
    await db.execute(`INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)`, [key, value])
}

// lignes par INSERT : au plus 300, et au plus 900 paramètres
const rowsPerInsert = (columns: string[]) =>
  Math.max(1, Math.min(300, Math.floor(900 / columns.length)))

export async function insertRows(
  db: CardDb,
  table: string,
  columns: string[],
  rows: unknown[][],
  perInsert = rowsPerInsert(columns)
): Promise<void> {
  const one = `(${columns.map(() => '?').join(', ')})`
  for (let i = 0; i < rows.length; i += perInsert) {
    const part = rows.slice(i, i + perInsert)
    await db.execute(
      `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES ${part.map(() => one).join(', ')}`,
      part.flat()
    )
  }
}

export async function deleteIds(
  db: CardDb,
  table: string,
  column: string,
  ids: string[]
): Promise<void> {
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500)
    await db.execute(
      `DELETE FROM ${table} WHERE ${column} IN (${part.map(() => '?').join(', ')})`,
      part
    )
  }
}

// `at` (date ISO) date de moins de `ms` millisecondes
export function recentEnough(at: string | null, now: number, ms: number): boolean {
  if (!at) return false
  const t = Date.parse(at)
  return Number.isFinite(t) && now - t < ms
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// trop de requêtes ou serveur indisponible : la source demande d'attendre
const busy = (e: unknown) => /\b(429|50[234])\b/.test(String(e))

// nouvel essai après 2, 4, 8, 16… s tant que l'erreur s'y prête
export async function withRetries<T>(
  run: () => Promise<T>,
  retries: number,
  retryable: (e: unknown) => boolean = busy
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run()
    } catch (e) {
      if (attempt >= retries || !retryable(e)) throw e
      await sleep(2000 * 2 ** attempt)
    }
  }
}

// GET JSON par la commande Rust card_data_get (User-Agent du projet, URL vérifiée)
export function getJson<T>(url: string, retries: number): Promise<T> {
  return withRetries(
    async () => JSON.parse(await invoke<string>('card_data_get', { url })) as T,
    retries
  )
}

// adresses d'images de la table `cards` envoyées au cache Rust ; rien n'est
// renvoyé quand Rust en connaît déjà autant (sauf `always`)
export async function pushImageUrls(db: CardDb, game: string, always: boolean): Promise<void> {
  const rows = await db.select<{ id: string; image_url: string }[]>(
    `SELECT id, image_url FROM cards WHERE image_url IS NOT NULL`
  )
  if (!always) {
    const known = await invoke<number>('image_sources_count', { game }).catch(() => -1)
    if (known === rows.length) return
  }
  await invoke('image_sources_set', {
    game,
    sources: Object.fromEntries(rows.map((r) => [r.id, r.image_url])),
  })
}

// ce qu'une mise à jour doit écrire, d'après les empreintes (card_hashes) :
// impressions nouvelles ou modifiées (toutes si force), impressions retirées,
// cartes logiques touchées, à réécrire (rewrite) ou disparues (gone).
// existingSql liste les impressions locales : SELECT card_id AS id, … AS root
export async function printChanges<P extends { id: string }>(
  db: CardDb,
  existingSql: string,
  prints: P[],
  o: {
    rootOf: (p: P) => string
    hashOf: (p: P) => string
    hasRoot: (root: string) => boolean
    force?: boolean
  }
) {
  const known = new Map(
    (await db.select<{ card_id: string; hash: string }[]>(`SELECT card_id, hash FROM card_hashes`)).map(
      (r) => [r.card_id, r.hash]
    )
  )
  const existing = await db.select<{ id: string; root: string }[]>(existingSql)
  const rootOfExisting = new Map(existing.map((r) => [r.id, r.root]))
  const incoming = new Set(prints.map((p) => p.id))
  const changed = prints
    .map((p) => ({ p, hash: o.hashOf(p) }))
    .filter(({ p, hash }) => o.force || known.get(p.id) !== hash)
  const removed = existing.map((r) => r.id).filter((id) => !incoming.has(id))
  // cartes logiques d'une impression nouvelle / modifiée, et celles dont une
  // impression a disparu (impression par défaut)
  const touched = new Set(changed.map(({ p }) => o.rootOf(p)))
  for (const id of removed) touched.add(rootOfExisting.get(id)!)
  return {
    changed,
    removed,
    touched,
    gone: [...touched].filter((r) => !o.hasRoot(r)),
    rewrite: [...touched].filter((r) => o.hasRoot(r)),
    stats: { changed: changed.length, removed: removed.length, unchanged: prints.length - changed.length },
  }
}

// versions locales après une mise à jour complète réussie
export function fullUpdateMeta(version: string, at: string, setsSig?: string): [string, string][] {
  const entries: [string, string][] = [
    ['db_version', version],
    ['synced_at', at],
    ['checked_at', at],
    ['full_at', at],
  ]
  if (setsSig) entries.push(['sets_sig', setsSig])
  return entries
}

// liste de colonnes écrite comme en SQL : `card_id, root, lang`
export const columns = (list: string) => list.split(',').map((c) => c.trim())

// colonnes de la table commune cards, les mêmes pour tous les jeux
export const CARD_COLS = columns(`id, name, image_url, image_url_small, image_url_cropped, legal_text`)
