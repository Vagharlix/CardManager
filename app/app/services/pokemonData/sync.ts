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
import { getGameEditions } from '~/services/settings'
import { hashString } from '~/utils/hash'
import {
  ASIA_EDITION,
  ASIA_PREFIX,
  CARD_COLS,
  CARD_ROW_COLS,
  PK_ASIAN_LANGS,
  PK_CATEGORIES,
  PK_INTL_LANGS,
  PRINT_COLS,
  cardColumns,
  isAsianId,
  logicalColumns,
  mapPokemon,
  mapPokemonAsia,
  metaType,
  pokemonPriceRows,
  printColumns,
  printHash,
  type AsianCatalog,
  type PokemonData,
  type TcgdexCard,
  type TcgdexPricing,
  type TcgdexSet,
} from './import'

// ============================================================
// MISE À JOUR DE LA BASE POKÉMON depuis TCGdex — incrémentale.
// Deux catalogues, mis à jour chacun à son rythme (cf. import.ts) :
//  - international (toujours) : vérification au plus une fois par
//    AUTO_HOURS au lancement (liste des extensions en GraphQL, une requête).
//    Inchangée et catalogue relu il y a moins de FULL_DAYS jours → rien
//    d'autre. Sinon (installation, « Force », extension nouvelle ou
//    complétée, au moins tous les FULL_DAYS jours) : toutes les cartes en
//    GraphQL (~50 pages de 500), comparées impression par impression
//    (empreintes) : seules les nouvelles / modifiées sont écrites ; plus le
//    nom de chaque carte en fr, de, it, es, pt (une requête par langue) ;
//  - asiatique (édition « asia » : réglage du jeu, ou cartes asiatiques
//    possédées) : extensions et cartes de chaque langue (ja, zh-tw, th, id,
//    zh-cn, ko), fusionnées par id. Retiré quand plus rien ne le demande.
//    TCGdex répond parfois 503 : nouvel essai après 2, 4, 8, 16, 32 s ; une
//    page dont quelques champs manquent (erreurs GraphQL partielles) est
//    gardée telle quelle.
//  - Prix : carte par carte (REST, dans la langue du catalogue de la carte),
//    pour les cartes possédées (chaque semaine) et la fiche ouverte (cf.
//    GameModule.prices).
// ============================================================

const GRAPHQL = 'https://api.tcgdex.net/v2/graphql'
const REST = 'https://api.tcgdex.net/v2'
export const AUTO_HOURS = 24
export const FULL_DAYS = 30
const PAGE_SIZE = 500
const RARITY_PAGE = 3000
const PAGE_DELAY_MS = 200
const PRICE_DELAY_MS = 120
// au plus autant de prix relus en une fois (le reste à la mise à jour suivante)
export const PRICE_BATCH = 1500
const RETRIES = 5
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS


