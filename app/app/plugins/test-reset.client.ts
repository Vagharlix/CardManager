import { useDatabase } from '~/composables/useDatabase'

// ============================================================
// TEST RESET PLUGIN  (test mode only)
//
// Exposes window.__resetTestDb() so E2E specs can wipe the user
// database between tests, guaranteeing each test starts clean.
// Only registered when VITE_TEST_MODE === 'true', so it never
// ships in dev or production builds.
//
// It empties every user table except migration bookkeeping, then
// the test recreates whatever state it needs.
// ============================================================

export default defineNuxtPlugin(() => {
  if (import.meta.env.VITE_TEST_MODE !== 'true') return

  // tables we must NOT wipe (migration tracking from tauri-plugin-sql)
  const PROTECTED = new Set(['_sqlx_migrations', 'sqlite_sequence'])

  async function resetTestDb(): Promise<void> {
    const { user } = await useDatabase()

    // discover all user tables dynamically
    const tables = await user.select<{ name: string }[]>(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
    )

    // disable FK checks while wiping to avoid order issues
    await user.execute('PRAGMA foreign_keys = OFF')
    for (const t of tables) {
      if (PROTECTED.has(t.name)) continue
      await user.execute(`DELETE FROM ${t.name}`)
    }
    await user.execute('PRAGMA foreign_keys = ON')
  }

  // game : jeu de la carte (YGO par défaut, comme les specs d'origine)
  ;(window as any).__seedOwned = async (cardId: string, qty = 1, game = 'ygo') => {
    const { user } = await useDatabase()

    const cols = await user.select<{ name: string; notnull: number; dflt_value: unknown }[]>(
      `PRAGMA table_info(collection)`
    )
    const colNames = cols.map((c) => c.name)

    const id =
      (globalThis.crypto?.randomUUID?.() as string) ||
      `seed-${Date.now()}-${Math.random().toString(16).slice(2)}`
    const nowIso = new Date().toISOString()

    const values: Record<string, unknown> = {
      id,
      card_id: cardId,
      game,
      quantity: qty,
    }
    if (colNames.includes('condition')) values.condition = 'NM'
    if (colNames.includes('language')) values.language = 'en'
    if (colNames.includes('printing_id')) values.printing_id = null
    if (colNames.includes('created_at')) values.created_at = nowIso
    if (colNames.includes('updated_at')) values.updated_at = nowIso
    if (colNames.includes('deleted_at')) values.deleted_at = null

    for (const c of cols) {
      if (c.notnull === 1 && c.dflt_value === null && !(c.name in values)) {
        values[c.name] = ''
      }
    }

    const keys = Object.keys(values)
    const placeholders = keys.map(() => '?').join(', ')
    const params = keys.map((k) => values[k])
    await user.execute(
      `INSERT INTO collection (${keys.join(', ')}) VALUES (${placeholders})`,
      params
    )
    return { id, cardId, qty, columns: colNames }
  }

  // raretés d'une impression dans la base de cartes (la fixture n'en a pas :
  // table créée par la migration ygo 002, remplie seulement par la synchro)
  ;(window as any).__seedRarities = async (setCode: string, list: string[]) => {
    const ygo = (await useDatabase()).cards('ygo')
    await ygo.execute(`DELETE FROM printing_rarities WHERE set_code = ?`, [setCode])
    for (const r of list)
      await ygo.execute(`INSERT INTO printing_rarities (set_code, rarity) VALUES (?, ?)`, [
        setCode,
        r,
      ])
  }

  // base Magic : importe des objets Scryfall (échantillon du spec) avec le
  // vrai importeur, sans réseau
  ;(window as any).__seedMtg = async (items: unknown[]) => {
    const { importMtg } = await import('~/services/mtgData/sync')
    const db = (await useDatabase()).cards('mtg')
    let done = false
    return importMtg(
      db,
      async () => {
        done = true
        return { items: items as never[], read: 1, total: 1, done }
      },
      'e2e'
    )
  }

  // base Riftbound : écrit un échantillon RiftHunt (fichier en masse +
  // objets « carte ») avec le vrai importeur, sans réseau
  ;(window as any).__seedRiftbound = async (sample: { bulk: unknown; prints: unknown[] }) => {
    const { seedRiftbound } = await import('~/services/riftboundData/sync')
    return seedRiftbound(sample.bulk as never, sample.prints as never)
  }

  // base Lorcana : écrit un échantillon Lorcast (extensions + cartes) avec le
  // vrai importeur, sans réseau
  ;(window as any).__seedLorcana = async (sample: { sets: unknown[]; cards: unknown[] }) => {
    const { seedLorcana } = await import('~/services/lorcanaData/sync')
    return seedLorcana(sample.sets as never, sample.cards as never)
  }

  // base Pokémon : écrit un échantillon TCGdex (extensions + cartes) avec le
  // vrai importeur, sans réseau
  ;(window as any).__seedPokemon = async (sample: { sets: unknown[]; cards: unknown[] }) => {
    const { seedPokemon } = await import('~/services/pokemonData/sync')
    return seedPokemon(sample.sets as never, sample.cards as never)
  }

  // prix donnés par le spec (captures du README : vrais prix récupérés à part),
  // écrits comme par une source de prix, puis les écrans relisent leurs valeurs
  ;(window as any).__seedPrices = async (game: string, rows: unknown[]) => {
    const { writePrices, markPricesRefreshed, pricesVersion } = await import('~/services/prices')
    const db = (await useDatabase()).cards(game)
    const n = await writePrices(db as never, rows as never)
    await markPricesRefreshed(db as never)
    pricesVersion.value++
    return n
  }

  // transaction après des requêtes simultanées (comme au démarrage de l'appli) :
  // export puis réimport d'une sauvegarde = même écriture que la synchro
  ;(window as any).__txProbe = async () => {
    const { user } = await useDatabase()
    await Promise.all(Array.from({ length: 8 }, () => user.select('SELECT 1')))
    const { exportBackup, importBackup } = await import('~/services/backup')
    const stats = await importBackup(await exportBackup())
    await Promise.all(Array.from({ length: 8 }, () => user.select('SELECT 1')))
    const again = await importBackup(await exportBackup())
    return { stats, again }
  }

  // expose to the WebView global so WebdriverIO can call it via execute()
  ;(window as unknown as { __resetTestDb: () => Promise<void> }).__resetTestDb = resetTestDb
})
