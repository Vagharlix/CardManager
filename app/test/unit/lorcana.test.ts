import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'

// ============================================================
// Disney Lorcana de bout en bout sur un échantillon Lorcast réel
// (fixtures/lorcast-sample.json : extensions + 37 impressions choisies :
// rééditions, Enchanted, promos, lieux en paysage, carte bicolore, cartes
// bannies, limites écrites sur la carte) écrit par le vrai importeur :
// mise à jour incrémentale, recherche, fiche, règles de deck, collection,
// prix, scan.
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
    if (cmd === 'image_sources_count') return 0
    if (cmd === 'image_sources_set') return Object.keys(args.sources).length
    throw new Error(`unexpected invoke ${cmd}`)
  },
  convertFileSrc: (p: string) => p,
}))

const imp = await import('~/services/lorcanaData/import')
const sync = await import('~/services/lorcanaData/sync')
const { searchCards, countCards, searchOptions } = await import('~/services/search')
const { getCardDetail } = await import('~/services/card/detail')
const decks = await import('~/services/decks')
const collection = await import('~/services/collection')
const { identifyCard } = await import('~/services/scan')
const { lorCollectorNumbers } = await import('~/services/scan/lorcana')
const { lorcanaIssues } = await import('~/services/deck/lorcana')
const prices = await import('~/services/prices')
const { invalidateSettingsCache, setPriceCurrency } = await import('~/services/settings')

type Sets = import('~/services/lorcanaData/import').LorcastSet[]
type Card = import('~/services/lorcanaData/import').LorcastCard

const SAMPLE = JSON.parse(
  readFileSync(new URL('./fixtures/lorcast-sample.json', import.meta.url), 'utf8')
) as { sets: Sets; cards: Card[] }
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const card = (name: string, version?: string | null, set?: string, num?: string) =>
  SAMPLE.cards.find(
    (c) =>
      c.name === name &&
      (version === undefined || (c.version ?? null) === version) &&
      (set === undefined || c.set.code === set) &&
      (num === undefined || c.collector_number === num)
  )!
const names = (r: { name: string }[]) => r.map((x) => x.name)

let dbs: TestDatabases

beforeEach(async () => {
  dbs = createTestDatabases()
  h.dbs = dbs
  h.invoked = []
  invalidateSettingsCache()
  await sync.seedLorcana(SAMPLE.sets, clone(SAMPLE.cards))
})

afterEach(() => {
  for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana]) db.close()
})

describe('import', () => {
  it('carte logique = nom complet ; impression par défaut ; raretés ; limites écrites sur la carte', () => {
    const data = imp.mapLorcana(SAMPLE.sets, SAMPLE.cards)
    expect(data.prints).toHaveLength(SAMPLE.cards.length)
    const hades = data.cards.get('hades - king of olympus')!
    expect(hades).toMatchObject({ fullName: 'Hades - King of Olympus', inks: 'Amber', type: 'Character' })
    // l'Enchanted n'est jamais l'impression par défaut
    expect(hades.defaultPrint).toBe(card('Hades', 'King of Olympus', '1', '5').id)
    // les promos non plus (Mickey : set 1 d'abord)
    expect(data.cards.get('mickey mouse - true friend')!.defaultPrint).toBe(
      card('Mickey Mouse', 'True Friend', '1', '12').id
    )
    expect(data.prints.find((p) => p.id === card('Ariel', 'Spectacular Singer', '1').id)!.rarity).toBe('Super Rare')
    expect(data.cards.get('dalmatian puppy - tail wagger')!.deckLimit).toBe(99)
    expect(data.cards.get('microbots')!.deckLimit).toBe(-1)
    expect(data.cards.get('be our guest')!.type).toBe('Action · Song')
    expect(data.cards.get('pocahontas & meeko - adventurous friends')!.inks).toBe('Amber,Amethyst')
    // indice d'image : le fichier AVIF sans l'adresse du serveur
    expect(data.prints[0]!.imageHint).toMatch(/^crd_[0-9a-f]+\.avif\?\d+$/)
    expect(imp.rarityLabel('Super_rare')).toBe('Super Rare')
    expect(imp.deckLimitOf('You may have up to 99 copies of Dalmatian Puppy – Tail Wagger in your deck.')).toBe(99)
  })

  it('légalités par carte logique : légale si une impression l’est, bannie si une l’est', () => {
    const { legality } = imp.mapLorcana(SAMPLE.sets, SAMPLE.cards)
    const status = (root: string, format: string) =>
      legality.find((l) => l.root === root && l.format === format)?.status ?? 'legal'
    expect(status('ariel - spectacular singer', 'core')).toBe('legal') // réédition promo légale
    expect(status('ariel - on human legs', 'core')).toBe('not_legal') // extension sortie du Core
    expect(status('hiram flaversham - toymaker', 'core')).toBe('banned')
    expect(status('hiram flaversham - toymaker', 'infinity')).toBe('legal')
    expect(status('fru fru - vip guest', 'infinity')).toBe('legal') // pas encore évaluée : légale
  })

  it('prix TCGplayer (dollars), normal / foil', () => {
    const { prices: rows } = imp.mapLorcana(SAMPLE.sets, SAMPLE.cards)
    const ariel = card('Ariel', 'On Human Legs')
    expect(rows.find((r) => r.cardId === ariel.id)).toMatchObject({
      currency: 'usd',
      source: 'tcgplayer',
      normal: Number(ariel.prices!.usd),
      foil: Number(ariel.prices!.usd_foil),
    })
  })

  it('symboles lisibles', () => {
    expect(imp.readableText('Pay 2 {I}: {E} chosen character. Gain 1 {L}.')).toBe(
      'Pay 2 [Ink]: [Exert] chosen character. Gain 1 [Lore].'
    )
  })
})