// sans « rarity » : champ obligatoire du schéma GraphQL de TCGdex, absent de
// milliers de cartes asiatiques (la carte entière reviendrait vide) ; lu à
// part (cf. allCards)
const CARD_FIELDS = `id localId name category hp types stage regulationMark illustrator image suffix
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
type Scope = 'intl' | 'asia'

// ce qu'il faut lire chez TCGdex (injecté dans les tests) ; names et
// asian* sont facultatifs (sources de test sans noms traduits ni Asie)
export interface PokemonSource {
  sets(): Promise<TcgdexSet[]>
  cards(onPage?: (done: number) => void): Promise<TcgdexCard[]>
  // nom de chaque carte du catalogue international, par langue : langue → id → nom
  names?(langs: readonly string[]): Promise<Map<string, Map<string, string>>>
  // extensions de chaque langue asiatique, dans l'ordre de PK_ASIAN_LANGS
  asianSets?(): Promise<{ lang: string; sets: TcgdexSet[] }[]>
  asianCards?(lang: string, onPage?: (done: number) => void): Promise<TcgdexCard[]>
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

export function asianSignature(catalogs: { lang: string; sets: TcgdexSet[] }[]): string {
  return hashString(JSON.stringify(catalogs.map((c) => [c.lang, setsSignature(c.sets)])))
}

export function recentEnough(at: string | null, now: number, ms: number): boolean {
  if (!at) return false
  const t = Date.parse(at)
  return Number.isFinite(t) && now - t < ms
}

// lignes d'un catalogue : impressions asiatiques (« asia-… ») ou les autres
const inScope = (scope: Scope, column: string) =>
  `${column} ${scope === 'asia' ? '' : 'NOT '}LIKE '${ASIA_PREFIX}%'`
const rootInScope = (scope: Scope) => `root ${scope === 'asia' ? '' : 'NOT '}LIKE 'pka%'`
const setInScope = (scope: Scope) => `lang ${scope === 'asia' ? '!=' : '='} 'en'`

// écrit un catalogue (seulement ce qui a changé) ; force = tout réécrire.
// Les impressions de l'autre catalogue ne sont pas touchées.
export async function writePokemon(
  db: CardDb,
  data: PokemonData,
  opts: { force?: boolean; setsSig?: string; now?: Date; scope?: Scope } = {}
): Promise<Omit<PokemonStats, 'catalog'>> {
  const scope = opts.scope ?? 'intl'
  const at = (opts.now ?? new Date()).toISOString()
  const known = new Map(
    (await db.select<{ card_id: string; hash: string }[]>(`SELECT card_id, hash FROM card_hashes`)).map(
      (r) => [r.card_id, r.hash]
    )
  )
  const existing = await db.select<{ id: string; root: string }[]>(
    `SELECT card_id AS id, root FROM pk_prints WHERE ${inScope(scope, 'card_id')}`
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
  // noms traduits : réécrits seulement s'ils ont changé
  const namesSig = hashString(JSON.stringify(data.names.map((n) => [n.cardId, n.lang, n.name])))
  const namesKey = `names_sig:${scope}`
  const namesChanged = opts.force || (await meta(db, namesKey)) !== namesSig

  await db.execute('BEGIN TRANSACTION')
  try {
    await db.execute(`DELETE FROM pk_sets WHERE ${setInScope(scope)}`)
    await insertRows(
      db,
      'pk_sets',
      ['id', 'name', 'serie', 'released_at', 'official', 'total', 'lang'],
      data.sets.map((s) => [
        s.id,
        s.name,
        s.serie?.id ?? null,
        s.releaseDate?.slice(0, 10) ?? null,
        s.cardCount?.official ?? null,
        s.cardCount?.total ?? null,
        s.lang ?? 'en',
      ])
    )
    if (removed.length) {
      setProgress(60, 'Removing withdrawn cards…')
      for (const t of ['pk_prints', 'card_meta', 'card_hashes', 'card_prices', 'pk_names'])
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
    await db.execute(`DELETE FROM pk_legality WHERE ${rootInScope(scope)}`)
    await insertRows(
      db,
      'pk_legality',
      ['root', 'format', 'status'],
      data.legality.map((l) => [l.root, l.format, l.status])
    )
    if (namesChanged) {
      setProgress(85, 'Writing translated names…')
      await db.execute(`DELETE FROM pk_names WHERE ${inScope(scope, 'card_id')}`)
      await insertRows(db, 'pk_names', ['card_id', 'lang', 'name'], data.names.map((n) => [n.cardId, n.lang, n.name]))
      await db.execute(`INSERT INTO pk_names_fts(pk_names_fts) VALUES ('rebuild')`)
    }
    if (touched.size) {
      setProgress(90, 'Building the search index…')
      await db.execute(`INSERT INTO pk_cards_fts(pk_cards_fts) VALUES ('rebuild')`)
    }
    const entries: [string, string][] =
      scope === 'asia'
        ? [
            ['full_at:asia', at],
            ['checked_at:asia', at],
          ]
        : [
            ['db_version', at],
            ['synced_at', at],
            ['checked_at', at],
            ['full_at', at],
          ]
    if (opts.setsSig) entries.push([scope === 'asia' ? 'sets_sig:asia' : 'sets_sig', opts.setsSig])
    if (namesChanged) entries.push([namesKey, namesSig])
    await setMeta(db, entries)
    await db.execute('COMMIT')
  } catch (err) {
    await db.execute('ROLLBACK').catch(() => {})
    throw err
  }
  return { changed: changed.length, removed: removed.length, unchanged: data.prints.length - changed.length }
}

// cartes asiatiques retirées (édition désactivée, aucune possédée)
export async function removeAsian(db: CardDb): Promise<number> {
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM pk_prints WHERE ${inScope('asia', 'card_id')}`
  )
  const n = rows[0]?.n ?? 0
  if (!n) return 0
  await db.execute('BEGIN TRANSACTION')
  try {
    for (const t of ['pk_prints', 'card_meta', 'card_hashes', 'card_prices', 'pk_names'])
      await db.execute(`DELETE FROM ${t} WHERE ${inScope('asia', 'card_id')}`)
    await db.execute(`DELETE FROM cards WHERE ${inScope('asia', 'id')}`)
    await db.execute(`DELETE FROM pk_cards WHERE ${rootInScope('asia')}`)
    await db.execute(`DELETE FROM pk_legality WHERE ${rootInScope('asia')}`)
    await db.execute(`DELETE FROM pk_sets WHERE ${setInScope('asia')}`)
    await db.execute(
      `DELETE FROM sync_meta WHERE key IN ('full_at:asia', 'checked_at:asia', 'sets_sig:asia', 'names_sig:asia')`
    )
    await db.execute(`INSERT INTO pk_names_fts(pk_names_fts) VALUES ('rebuild')`)
    await db.execute(`INSERT INTO pk_cards_fts(pk_cards_fts) VALUES ('rebuild')`)
    await db.execute('COMMIT')
  } catch (err) {
    await db.execute('ROLLBACK').catch(() => {})
    throw err
  }
  return n
}

