import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, TestDatabase, type TestDatabases } from './helpers/testDb'
import { createSeeder } from './helpers/seed'

// ============================================================
// Prix (contrat commun card_prices, services/prices) : lecture (impression,
// rareté, foil, devise jamais convertie), valeur de la collection et des
// rangements, tri par valeur, lignes écrites par chaque source (YGOPRODeck,
// Scryfall, RiftHunt), mise à jour à l'âge prévu ; clarifications de règles
// (Riftbound FAQ, Scryfall à la demande).
// ============================================================

const h = vi.hoisted(() => ({
  dbs: null as unknown as TestDatabases,
  invoked: [] as { cmd: string; args: any }[],
}))
vi.mock('~/composables/useDatabase', () => ({
  useDatabase: async () => h.dbs,
  resetDatabaseInstance: () => {},
}))
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (cmd: string, args: any) => {
    h.invoked.push({ cmd, args })
    throw new Error(`unexpected invoke ${cmd}`)
  },
  convertFileSrc: (p: string) => p,
}))

const prices = await import('~/services/prices')
const { listCollectionCards } = await import('~/services/collection')
const { listContainerCards, listUnrangedCards, listBinderSlots } = await import(
  '~/services/containers'
)
const { invalidateSettingsCache, setPriceCurrency, getGlobalSettings, setEnabledGames } =
  await import('~/services/settings')
const { ygoPriceRows } = await import('~/services/sync')
const { mtgPriceRows } = await import('~/services/mtgData/import')
const { fetchMtgPrices } = await import('~/services/mtgData/sync')
const { mapScryfallRulings, mtgRulings } = await import('~/services/mtgData/rulings')
const { riftboundPriceRows, rulingRows, cleanRulingText } = await import(
  '~/services/riftboundData/import'
)
const rbSync = await import('~/services/riftboundData/sync')
const { registerGameModule, unregisterGameModule, gameModule } = await import(
  '~/services/game/modules'
)

const DM = '46986414'
const DM_ALT = '36996508'
const POT = '55144522'

let dbs: TestDatabases
let seed: ReturnType<typeof createSeeder>