describe('mise à jour incrémentale', () => {
  const source = (cards: Card[], sets = SAMPLE.sets) => ({
    calls: 0,
    async sets() {
      return sets
    },
    async cards() {
      this.calls++
      return clone(cards)
    },
  })

  it('rien de neuf : aucune écriture ; une carte modifiée / retirée : elle seule', async () => {
    const db = dbs.lorcana as never
    const all = clone(SAMPLE.cards)
    expect(await sync.writeLorcana(db, imp.mapLorcana(SAMPLE.sets, all))).toMatchObject({
      changed: 0,
      removed: 0,
    })
    const edited = clone(SAMPLE.cards)
    edited.find((c) => c.name === 'Dinglehopper')!.text = 'Errata.'
    const gone = edited.filter((c) => c.name !== 'Fortisphere')
    const stats = await sync.writeLorcana(db, imp.mapLorcana(SAMPLE.sets, gone))
    expect(stats).toMatchObject({ changed: 1, removed: 1 })
    const d = (await getCardDetail('lorcana', card('Dinglehopper').id))!
    expect(d.legalText).toBe('Errata.')
    expect(await countCards('lorcana', { query: 'fortisphere' })).toBe(0)
  })

  it('vérification : catalogue relu seulement s’il est dû (extension nouvelle, 7 jours, force)', async () => {
    const db = dbs.lorcana as never
    const now = new Date()
    const src = source(SAMPLE.cards)
    expect((await sync.updateLorcana(db, src, { now })).catalog).toBe(false)
    expect(src.calls).toBe(0)
    expect((await sync.updateLorcana(db, src, { now, force: true })).catalog).toBe(true)
    const newSet = source(SAMPLE.cards, [...SAMPLE.sets, { code: '15', name: 'Next', released_at: '2027-02-01' }])
    expect((await sync.updateLorcana(db, newSet, { now })).catalog).toBe(true)
    const later = new Date(now.getTime() + 8 * 86_400_000)
    expect((await sync.updateLorcana(db, newSet, { now: later })).catalog).toBe(true)
  })

  it('images : indices envoyés à Rust (JPEG TCGplayer si l’AVIF n’est pas décodé)', async () => {
    const sent = h.invoked.find((i) => i.cmd === 'image_sources_set')!
    expect(sent.args.game).toBe('lorcana')
    const ariel = card('Ariel', 'On Human Legs')
    // sous Node, pas de décodeur AVIF : repli TCGplayer
    expect(sent.args.sources[ariel.id]).toBe(`t/${ariel.tcgplayer_id}`)
    const noTcg = SAMPLE.cards.find((c) => !c.tcgplayer_id)
    if (noTcg) expect(sent.args.sources[noTcg.id]).toMatch(/^l\/crd_/)
    const avif = await sync.imageSources(dbs.lorcana as never, true)
    expect(avif[ariel.id]).toMatch(/^l\/crd_.+\.avif\?\d+$/)
  })

  it('prix seuls (« Update prices now ») : relus depuis le catalogue', async () => {
    const edited = clone(SAMPLE.cards)
    edited.forEach((c) => (c.prices = { usd: '1.00', usd_foil: null }))
    const n = await sync.refreshLorcanaPrices(source(edited))
    expect(n).toBe(edited.length)
    await setPriceCurrency('eur') // Lorcana n'a que des dollars
    const v = await prices.valueOf('lorcana', [{ cardId: edited[0]!.id, quantity: 3 }], 'eur')
    expect(v).toMatchObject({ total: 3, currency: 'usd' })
  })
})