export async function hasAsianCards(db: CardDb): Promise<boolean> {
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM (SELECT 1 FROM pk_prints WHERE ${inScope('asia', 'card_id')} LIMIT 1)`
  )
  return (rows[0]?.n ?? 0) > 0
}

const add = (a: PokemonStats, b: Omit<PokemonStats, 'catalog'>) => {
  a.changed += b.changed
  a.removed += b.removed
  a.unchanged += b.unchanged
}

// catalogue international, puis asiatique (si `asia`) ; asiatique retiré
// sinon (testé sans réseau)
export async function updatePokemon(
  db: CardDb,
  source: PokemonSource,
  opts: { force?: boolean; now?: Date; asia?: boolean } = {}
): Promise<PokemonStats> {
  const now = opts.now ?? new Date()
  const total: PokemonStats = { changed: 0, removed: 0, unchanged: 0, catalog: false }
  const local = await meta(db, 'db_version')
  setProgress(2, 'Checking for updates…')
  const sets = await source.sets()
  const sig = setsSignature(sets)
  // noms traduits jamais lus (base d'avant la migration 002) : catalogue relu
  const namesMissing = !!source.names && !(await meta(db, 'names_sig:intl'))
  const due =
    !!opts.force ||
    !local ||
    namesMissing ||
    (await meta(db, 'sets_sig')) !== sig ||
    !recentEnough(await meta(db, 'full_at'), now.getTime(), FULL_DAYS * DAY_MS)
  if (due) {
    setProgress(5, 'Downloading card data…')
    const cards = await source.cards((done) =>
      setProgress(5 + Math.min(45, Math.round(done / 500)), `Downloading card data… ${done.toLocaleString('en')}`)
    )
    let names: Map<string, Map<string, string>> | undefined
    if (source.names) {
      setProgress(52, 'Downloading translated names…')
      names = await source.names(PK_INTL_LANGS)
    }
    const data = mapPokemon(sets, cards, names)
    if (!data.prints.length) throw new Error('TCGdex returned no cards')
    add(total, await writePokemon(db, data, { force: opts.force, setsSig: sig, now, scope: 'intl' }))
    total.catalog = true
  } else {
    await setMeta(db, [['checked_at', now.toISOString()]])
  }

  if (opts.asia && source.asianSets && source.asianCards) {
    setProgress(2, 'Checking Asian cards…')
    const catalogs = await source.asianSets()
    const asiaSig = asianSignature(catalogs)
    const dueAsia =
      !!opts.force ||
      (await meta(db, 'sets_sig:asia')) !== asiaSig ||
      !recentEnough(await meta(db, 'full_at:asia'), now.getTime(), FULL_DAYS * DAY_MS)
    if (dueAsia) {
      const withCards: AsianCatalog[] = []
      let read = 0
      for (const c of catalogs) {
        const cards = await source.asianCards(c.lang, (done) =>
          setProgress(
            5 + Math.min(45, Math.round((read + done) / 600)),
            `Downloading Asian cards… ${(read + done).toLocaleString('en')}`
          )
        )
        read += cards.length
        withCards.push({ lang: c.lang, sets: c.sets, cards })
      }
      const data = mapPokemonAsia(withCards)
      add(total, await writePokemon(db, data, { force: opts.force, setsSig: asiaSig, now, scope: 'asia' }))
      total.catalog = true
    }
  } else if (!opts.asia && (await hasAsianCards(db))) {
    total.removed += await removeAsian(db)
  }
  return total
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
const retryable = (e: unknown) =>
  /\b(429|50[0234])\b|timed? ?out|connection|no available server/i.test(String(e))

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
    const text = await invoke<string>('card_data_post', { url: GRAPHQL, body: JSON.stringify({ query }) })
    let answer: GraphQlAnswer<T>
    try {
      answer = JSON.parse(text) as GraphQlAnswer<T>
    } catch {
      // « no available server » : TCGdex débordé, nouvel essai
      throw new Error(`TCGdex: ${text.slice(0, 80)}`)
    }
    // erreurs partielles (un champ manquant sur une carte) : on garde les données
    if (!answer.data) throw new Error(answer.errors?.[0]?.message ?? 'TCGdex: empty answer')
    return answer.data
  })
}

// @locale(lang: …) : une langue de TCGdex (anglais par défaut)
const locale = (lang?: string) => (lang ? ` @locale(lang: "${lang}")` : '')
const SET_FIELDS = 'id name releaseDate serie { id } cardCount { official total }'

async function allCards(lang: string | undefined, onPage?: (done: number) => void): Promise<TcgdexCard[]> {
  const out: TcgdexCard[] = []
  const rarity = new Map<string, string>()
  // les catégories gardent leur nom anglais dans le filtre des langues
  // asiatiques (vérifié : mêmes nombres de cartes qu'en parcourant les extensions)
  for (const category of PK_CATEGORIES) {
    for (let page = 1; ; page++) {
      const d = await graphql<{ cards?: (TcgdexCard | null)[] | null }>(
        `{ cards(filters: {category: "${category}"}, pagination: {page: ${page}, itemsPerPage: ${PAGE_SIZE}})${locale(lang)} { ${CARD_FIELDS} } }`
      )
      const list = (d.cards ?? []).filter((c): c is TcgdexCard => !!c?.id)
      out.push(...list)
      onPage?.(out.length)
      if ((d.cards ?? []).length < PAGE_SIZE) break
      await sleep(PAGE_DELAY_MS)
    }
    // raretés : une carte sans rareté revient vide ici, sans rien perdre d'autre
    for (let page = 1; ; page++) {
      const d = await graphql<{ cards?: ({ id: string; rarity?: string | null } | null)[] | null }>(
        `{ cards(filters: {category: "${category}"}, pagination: {page: ${page}, itemsPerPage: ${RARITY_PAGE}})${locale(lang)} { id rarity } }`
      )
      for (const c of d.cards ?? []) if (c?.id && c.rarity) rarity.set(c.id, c.rarity)
      if ((d.cards ?? []).length < RARITY_PAGE) break
      await sleep(PAGE_DELAY_MS)
    }
  }
  for (const c of out) c.rarity = rarity.get(c.id) ?? null
  return out
}

export const tcgdexSource: PokemonSource = {
  async sets() {
    const d = await graphql<{ sets?: TcgdexSet[] | null }>(`{ sets { ${SET_FIELDS} } }`)
    return (d.sets ?? []).filter((s): s is TcgdexSet => !!s?.id)
  },
  cards: (onPage) => allCards(undefined, onPage),
  // une requête par langue : chaque extension avec le nom de ses cartes
  async names(langs) {
    const out = new Map<string, Map<string, string>>()
    for (const lang of langs) {
      const d = await graphql<{ sets?: { cards?: ({ id: string; name: string } | null)[] | null }[] | null }>(
        `{ sets${locale(lang)} { id cards { id name } } }`
      )
      const byId = new Map<string, string>()
      for (const s of d.sets ?? [])
        for (const c of s?.cards ?? []) if (c?.id && c.name) byId.set(c.id, c.name)
      out.set(lang, byId)
      await sleep(PAGE_DELAY_MS)
    }
    return out
  },
  async asianSets() {
    const out: { lang: string; sets: TcgdexSet[] }[] = []
    for (const lang of PK_ASIAN_LANGS) {
      const d = await graphql<{ sets?: TcgdexSet[] | null }>(`{ sets${locale(lang)} { ${SET_FIELDS} } }`)
      out.push({ lang, sets: (d.sets ?? []).filter((s): s is TcgdexSet => !!s?.id) })
    }
    return out
  },
  asianCards: (lang, onPage) => allCards(lang, onPage),
}

// édition asiatique voulue : réglage du jeu, ou cartes asiatiques dans la
// collection (synchronisée depuis un autre appareil : elles doivent s'afficher)
export async function wantsAsianCards(): Promise<boolean> {
  if ((await getGameEditions('pokemon')).includes(ASIA_EDITION)) return true
  try {
    const { user } = await useDatabase()
    const rows = await user.select<{ n: number }[]>(
      `SELECT COUNT(*) AS n FROM (SELECT 1 FROM collection
         WHERE game = 'pokemon' AND deleted_at IS NULL AND card_id LIKE '${ASIA_PREFIX}%' LIMIT 1)`
    )
    return (rows[0]?.n ?? 0) > 0
  } catch {
    return false
  }
}

export async function syncPokemon(
  options: { force?: boolean; auto?: boolean } = {},
  source: PokemonSource = tcgdexSource
): Promise<CardDataReport | null> {
  if (isSyncing.value) return null
  const db = (await useDatabase()).cards('pokemon')
  const asia = await wantsAsianCards()
  const local = await meta(db, 'db_version')
  // vérification quotidienne au plus ; l'édition asiatique demandée et pas
  // encore installée (ou plus voulue) se fait tout de suite
  const asiaPending = asia !== (await hasAsianCards(db))
  if (
    options.auto &&
    local &&
    !asiaPending &&
    recentEnough(await meta(db, 'checked_at'), Date.now(), AUTO_HOURS * HOUR_MS)
  ) {
    await pushImageSources(db, false).catch(() => {})
    return null
  }
  isSyncing.value = true
  syncError.value = null
  try {
    const stats = await updatePokemon(db, source, { force: options.force, asia })
    await pushImageSources(db, stats.changed > 0 || stats.removed > 0 || !!options.force)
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

// adresse REST d'une carte : dans la langue de son catalogue (les cartes
// asiatiques n'existent pas en anglais chez TCGdex)
export type PriceTarget = { lang: string; tcgdexId: string }
const defaultTarget = (id: string): PriceTarget =>
  isAsianId(id) ? { lang: 'ja', tcgdexId: id.slice(ASIA_PREFIX.length) } : { lang: 'en', tcgdexId: id }

export async function fetchPokemonPrices(
  ids: string[],
  get: (url: string) => Promise<string> = (url) => withRetries(() => invoke<string>('card_data_get', { url })),
  delayMs = PRICE_DELAY_MS,
  targets?: Map<string, PriceTarget>
): Promise<PriceWrite[]> {
  const rows: PriceWrite[] = []
  for (const [i, id] of [...new Set(ids)].slice(0, PRICE_BATCH).entries()) {
    if (i && delayMs) await sleep(delayMs)
    const t = targets?.get(id) ?? defaultTarget(id)
    try {
      const card = JSON.parse(await get(`${REST}/${t.lang}/cards/${encodeURIComponent(t.tcgdexId)}`)) as {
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
  const db = (await useDatabase()).cards('pokemon')
  // langue du catalogue des cartes asiatiques
  const asian = ids.filter(isAsianId)
  const targets = new Map<string, PriceTarget>()
  for (let i = 0; i < asian.length; i += 500) {
    const part = asian.slice(i, i + 500)
    const rows = await db.select<{ card_id: string; lang: string; tcgdex_id: string | null }[]>(
      `SELECT card_id, lang, tcgdex_id FROM pk_prints WHERE card_id IN (${part.map(() => '?').join(', ')})`,
      part
    )
    for (const r of rows)
      targets.set(r.card_id, { lang: r.lang, tcgdexId: r.tcgdex_id ?? r.card_id.slice(ASIA_PREFIX.length) })
  }
  const rows = await fetchPokemonPrices(ids, undefined, undefined, targets)
  return writePrices(db, rows)
}

// base de test (E2E, tests) : écrit un catalogue fourni, sans réseau ;
// asia : le catalogue asiatique aussi (échantillon par langue)
export async function seedPokemon(
  sets: TcgdexSet[],
  cards: TcgdexCard[],
  asia?: AsianCatalog[]
): Promise<Omit<PokemonStats, 'catalog'>> {
  const db = (await useDatabase()).cards('pokemon')
  const stats = await writePokemon(db, mapPokemon(sets, cards), { setsSig: setsSignature(sets) })
  if (asia?.length) {
    const more = await writePokemon(db, mapPokemonAsia(asia), {
      scope: 'asia',
      setsSig: asianSignature(asia),
    })
    stats.changed += more.changed
    stats.unchanged += more.unchanged
  }
  await pushImageSources(db, true).catch(() => {})
  return stats
}

export type { PokemonData }
export { ASIA_EDITION }