function price(
  db: TestDatabase,
  cardId: string,
  currency: 'eur' | 'usd',
  normal: number | null,
  foil: number | null = null,
  printing = '',
  updatedAt = new Date().toISOString()
) {
  db.raw
    .prepare(
      `INSERT OR REPLACE INTO card_prices (card_id, printing, currency, normal, foil, source, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(cardId, printing, currency, normal, foil, currency === 'eur' ? 'cardmarket' : 'tcgplayer', updatedAt)
}

beforeEach(async () => {
  dbs = createTestDatabases()
  h.dbs = dbs
  h.invoked = []
  invalidateSettingsCache()
  seed = createSeeder(dbs)
  seed.card(DM, 'Dark Magician')
  seed.card(DM_ALT, 'Dark Magician', DM)
  seed.card(POT, 'Pot of Greed')
  await setPriceCurrency('eur')
})

afterEach(() => {
  for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound]) db.close()
})

describe('lecture des prix', () => {
  it('impression + rareté, puis impression, puis carte ; foil sinon normal ; devise jamais convertie', async () => {
    price(dbs.ygo, DM, 'eur', 0.5)
    price(dbs.ygo, DM, 'usd', 0.4)
    price(dbs.ygo, DM, 'usd', 3, null, 'LOB-EN005')
    price(dbs.ygo, DM, 'usd', 12, null, 'LOB-EN005@Ultra Rare')
    const map = await prices.pricesOf('ygo', [{ cardId: DM }])
    const pick = (item: object, cur: 'eur' | 'usd') =>
      prices.pickPrice(map, { cardId: DM, ...item }, cur)?.amount ?? null
    expect(pick({ printingId: 'LOB-EN005', rarity: 'Ultra Rare' }, 'usd')).toBe(12)
    expect(pick({ printingId: 'LOB-EN005', rarity: 'Secret Rare' }, 'usd')).toBe(3)
    expect(pick({ printingId: 'LOB-EN005' }, 'usd')).toBe(3)
    expect(pick({}, 'usd')).toBe(0.4)
    // en euros : pas de prix par impression → la carte (jamais le prix en dollars)
    expect(pick({ printingId: 'LOB-EN005', rarity: 'Ultra Rare' }, 'eur')).toBe(0.5)
    expect(pick({}, 'eur')).toBe(0.5)
  })

  it('foil : prix foil s’il est coté, sinon normal ; carte cotée seulement en foil', async () => {
    price(dbs.mtg, 'a', 'eur', 1, 4)
    price(dbs.mtg, 'b', 'eur', 2, null)
    price(dbs.mtg, 'c', 'eur', null, 9)
    const map = await prices.pricesOf('mtg', [{ cardId: 'a' }, { cardId: 'b' }, { cardId: 'c' }])
    expect(prices.pickPrice(map, { cardId: 'a', foil: true }, 'eur')).toMatchObject({ amount: 4, foil: true })
    expect(prices.pickPrice(map, { cardId: 'a' }, 'eur')).toMatchObject({ amount: 1, foil: false })
    expect(prices.pickPrice(map, { cardId: 'b', foil: true }, 'eur')).toMatchObject({ amount: 2, foil: false })
    expect(prices.pickPrice(map, { cardId: 'c' }, 'eur')).toMatchObject({ amount: 9, foil: true })
    expect(prices.pickPrice(map, { cardId: 'zz' }, 'eur')).toBeNull()
    const v = prices.summarize(
      map,
      [
        { cardId: 'a', quantity: 2 },
        { cardId: 'a', foil: true },
        { cardId: 'zz', quantity: 3 },
      ],
      'eur'
    )
    expect(v).toMatchObject({ total: 6, priced: 3, unpriced: 3 })
  })

  it('devise affichée : celle choisie si le jeu la fournit, sinon la sienne', () => {
    const base = gameModule('riftbound')
    registerGameModule({
      ...base,
      def: { ...base.def, id: 'usdonly', label: 'USD only' },
      prices: { currencies: ['usd'], maxAgeDays: 7, refresh: async () => 0 },
    })
    try {
      expect(prices.displayCurrency('usdonly', 'eur')).toBe('usd')
      expect(prices.displayCurrency('ygo', 'eur')).toBe('eur')
      expect(prices.displayCurrency('ygo', 'usd')).toBe('usd')
    } finally {
      unregisterGameModule('usdonly')
    }
  })

  it('formatage, nombres lus dans les sources, devise par défaut selon la langue', () => {
    expect(prices.formatPrice(12.3, 'eur')).toBe('€12.30')
    expect(prices.formatPrice(1234.5, 'usd')).toBe('$1,234.50')
    expect(prices.priceNumber('0.25')).toBe(0.25)
    expect(prices.priceNumber('0.00')).toBeNull()
    expect(prices.priceNumber('')).toBeNull()
    expect(prices.priceNumber(null)).toBeNull()
    expect(prices.priceNumber(3.456)).toBe(3.46)
    expect(prices.defaultCurrency('fr-FR')).toBe('eur')
    expect(prices.defaultCurrency('de')).toBe('eur')
    expect(prices.defaultCurrency('en-US')).toBe('usd')
    expect(prices.defaultCurrency('ja-JP')).toBe('usd')
  })
})

describe('valeur de la collection', () => {
  it('toute la collection : valeur par carte logique (artworks regroupés), tri par valeur', async () => {
    price(dbs.ygo, DM, 'eur', 1)
    price(dbs.ygo, DM_ALT, 'eur', 5)
    price(dbs.ygo, POT, 'eur', 10)
    seed.owned(DM, 2)
    seed.owned(DM_ALT, 1)
    seed.owned(POT, 1)
    const byName = await listCollectionCards('ygo')
    expect(byName.map((c) => [c.name, c.value])).toEqual([
      ['Dark Magician', 7],
      ['Pot of Greed', 10],
    ])
    const byValue = await listCollectionCards('ygo', { sort: 'value' })
    expect(byValue.map((c) => c.name)).toEqual(['Pot of Greed', 'Dark Magician'])
  })

  it('autre devise : la valeur suit le réglage ; carte sans prix = null, triée en dernier', async () => {
    price(dbs.ygo, DM, 'usd', 2)
    seed.owned(DM, 3)
    seed.owned(POT, 1)
    expect((await listCollectionCards('ygo')).map((c) => c.value)).toEqual([null, null])
    await setPriceCurrency('usd')
    const cards = await listCollectionCards('ygo', { sort: 'value' })
    expect(cards.map((c) => [c.name, c.value])).toEqual([
      ['Dark Magician', 6],
      ['Pot of Greed', null],
    ])
    expect((await getGlobalSettings()).priceCurrency).toBe('usd')
  })

  it('rangements, non rangées, classeur : valeur des exemplaires de la vue', async () => {
    price(dbs.ygo, DM, 'eur', 2)
    price(dbs.ygo, POT, 'eur', 10)
    const dm = seed.owned(DM, 3)
    const pot = seed.owned(POT, 1)
    const box = seed.deckbox('Box')
    seed.inDeckbox(box, dm, 2)
    const binder = seed.binder('Binder')
    seed.inBinder(binder, pot, 0, 0, 0)
    expect((await listContainerCards(box, 'deckbox', 'ygo')).map((c) => c.value)).toEqual([4])
    expect((await listUnrangedCards('ygo')).map((c) => [c.name, c.value])).toEqual([
      ['Dark Magician', 2],
    ])
    expect((await listBinderSlots(binder, 'ygo')).map((s) => s.value)).toEqual([10])
  })

  it('beaucoup de cartes : peu de requêtes (900 cartes par lecture)', async () => {
    const ids = Array.from({ length: 2000 }, (_, i) => `c${i}`)
    const before = dbs.ygo.queries
    await prices.pricesOf(
      'ygo',
      ids.map((cardId) => ({ cardId }))
    )
    expect(dbs.ygo.queries - before).toBe(3)
  })
})

describe('sources de prix', () => {
  it('YGOPRODeck : Cardmarket / TCGplayer par carte, TCGplayer par impression et rareté', () => {
    const rows = ygoPriceRows([
      {
        id: 46986414,
        name: 'Dark Magician',
        type: 'Normal Monster',
        desc: '',
        race: 'Spellcaster',
        card_images: [],
        card_prices: [{ cardmarket_price: '0.12', tcgplayer_price: '0.25' }],
        card_sets: [
          { set_name: 'LOB', set_code: 'LOB-EN005', set_rarity: 'Ultra Rare', set_rarity_code: '(UR)', set_price: '25.5' },
          { set_name: 'LOB', set_code: 'LOB-EN005', set_rarity: 'Super Rare', set_rarity_code: '(SR)', set_price: '9' },
          { set_name: 'SDY', set_code: 'SDY-006', set_rarity: 'Common', set_rarity_code: '(C)', set_price: '0' },
        ],
      },
    ])
    const get = (printing: string, currency: string) =>
      rows.find((r) => (r.printing ?? '') === printing && r.currency === currency)?.normal
    expect(get('', 'eur')).toBe(0.12)
    expect(get('', 'usd')).toBe(0.25)
    expect(get('LOB-EN005@Ultra Rare', 'usd')).toBe(25.5)
    expect(get('LOB-EN005@Super Rare', 'usd')).toBe(9)
    expect(get('LOB-EN005', 'usd')).toBe(9) // le moins cher du code
    expect(get('SDY-006', 'usd')).toBeUndefined() // prix 0 = inconnu
  })

  it('Scryfall : dollars / euros, normal / foil (etched à défaut de foil)', () => {
    const rows = mtgPriceRows({
      id: 'x',
      name: 'X',
      set: 'blb',
      set_name: 'B',
      collector_number: '1',
      prices: { usd: '1.5', usd_foil: null, usd_etched: '7', eur: null, eur_foil: '3' },
    })
    expect(rows).toEqual([
      { cardId: 'x', currency: 'usd', normal: 1.5, foil: 7, source: 'tcgplayer' },
      { cardId: 'x', currency: 'eur', normal: null, foil: 3, source: 'cardmarket' },
    ])
    expect(mtgPriceRows({ id: 'y', name: 'Y', set: 's', set_name: 'S', collector_number: '2' })).toEqual([])
  })

  it('Scryfall : prix des cartes possédées par lots de 75', async () => {
    const bodies: any[] = []
    const ids = Array.from({ length: 80 }, (_, i) => `id${i}`)
    const rows = await fetchMtgPrices(ids, async (url, body) => {
      expect(url).toBe('https://api.scryfall.com/cards/collection')
      const parsed = JSON.parse(body)
      bodies.push(parsed)
      return JSON.stringify({
        data: parsed.identifiers.map((i: { id: string }) => ({
          id: i.id,
          name: i.id,
          set: 's',
          set_name: 'S',
          collector_number: '1',
          prices: { eur: '1' },
        })),
      })
    })
    expect(bodies.map((b) => b.identifiers.length)).toEqual([75, 5])
    expect(rows).toHaveLength(80)
  })

  it('RiftHunt : TCGplayer « market » en dollars, Cardmarket « trend » en euros', () => {
    const rows = riftboundPriceRows({
      prices: [
        { printing_id: 'p1', finishes: { foil: { market: 194.45 }, normal: { market: null } } },
        { printing_id: 'p2', finishes: { normal: { market: 0 } } },
      ],
      cardmarket: {
        prices: [{ printing_id: 'p1', finishes: { foil: { trend: 141.86 }, normal: { trend: 2 } } }],
      },
    })
    expect(rows).toEqual([
      { cardId: 'p1', currency: 'usd', normal: null, foil: 194.45, source: 'tcgplayer' },
      { cardId: 'p1', currency: 'eur', normal: 2, foil: 141.86, source: 'cardmarket' },
    ])
  })
})

describe('mise à jour des prix', () => {
  let calls: { owned?: string[]; cardIds?: string[] }[]
  beforeEach(() => {
    calls = []
    const base = gameModule('ygo')
    dbs.games.set('pricetest', dbs.ygo)
    registerGameModule({
      ...base,
      def: { ...base.def, id: 'pricetest', label: 'Price test' },
      prices: {
        currencies: ['eur', 'usd'],
        maxAgeDays: 7,
        perCard: true,
        refresh: async (opts) => {
          calls.push(opts)
          return 1
        },
      },
    })
  })
  afterEach(() => unregisterGameModule('pricetest'))

  it('à l’âge prévu seulement (sauf force), avec les cartes possédées ; date retenue', async () => {
    seed.owned(DM, 1, 'pricetest')
    seed.owned(POT, 2, 'pricetest')
    const v0 = prices.pricesVersion.value
    expect(await prices.refreshPrices('pricetest')).toBe(1)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.owned?.sort()).toEqual([DM, POT].sort())
    expect(await prices.pricesUpdatedAt('pricetest')).toBeTruthy()
    expect(prices.pricesVersion.value).toBe(v0 + 1)
    // récente : rien
    expect(await prices.refreshPrices('pricetest')).toBe(0)
    expect(calls).toHaveLength(1)
    // forcée : relue
    await prices.refreshPrices('pricetest', { force: true })
    expect(calls).toHaveLength(2)
    // jeu sans source de prix : null
    const base = gameModule('ygo')
    registerGameModule({ ...base, prices: undefined, def: { ...base.def, id: 'noprice' } })
    expect(await prices.refreshPrices('noprice')).toBeNull()
    unregisterGameModule('noprice')
  })

  it('cartes possédées : seulement celles dont le prix est trop vieux, les plus vieilles d’abord', async () => {
    seed.owned(DM, 1, 'pricetest')
    seed.owned(POT, 1, 'pricetest')
    seed.owned(DM_ALT, 1, 'pricetest')
    price(dbs.ygo, DM, 'eur', 1) // récent : pas relu
    price(dbs.ygo, POT, 'eur', 1, null, '', '2024-01-01T00:00:00Z')
    price(dbs.ygo, DM_ALT, 'eur', 1, null, '', '2025-01-01T00:00:00Z')
    await prices.refreshPrices('pricetest')
    expect(calls).toEqual([{ owned: [POT, DM_ALT] }])
  })

  it('fiche ouverte : prix manquant ou trop vieux relu, une seule fois par carte', async () => {
    price(dbs.ygo, POT, 'eur', 1) // récent
    price(dbs.ygo, DM_ALT, 'eur', 1, null, '', '2020-01-01T00:00:00Z') // trop vieux
    expect(await prices.refreshCardPrices('pricetest', [DM, POT, DM_ALT])).toBe(true)
    expect(calls).toEqual([{ cardIds: [DM, DM_ALT] }])
    expect(await prices.refreshCardPrices('pricetest', [DM])).toBe(false) // déjà demandé
  })

  it('écriture : remplace les mêmes clés, ou tout (replaceAll), sans prix vide', async () => {
    const db = dbs.ygo as never
    await prices.writePrices(db, [
      { cardId: DM, currency: 'eur', normal: 1, foil: null, source: 'cardmarket' },
      { cardId: POT, currency: 'eur', normal: null, foil: null, source: 'cardmarket' },
    ])
    await prices.writePrices(db, [{ cardId: DM, currency: 'eur', normal: 2, foil: null, source: 'cardmarket' }])
    const all = () => dbs.ygo.raw.prepare(`SELECT card_id, normal FROM card_prices`).all()
    expect(all()).toEqual([{ card_id: DM, normal: 2 }])
    await prices.writePrices(db, [{ cardId: POT, currency: 'usd', normal: 3, foil: null, source: 'tcgplayer' }], {
      replaceAll: true,
    })
    expect(all()).toEqual([{ card_id: POT, normal: 3 }])
  })
})

describe('jeux proposés (réglage)', () => {
  it('liste encodée, vide = tous', async () => {
    expect((await getGlobalSettings()).enabledGames).toEqual([])
    await setEnabledGames(['ygo', 'mtg', 'ygo'])
    expect((await getGlobalSettings()).enabledGames).toEqual(['ygo', 'mtg'])
    await setEnabledGames([])
    expect((await getGlobalSettings()).enabledGames).toEqual([])
  })
})

describe('clarifications de règles', () => {
  it('Riftbound FAQ : texte nettoyé (renvois aux règles), question, carte logique par nom', async () => {
    expect(cleanRulingText('Targets are chosen.[355.5][355.14.b] Then it resolves.')).toBe(
      'Targets are chosen. Then it resolves.'
    )
    const rows = rulingRows({
      cards: [
        {
          card: 'Fury Rune',
          url: 'https://www.riftboundfaq.com/cards/fury-rune',
          createdAt: '2026-04-30',
          rulings: [
            { question: 'Q1?', text: 'A1.[100.1]' },
            { question: 'Q2?', html: '<p>A &amp; B<sup class="cite"><a>12</a></sup></p>' },
            { question: 'Empty', text: '' },
          ],
        },
        { card: 'Nobody', rulings: [{ question: 'Q?', text: 'A.' }] },
      ],
    })
    expect(rows.map((r) => [r.name, r.position, r.question, r.text])).toEqual([
      ['Fury Rune', 0, 'Q1?', 'A1.'],
      ['Fury Rune', 1, 'Q2?', 'A & B'],
      ['Nobody', 0, 'Q?', 'A.'],
    ])
    // écrites sur la carte logique (nom connu seulement), lues depuis n'importe quelle impression
    dbs.riftbound.raw
      .prepare(`INSERT INTO rb_cards (oracle_id, name, type, default_print) VALUES ('o1', 'Fury Rune', 'Rune', 'p1')`)
      .run()
    dbs.riftbound.raw.prepare(`INSERT INTO card_meta (card_id, root, type) VALUES ('p1', 'o1', 'Rune'), ('p2', 'o1', 'Rune')`).run()
    expect(await rbSync.writeRulings(dbs.riftbound as never, rows)).toBe(2)
    const list = await rbSync.riftboundRulings('p2')
    expect(list.map((r) => r.question)).toEqual(['Q1?', 'Q2?'])
    expect(list[0]).toMatchObject({ source: 'Riftbound FAQ', url: 'https://www.riftboundfaq.com/cards/fury-rune' })
  })

  it('Scryfall : lues à la demande, gardées 30 jours, gardées aussi hors ligne', async () => {
    dbs.mtg.raw.prepare(`INSERT INTO card_meta (card_id, root, type) VALUES ('print1', 'oracle1', 'Instant')`).run()
    const json = JSON.stringify({
      data: [
        { source: 'wotc', published_at: '2024-01-01', comment: 'First.' },
        { source: 'scryfall', published_at: '2024-02-01', comment: ' Second. ' },
        { source: 'wotc', comment: '' },
      ],
    })
    expect(mapScryfallRulings(json).map((r) => [r.source, r.text])).toEqual([
      ['Wizards of the Coast', 'First.'],
      ['Scryfall', 'Second.'],
    ])
    let fetches = 0
    const fetcher = async (url: string) => {
      fetches++
      expect(url).toBe('https://api.scryfall.com/cards/print1/rulings')
      return json
    }
    const now = Date.parse('2026-11-30T00:00:00Z')
    expect((await mtgRulings('print1', fetcher, now)).map((r) => r.text)).toEqual(['First.', 'Second.'])
    expect((await mtgRulings('print1', fetcher, now + 86_400_000)).length).toBe(2)
    expect(fetches).toBe(1) // gardées
    const offline = async () => {
      fetches++
      throw new Error('offline')
    }
    expect((await mtgRulings('print1', offline, now + 40 * 86_400_000)).length).toBe(2)
    expect(fetches).toBe(2)
    expect(await mtgRulings('unknown', fetcher, now)).toEqual([])
  })
})