describe('recherche', () => {
  it('une ligne par carte logique, nom complet ; nom exact d’abord', async () => {
    expect(names(await searchCards('lorcana', { query: 'mickey true friend' }))).toEqual([
      'Mickey Mouse - True Friend',
    ])
    expect((await searchCards('lorcana', { query: 'Ariel' })).map((r) => r.name)).toEqual([
      'Ariel - On Human Legs',
      'Ariel - Spectacular Singer',
    ])
    expect((await searchCards('lorcana', { query: 'hades' }))[0]!.id).toBe(card('Hades', 'King of Olympus', '1', '5').id)
  })

  it('encres : cartes jouables avec ces encres (une bicolore exige les deux)', async () => {
    const amber = names(await searchCards('lorcana', { filters: { inks: ['Amber'] }, limit: 100 }))
    expect(amber).toContain('Hades - King of Olympus')
    expect(amber).not.toContain('Pocahontas & Meeko - Adventurous Friends')
    expect(amber).not.toContain('Fortisphere')
    const pair = names(await searchCards('lorcana', { filters: { inks: ['Amber', 'Amethyst'] }, limit: 100 }))
    expect(pair).toContain('Pocahontas & Meeko - Adventurous Friends')
    expect(pair).toContain('Nala - Romping in the Snow')
    expect(pair).not.toContain('Rapunzel - Ethereal Protector')
  })

  it('types, encrable, classification, coût ; filtres communs ; tri ; options', async () => {
    expect(names(await searchCards('lorcana', { filters: { types: ['Song'] } }))).toEqual(['Be Our Guest'])
    expect(names(await searchCards('lorcana', { filters: { types: ['Location'] } })).sort()).toEqual([
      "Duckburg - Funso's Funzone",
      'The Great Illuminary - Abandoned Laboratory',
    ])
    const notInkable = await countCards('lorcana', { filters: { inkable: false } })
    const inkable = await countCards('lorcana', { filters: { inkable: true } })
    expect(notInkable + inkable).toBe(await countCards('lorcana', {}))
    expect(names(await searchCards('lorcana', { filters: { classification: 'Princess' }, limit: 100 }))).toContain(
      'Cinderella - Gentle and Kind'
    )
    expect(await countCards('lorcana', { filters: { cost: { op: '>=', value: 9 } } })).toBeGreaterThanOrEqual(0)
    // Core : sans les cartes bannies ni celles des extensions sorties du format
    const core = names(await searchCards('lorcana', { common: { format: 'core' }, limit: 100 }))
    expect(core).toContain('Mickey Mouse - True Friend')
    expect(core).not.toContain('Hiram Flaversham - Toymaker')
    expect(core).not.toContain('Ariel - On Human Legs')
    // rareté Enchanted : l'impression Enchanted est montrée
    const enchanted = await searchCards('lorcana', { common: { rarity: 'Enchanted' } })
    expect(enchanted.map((r) => r.id)).toEqual([card('Hades', 'King of Olympus', '1', '205').id])
    expect(names(await searchCards('lorcana', { common: { set: '14' } })).sort()).toEqual([
      'Abuelita - Loving Grandmother',
      'Fru Fru - VIP Guest',
    ])
    const newest = names(await searchCards('lorcana', { sort: 'newest', limit: 100 }))
    expect(newest.indexOf('Fru Fru - VIP Guest')).toBeLessThan(newest.indexOf('Ariel - On Human Legs'))
    const o = await searchOptions('lorcana')
    expect(o.sets[0]!.code).toBe('14')
    expect(o.rarities[0]).toBe('Common')
    expect(o.rarities).toContain('Enchanted')
    expect(o.formats.map((f) => f.id)).toEqual(['core', 'infinity'])
  })
})

