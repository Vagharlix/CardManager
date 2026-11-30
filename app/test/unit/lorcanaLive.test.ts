import { afterAll, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'

// ============================================================
// Mise à jour Lorcana sur le VRAI catalogue Lorcast (réseau), avec la vraie
// source (requêtes card_data_get remplacées par fetch) : toutes les
// extensions, cartes logiques, légalités, prix, indices d'images, puis une
// 2e mise à jour qui ne doit rien réécrire.
// Lancé seulement avec LOR_LIVE=1 :
//   cd app && LOR_LIVE=1 npx vitest run test/unit/lorcanaLive.test.ts
// ============================================================

const h = vi.hoisted(() => ({ dbs: null as unknown as TestDatabases }))
vi.mock('~/composables/useDatabase', () => ({
  useDatabase: async () => h.dbs,
  resetDatabaseInstance: () => {},
}))
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (cmd: string, args: { url: string }) => {
    if (cmd !== 'card_data_get') throw new Error(`unexpected invoke ${cmd}`)
    const res = await fetch(args.url, {
      headers: { 'User-Agent': 'card-manager/0.1 (+https://github.com/Vagharlix/card-manager)' },
    })
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`)
    return res.text()
  },
}))

const { updateLorcana, lorcastSource } = await import('~/services/lorcanaData/sync')

describe.skipIf(!process.env.LOR_LIVE)('Lorcast réel', () => {
  const dbs = createTestDatabases()
  h.dbs = dbs
  afterAll(() => {
    for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana]) db.close()
  })
  const q = <T>(sql: string) => dbs.lorcana.raw.prepare(sql).all() as T[]

  it('catalogue complet, puis rien à réécrire', async () => {
    const t0 = Date.now()
    const first = await updateLorcana(dbs.lorcana as never, lorcastSource)
    console.log('Lorcast', first, `${Date.now() - t0} ms`, `${dbs.lorcana.queries} requêtes`)
    expect(first.catalog).toBe(true)
    expect(first.changed).toBeGreaterThan(3000)
    const [stats] = q<{ prints: number; cards: number; noImage: number; prices: number; banned: number }>(
      `SELECT (SELECT COUNT(*) FROM lor_prints) AS prints, (SELECT COUNT(*) FROM lor_cards) AS cards,
              (SELECT COUNT(*) FROM lor_prints WHERE image_hint IS NULL) AS noImage,
              (SELECT COUNT(*) FROM card_prices) AS prices,
              (SELECT COUNT(*) FROM card_legality WHERE status = 'banned') AS banned`
    )
    console.log(stats)
    // quelques cartes n'ont pas d'image chez Lorcast (repli TCGplayer, cf. imageSources)
    expect(stats!.noImage).toBeLessThan(20)
    expect(stats!.cards).toBeGreaterThan(2500)
    expect(stats!.prices).toBeGreaterThan(3000)
    expect(stats!.banned).toBeGreaterThan(0)
    expect(q(`SELECT COUNT(*) AS n FROM lor_cards WHERE default_print NOT IN (SELECT card_id FROM lor_prints)`)).toEqual([{ n: 0 }])

    const again = await updateLorcana(dbs.lorcana as never, lorcastSource, {
      now: new Date(Date.now() + 8 * 86_400_000),
    })
    expect(again).toMatchObject({ catalog: true, changed: 0, removed: 0 })
  }, 300_000)
})
