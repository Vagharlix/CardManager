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
  // vrai importeur, sans réseau ; asia : catalogue asiatique (échantillon par
  // langue), sinon retiré
  ;(window as any).__seedPokemon = async (sample: {
    sets: unknown[]
    cards: unknown[]
    asia?: unknown[]
  }) => {
    const { seedPokemon, removeAsian } = await import('~/services/pokemonData/sync')
    if (!sample.asia) await removeAsian((await useDatabase()).cards('pokemon') as never)
    return seedPokemon(sample.sets as never, sample.cards as never, sample.asia as never)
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

  // une connexion par base (src-tauri/src/db_pool.rs) : des requêtes
  // envoyées l'une après l'autre sur une base de cartes pendant que d'autres
  // bases travaillent (comme les pages pendant une installation) restent sur
  // la même connexion — une table TEMP n'existe que dans celle qui l'a créée —
  // et une transaction écrite requête par requête tient jusqu'au bout (sinon
  // « database is locked » au bout de 5 s, comme sur le téléphone en v1.0.0)
  ;(window as any).__dbConnectionProbe = async (n = 3000) => {
    const dbs = await useDatabase()
    const db = dbs.cards('lorcana')
    let stop = false
    const noise = [dbs.user, dbs.cards('ygo'), dbs.cards('mtg')].map(async (other) => {
      while (!stop) await other.select('SELECT count(*) FROM sqlite_master').catch(() => {})
    })
    try {
      await db.execute('CREATE TEMP TABLE IF NOT EXISTS conn_probe (x)')
      let switches = 0
      for (let i = 0; i < n; i++)
        await db.execute('INSERT INTO temp.conn_probe (x) VALUES (?)', [i]).catch(() => switches++)
      await db.execute('DROP TABLE IF EXISTS temp.conn_probe').catch(() => {})

      await db.execute('CREATE TABLE IF NOT EXISTS tx_probe (x)')
      let error: string | null = null
      await db.execute('BEGIN TRANSACTION')
      try {
        for (let i = 0; i < n / 3; i++) await db.execute('INSERT INTO tx_probe (x) VALUES (?)', [i])
      } catch (e) {
        error = String(e)
      }
      await db.execute('ROLLBACK').catch(() => {})
      const left = await db.select<{ n: number }[]>('SELECT count(*) AS n FROM tx_probe')
      await db.execute('DROP TABLE IF EXISTS tx_probe').catch(() => {})
      return { switches, error, left: left[0]?.n ?? -1 }
    } finally {
      stop = true
      await Promise.all(noise)
    }
  }

  // expose to the WebView global so WebdriverIO can call it via execute()
  ;(window as unknown as { __resetTestDb: () => Promise<void> }).__resetTestDb = resetTestDb
})