describe('fiche', () => {
  it('nom complet, impressions (Enchanted nommée), symboles lisibles, légalités, lieu en paysage', async () => {
    const d = (await getCardDetail('lorcana', card('Hades', 'King of Olympus', '1', '5').id))!
    expect(d.name).toBe('Hades - King of Olympus')
    expect(d.printings.map((p) => p.setCode)).toEqual(['1 #5', '1 #205'])
    expect(d.printings[1]!.setName).toContain('Enchanted')
    expect(d.printings.every((p) => p.cardId)).toBe(true)
    expect(d.facts.find((f) => f.label === 'Ink')!.value).toBe('Amber')
    expect(d.badges).toEqual([{ label: 'Not legal in Core', color: 'neutral' }])
    const hiram = (await getCardDetail('lorcana', card('Hiram Flaversham').id))!
    expect(hiram.badges).toEqual([{ label: 'Banned in Core', color: 'error' }])
    const place = (await getCardDetail('lorcana', card('Duckburg').id))!
    expect(place.landscape).toBe(true)
    expect(d.landscape).toBe(false)
  })
})

describe('decks', () => {
  const add = async (deck: string, c: Card, n = 1) => {
    let last = { ok: true } as Awaited<ReturnType<typeof decks.addCardToDeck>>
    for (let i = 0; i < n; i++) last = await decks.addCardToDeck(deck, 'lorcana', c.id, null)
    return last
  }

  it('4 copies par nom complet (toutes impressions) ; exceptions écrites ; bannies', async () => {
    const deck = await decks.createDeck('lorcana', 'Amber', 'core')
    await add(deck, card('Mickey Mouse', 'True Friend', '9'), 3)
    expect(await add(deck, card('Mickey Mouse', 'True Friend', 'P2', '15'))).toMatchObject({ ok: true })
    expect(await add(deck, card('Mickey Mouse', 'True Friend', 'P3'))).toMatchObject({ ok: false, limit: 4 })
    // extension sortie du Core : refusée en Core, acceptée en Infinity
    expect(await add(deck, card('Dalmatian Puppy', 'Tail Wagger', '3', '4a'))).toMatchObject({
      ok: false,
      formatStatus: 'not_legal',
    })
    expect(await add(deck, card('Hiram Flaversham'))).toMatchObject({ ok: false, formatStatus: 'banned' })
    const inf = await decks.createDeck('lorcana', 'Puppies', 'infinity')
    expect((await add(inf, card('Dalmatian Puppy', 'Tail Wagger', '3', '4a'), 40)).ok).toBe(true)
    expect((await add(inf, card('Dalmatian Puppy', 'Tail Wagger', '3', '4b'), 59)).ok).toBe(true)
    expect(await add(inf, card('Dalmatian Puppy', 'Tail Wagger', '3', '4b'))).toMatchObject({ ok: false, limit: 99 })
    expect((await add(inf, card('Microbots'), 120)).ok).toBe(true)
    expect((await add(inf, card('Hiram Flaversham'))).ok).toBe(true)
    const casual = await decks.createDeck('lorcana', 'Any', 'casual')
    expect((await add(casual, card('Hiram Flaversham'))).ok).toBe(true)
  })

  it('deux encres au plus ; 60 cartes au moins', async () => {
    const deck = await decks.createDeck('lorcana', 'Three inks', 'core')
    await add(deck, card('Mickey Mouse', 'True Friend', '9'), 4)
    await add(deck, card('Rapunzel'), 4)
    expect((await decks.getDeckState(deck)).issues.map((i) => i.code)).toEqual(['main'])
    await add(deck, card('Wreck-it Ralph'), 1)
    const state = await decks.getDeckState(deck)
    const inks = state.issues.find((i) => i.code === 'inks')!
    expect(inks.message).toContain('Amber, Ruby, Steel')
    expect(inks.cardIds).toEqual([card('Wreck-it Ralph').id])
    expect(state.issues.find((i) => i.code === 'main')!.message).toBe('Deck: 9 cards, at least 60 needed')
    // une bicolore compte pour ses deux encres
    expect(
      lorcanaIssues(
        { main: [{ cardId: 'p', root: 'p', name: 'P', quantity: 1 }, { cardId: 's', root: 's', name: 'S', quantity: 1 }] },
        new Map([
          ['p', 'Amber,Amethyst'],
          ['s', 'Steel'],
        ])
      ).map((i) => i.code)
    ).toEqual(['inks'])
  })
})

