import { afterAll, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'

// ============================================================
// Mise à jour Pokémon sur le VRAI catalogue TCGdex (réseau, ~50 requêtes
// GraphQL, ~25 Mo), avec la vraie source (card_data_post / card_data_get
// remplacées par fetch) : TCG Pocket écarté, cartes logiques, légalités,
// indices d'images, prix d'une carte, puis une 2e mise à jour qui ne doit
// rien réécrire.
// Lancé seulement avec PKM_LIVE=1 :
//   cd app && PKM_LIVE=1 npx vitest run test/unit/pokemonLive.test.ts
// ============================================================

const h = vi.hoisted(() => ({ dbs: null as unknown as TestDatabases }))
vi.mock('~/composables/useDatabase', () => ({
  useDatabase: async () => h.dbs,
  resetDatabaseInstance: () => {},
}))
const UA = { 'User-Agent': 'card-manager/0.1 (+https://github.com/Vagharlix/card-manager)' }
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (cmd: string, args: { url: string; body?: string }) => {
    const res =
      cmd === 'card_data_post'
        ? await fetch(args.url, {
            method: 'POST',
            headers: { ...UA, 'Content-Type': 'application/json' },
            body: args.body,
          })
        : cmd === 'card_data_get'
          ? await fetch(args.url, { headers: UA })
          : null
    if (!res) throw new Error(`unexpected invoke ${cmd}`)
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`)
    return res.text()
  },
}))

const { updatePokemon, tcgdexSource, fetchPokemonPrices } = await import('~/services/pokemonData/sync')

describe.skipIf(!process.env.PKM_LIVE)('TCGdex réel', () => {
  const dbs = createTestDatabases()
  h.dbs = dbs
  afterAll(() => {
    for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana, dbs.pokemon]) db.close()
  })
  const q = <T>(sql: string) => dbs.pokemon.raw.prepare(sql).all() as T[]

  it('catalogue complet, puis rien à réécrire ; prix d’une carte', async () => {
    const t0 = Date.now()
    const first = await updatePokemon(dbs.pokemon as never, tcgdexSource)
    console.log('TCGdex', first, `${Date.now() - t0} ms`, `${dbs.pokemon.queries} requêtes`)
    expect(first.catalog).toBe(true)
    expect(first.changed).toBeGreaterThan(18000)
    const [stats] = q<{ prints: number; cards: number; noImage: number; pocket: number; standard: number }>(
      `SELECT (SELECT COUNT(*) FROM pk_prints) AS prints, (SELECT COUNT(*) FROM pk_cards) AS cards,
              (SELECT COUNT(*) FROM pk_prints WHERE image_hint IS NULL) AS noImage,
              (SELECT COUNT(*) FROM pk_sets WHERE serie = 'tcgp') AS pocket,
              (SELECT COUNT(*) FROM pk_cards WHERE root NOT IN
                 (SELECT root FROM pk_legality WHERE format = 'standard')) AS standard`
    )
    console.log(stats)
    expect(stats!.pocket).toBe(0)
    expect(stats!.standard).toBeGreaterThan(1000)
    expect(q(`SELECT COUNT(*) AS n FROM pk_cards WHERE default_print NOT IN (SELECT card_id FROM pk_prints)`)).toEqual([{ n: 0 }])

    const again = await updatePokemon(dbs.pokemon as never, tcgdexSource, {
      now: new Date(Date.now() + 31 * 86_400_000),
    })
    expect(again).toMatchObject({ catalog: true, changed: 0, removed: 0 })

    const prices = await fetchPokemonPrices(['sv03.5-025'])
    console.log(prices)
    expect(prices.length).toBeGreaterThan(0)
  }, 600_000)
})