describe('collection', () => {
  it('impressions regroupées par carte logique ; valeur en dollars', async () => {
    await collection.addCard({ game: 'lorcana', cardId: card('Hades', 'King of Olympus', '1', '5').id, quantity: 2 })
    await collection.addCard({ game: 'lorcana', cardId: card('Hades', 'King of Olympus', '1', '205').id, quantity: 1, foil: true })
    const list = await collection.listCollectionCards('lorcana')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Hades - King of Olympus', totalQty: 3 })
    await setPriceCurrency('usd')
    const again = await collection.listCollectionCards('lorcana')
    const base = card('Hades', 'King of Olympus', '1', '5').prices!
    const ench = card('Hades', 'King of Olympus', '1', '205').prices!
    const expected = Number(base.usd) * 2 + Number(ench.usd_foil ?? ench.usd)
    expect(again[0]!.value).toBeCloseTo(expected, 2)
  })
})

describe('scan', () => {
  it('bas de carte « 205/204 • EN • 1 », lectures abîmées', () => {
    expect(lorCollectorNumbers([{ text: '205/204 • EN • 1' }])).toEqual([
      { number: '205', total: '204', language: 'en', set: '1' },
    ])
    expect(lorCollectorNumbers([{ text: 'Illus. Somebody 2O5/2O4·FR·1' }])).toEqual([
      { number: '205', total: '204', language: 'fr', set: '1' },
    ])
    expect(lorCollectorNumbers([{ text: '4a/204 . DE . 3' }])).toEqual([
      { number: '4a', total: '204', language: 'de', set: '3' },
    ])
    expect(lorCollectorNumbers([{ text: '12/204' }])).toEqual([
      { number: '12', total: '204', language: null, set: null },
    ])
    expect(lorCollectorNumbers([{ text: 'Gain 2 lore' }])).toEqual([])
  })

  it('numéro + extension → l’impression exacte et sa langue ; sinon le nom sur deux lignes', async () => {
    const ench = await identifyCard('lorcana', [
      { text: 'HADES', y: 1 },
      { text: 'King of Olympus', y: 2 },
      { text: '205/204 • FR • 1', y: 90 },
    ])
    expect(ench).toMatchObject({
      cardId: card('Hades', 'King of Olympus', '1', '205').id,
      printingLabel: '1 #205',
      language: 'fr',
      via: 'setcode',
    })
    const byName = await identifyCard('lorcana', [
      { text: 'CINDERELLA', y: 1 },
      { text: 'Gentle and Kind', y: 2 },
    ])
    expect(byName).toMatchObject({ name: 'Cinderella - Gentle and Kind', via: 'name' })
    expect(await identifyCard('lorcana', [{ text: 'Nothing here', y: 1 }])).toBeNull()
  })

  it('cartes japonaises et chinoises : « 205/204•JA•1 », « JA-1 » (nom illisible en latin)', async () => {
    const hades = card('Hades', 'King of Olympus', '1', '205').id
    expect(
      await identifyCard('lorcana', [
        { text: 'ハデス', y: 1 },
        { text: '205/204•JA•1', y: 90 },
      ])
    ).toMatchObject({ cardId: hades, language: 'ja' })
    expect(await identifyCard('lorcana', [{ text: '205/204 JA-1', y: 90 }])).toMatchObject({
      cardId: hades,
      language: 'ja',
    })
    expect(await identifyCard('lorcana', [{ text: '205/204 • ZH • 1', y: 90 }])).toMatchObject({
      cardId: hades,
      language: 'zh',
    })
    expect(await identifyCard('lorcana', [{ text: '205/204 • IT • 1', y: 90 }])).toMatchObject({
      cardId: hades,
      language: 'it',
    })
  })
})
