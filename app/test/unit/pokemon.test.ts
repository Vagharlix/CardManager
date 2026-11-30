import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'

// ============================================================
// Pokémon TCG de bout en bout sur un échantillon TCGdex réel
// (fixtures/tcgdex-sample.json : extensions + 24 cartes choisies :
// rééditions identiques, Radieux, ACE SPEC, Énergies de base, cartes du jeu
// numérique TCG Pocket à écarter, cartes sans image) écrit par le vrai
// importeur : mise à jour, recherche, fiche, règles de deck, prix, scan.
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

const imp = await import('~/services/pokemonData/import')
const sync = await import('~/services/pokemonData/sync')
const { searchCards, countCards, searchOptions } = await import('~/services/search')
const { getCardDetail } = await import('~/services/card/detail')
const decks = await import('~/services/decks')
const collection = await import('~/services/collection')
const { identifyCard } = await import('~/services/scan')
const { pkCollectorNumbers, pkNameGuesses } = await import('~/services/scan/pokemon')
const { invalidateSettingsCache } = await import('~/services/settings')

type Sets = import('~/services/pokemonData/import').TcgdexSet[]
type Card = import('~/services/pokemonData/import').TcgdexCard

const SAMPLE = JSON.parse(
  readFileSync(new URL('./fixtures/tcgdex-sample.json', import.meta.url), 'utf8')
) as { sets: Sets; cards: Card[] }
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const names = (r: { name: string }[]) => r.map((x) => x.name)
const ids = (r: { id: string }[]) => r.map((x) => x.id)

let dbs: TestDatabases

beforeEach(async () => {
  dbs = createTestDatabases()
  h.dbs = dbs
  h.invoked = []
  invalidateSettingsCache()
  await sync.seedPokemon(SAMPLE.sets, clone(SAMPLE.cards))
})

afterEach(() => {
  for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana, dbs.pokemon]) db.close()
})

describe('import', () => {
  it('TCG Pocket écarté ; rééditions identiques = une carte logique ; textes lisibles', () => {
    const data = imp.mapPokemon(SAMPLE.sets, SAMPLE.cards)
    expect(data.prints.map((p) => p.id)).not.toContain('A1-001')
    expect(data.prints.map((p) => p.id)).not.toContain('P-A-007')
    expect(data.sets.some((s) => s.serie?.id === 'tcgp')).toBe(false)
    const research = data.prints.filter((p) => p.id.startsWith('swsh10.5-07') || p.id === 'swsh10.5-084')
    expect(new Set(research.map((p) => p.root)).size).toBe(1)
    // deux Pikachu aux attaques différentes : deux cartes logiques
    const pikachu = data.prints.filter((p) => ['sv03.5-025', 'base1-58'].includes(p.id))
    expect(new Set(pikachu.map((p) => p.root)).size).toBe(2)
    const pika = data.cards.get(data.prints.find((p) => p.id === 'sv03.5-025')!.root)!
    expect(pika).toMatchObject({ name: 'Pikachu', category: 'Pokemon', stage: 'Basic', types: 'Lightning' })
    expect(pika.text).toMatch(/^\[.+\] /) // coût d'attaque lisible
    const fire = data.cards.get(data.prints.find((p) => p.id === 'sve-002')!.root)!
    expect(fire.deckLimit).toBe(-1) // Énergie de base
    expect(data.prints.find((p) => p.id === 'sve-002')!.root).toBe(data.prints.find((p) => p.id === 'mee-002')!.root)
    expect(data.cards.get(data.prints.find((p) => p.id === 'sv06.5-058')!.root)!.aceSpec).toBe(true)
    expect(data.cards.get(data.prints.find((p) => p.id === 'swsh10-046')!.root)!.radiant).toBe(true)
    expect(data.prints.find((p) => p.id === 'sv03.5-025')).toMatchObject({
      setOfficial: 165,
      localId: '025',
      imageHint: 'en/sv/sv03.5/025',
    })
    expect(imp.imageHint('https://example.com/x')).toBeNull()
  })

  it('légalité par carte logique (une impression légale suffit)', () => {
    const { legality, prints } = imp.mapPokemon(SAMPLE.sets, SAMPLE.cards)
    const rootOf = (id: string) => prints.find((p) => p.id === id)!.root
    const status = (id: string, format: string) =>
      legality.find((l) => l.root === rootOf(id) && l.format === format)?.status ?? 'legal'
    expect(status('sv08.5-028', 'standard')).toBe('legal')
    expect(status('sv03.5-025', 'standard')).toBe('not_legal')
    expect(status('sv03.5-025', 'expanded')).toBe('legal')
    expect(status('base1-58', 'expanded')).toBe('not_legal')
  })

  it('prix : Cardmarket (tendance, holo) et TCGplayer (normal, reverse)', () => {
    const pricing = {
      cardmarket: { avg: 0.17, trend: 0.25, 'trend-holo': 0.59 },
      tcgplayer: {
        unit: 'USD',
        normal: { marketPrice: 0.27 },
        'reverse-holofoil': { marketPrice: 0.56 },
      },
    }
    expect(imp.pokemonPriceRows('sv03.5-025', pricing)).toEqual([
      { cardId: 'sv03.5-025', currency: 'eur', normal: 0.25, foil: 0.59, source: 'cardmarket' },
      { cardId: 'sv03.5-025', currency: 'usd', normal: 0.27, foil: 0.56, source: 'tcgplayer' },
    ])
    // rare holo : son prix « holofoil » est le prix normal
    expect(
      imp.pokemonPriceRows('x', { tcgplayer: { holofoil: { marketPrice: 12 } } })
    ).toEqual([{ cardId: 'x', currency: 'usd', normal: 12, foil: null, source: 'tcgplayer' }])
    expect(imp.pokemonPriceRows('y', null)).toEqual([])
  })
})

describe('mise à jour', () => {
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

  it('incrémentale : rien de neuf, puis une carte modifiée / retirée seulement', async () => {
    const db = dbs.pokemon as never
    expect(await sync.writePokemon(db, imp.mapPokemon(SAMPLE.sets, clone(SAMPLE.cards)))).toMatchObject({
      changed: 0,
      removed: 0,
    })
    const edited = clone(SAMPLE.cards).filter((c) => c.id !== 'sv06-002')
    edited.find((c) => c.id === 'sv04.5-091')!.effect = 'Errata.'
    expect(await sync.writePokemon(db, imp.mapPokemon(SAMPLE.sets, edited))).toMatchObject({ changed: 1, removed: 1 })
    expect((await getCardDetail('pokemon', 'sv04.5-091'))!.legalText).toBe('Errata.')
  })

  it('vérification : catalogue relu seulement s’il est dû', async () => {
    const db = dbs.pokemon as never
    const now = new Date()
    const src = source(SAMPLE.cards)
    expect((await sync.updatePokemon(db, src, { now })).catalog).toBe(false)
    expect(src.calls).toBe(0)
    const more = clone(SAMPLE.sets)
    more.find((s) => s.id === 'sv06.5')!.cardCount!.total = 999
    expect((await sync.updatePokemon(db, source(SAMPLE.cards, more), { now })).catalog).toBe(true)
    const later = new Date(now.getTime() + 31 * 86_400_000)
    expect((await sync.updatePokemon(db, source(SAMPLE.cards, more), { now: later })).catalog).toBe(true)
  })

  it('images : indices TCGdex envoyés à Rust (cartes sans image : aucun)', () => {
    const sent = h.invoked.find((i) => i.cmd === 'image_sources_set')!
    expect(sent.args.game).toBe('pokemon')
    expect(sent.args.sources['sv03.5-025']).toBe('en/sv/sv03.5/025')
    expect(sent.args.sources['mep-028']).toBeUndefined()
  })

  it('prix carte par carte (REST), carte inconnue ignorée', async () => {
    const urls: string[] = []
    const rows = await sync.fetchPokemonPrices(
      ['sv03.5-025', 'nope-1'],
      async (url) => {
        urls.push(url)
        if (url.endsWith('nope-1')) throw new Error('fetch failed: 404 Not Found')
        return JSON.stringify({ pricing: { cardmarket: { trend: 1.5 } } })
      },
      0
    )
    expect(urls).toEqual([
      'https://api.tcgdex.net/v2/en/cards/sv03.5-025',
      'https://api.tcgdex.net/v2/en/cards/nope-1',
    ])
    expect(rows).toEqual([{ cardId: 'sv03.5-025', currency: 'eur', normal: 1.5, foil: null, source: 'cardmarket' }])
  })
})

describe('recherche', () => {
  it('une ligne par carte logique ; nom exact d’abord ; catégorie, types, stade, Dresseur', async () => {
    expect(names(await searchCards('pokemon', { query: 'pikachu' }))).toEqual(['Pikachu', 'Pikachu', 'Pikachu ex'])
    expect(await countCards('pokemon', { query: "professor's research" })).toBe(1)
    expect(names(await searchCards('pokemon', { filters: { category: 'Energy' } })).sort()).toEqual([
      'Fire Energy',
      'Spiky Energy',
    ])
    expect(names(await searchCards('pokemon', { filters: { types: ['Fire'] } }))).toContain('Radiant Charizard')
    expect(names(await searchCards('pokemon', { filters: { stage: 'Stage1' } })).sort()).toEqual([
      'Galvantula',
      'Tangrowth',
    ])
    expect(names(await searchCards('pokemon', { filters: { category: 'Trainer', trainerType: 'Stadium' } })).sort()).toEqual([
      'Celebratory Fanfare',
      'Neutralization Zone',
    ])
    expect(await countCards('pokemon', { filters: { hp: { op: '>=', value: 100 } } })).toBeGreaterThan(0)
  })

  it('filtres communs : Standard, extension, rareté ; options', async () => {
    const standard = names(await searchCards('pokemon', { common: { format: 'standard' }, limit: 100 }))
    expect(standard).toContain('Pikachu ex')
    expect(standard).not.toContain('Radiant Charizard')
    expect(ids(await searchCards('pokemon', { common: { set: 'sv03.5' } }))).toEqual(['sv03.5-025'])
    // rareté Secret Rare : l'impression qui l'a est montrée
    expect(ids(await searchCards('pokemon', { common: { rarity: 'Secret Rare' } }))).toEqual(['swsh10.5-084'])
    const o = await searchOptions('pokemon')
    expect(o.sets.map((s) => s.code)).not.toContain('A1')
    expect(o.rarities[0]).toBe('Common')
    expect(o.formats.map((f) => f.id)).toEqual(['standard', 'expanded'])
  })
})

describe('fiche', () => {
  it('caractéristiques, impressions identiques, légalités, ACE SPEC', async () => {
    const d = (await getCardDetail('pokemon', 'swsh10.5-078'))!
    expect(d.name).toBe("Professor's Research")
    expect(d.printings.map((p) => p.setCode)).toEqual(['swsh10.5 078/078', 'swsh10.5 084/078'])
    expect(d.badges).toContainEqual({ label: 'Not legal in Standard', color: 'neutral' })
    const pika = (await getCardDetail('pokemon', 'sv03.5-025'))!
    expect(pika.facts.find((f) => f.label === 'HP')).toBeTruthy()
    expect(pika.facts.find((f) => f.label === 'Set')!.value).toBe('151 (sv03.5 025/165)')
    const ace = (await getCardDetail('pokemon', 'sv06.5-058'))!
    expect(ace.badges.map((b) => b.label)).toContain('ACE SPEC (1 per deck)')
  })
})

describe('decks', () => {
  const add = async (deck: string, id: string, n = 1) => {
    let last = { ok: true } as Awaited<ReturnType<typeof decks.addCardToDeck>>
    for (let i = 0; i < n; i++) last = await decks.addCardToDeck(deck, 'pokemon', id, null)
    return last
  }
  const codes = async (deck: string) => (await decks.getDeckState(deck)).issues.map((i) => i.code).sort()

  it('4 par nom (cartes différentes comprises), Énergies de base illimitées, exactement 60', async () => {
    const deck = await decks.createDeck('pokemon', 'Pika', 'expanded')
    await add(deck, 'sv03.5-025', 3)
    expect(await add(deck, 'sv03.5-025', 2)).toMatchObject({ ok: false, limit: 4 })
    expect((await add(deck, 'sve-002', 30)).ok).toBe(true)
    expect(await codes(deck)).toEqual(['main'])
    const state = await decks.getDeckState(deck)
    expect(state.issues[0]!.message).toBe('Deck: 34 cards, exactly 60 needed')
    // casual : un autre Pikachu (autre carte, même nom) → 5 « Pikachu »
    const casual = await decks.createDeck('pokemon', 'Any', 'casual')
    await add(casual, 'sv03.5-025', 4)
    await add(casual, 'base1-58', 1)
    const issue = (await decks.getDeckState(casual)).issues.find((i) => i.code === 'name')!
    expect(issue.message).toBe('5 cards named Pikachu: 4 at most')
    expect(issue.cardIds?.sort()).toEqual(['base1-58', 'sv03.5-025'])
  })

  it('1 ACE SPEC, 1 Radieux, au moins un Pokémon de base ; légalité du format', async () => {
    const deck = await decks.createDeck('pokemon', 'Trainers', 'expanded')
    await add(deck, 'sv06.5-058')
    await add(deck, 'sv06.5-062')
    expect(await codes(deck)).toEqual(['ace-spec', 'basic', 'main'])
    await add(deck, 'swsh10.5-011')
    await add(deck, 'swsh10-046')
    expect(await codes(deck)).toEqual(['ace-spec', 'main', 'radiant'])
    const standard = await decks.createDeck('pokemon', 'Std', 'standard')
    expect(await add(standard, 'swsh10.5-011')).toMatchObject({ ok: false, formatStatus: 'not_legal' })
  })
})

describe('collection', () => {
  it('impressions identiques regroupées', async () => {
    await collection.addCard({ game: 'pokemon', cardId: 'swsh10.5-078', quantity: 2 })
    await collection.addCard({ game: 'pokemon', cardId: 'swsh10.5-084', quantity: 1 })
    const list = await collection.listCollectionCards('pokemon')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: "Professor's Research", totalQty: 3 })
  })
})

describe('scan', () => {
  it('numéro / taille d’extension, lectures abîmées ; nom sans les PV', () => {
    expect(pkCollectorNumbers([{ text: 'MEW EN 025/165 G' }])).toEqual([{ number: '25', total: '165' }])
    expect(pkCollectorNumbers([{ text: 'O25/l65' }])).toEqual([{ number: '25', total: '165' }])
    expect(pkCollectorNumbers([{ text: 'Weakness ×2' }])).toEqual([])
    expect(pkCollectorNumbers([{ text: '02S/165' }])).toEqual([{ number: '25', total: '165' }])
    expect(pkCollectorNumbers([{ text: 'TG05/TG30' }])).toEqual([{ number: 'TG05', total: '30' }])
    expect(pkNameGuesses([{ text: 'Pikachu ex HP 200', y: 1 }])).toEqual(['Pikachu ex'])
  })

  it('numéro + taille + nom → l’impression exacte ; sinon le nom', async () => {
    const r = await identifyCard('pokemon', [
      { text: 'BASIC Pikachu HP 60', y: 1 },
      { text: '025/165', y: 95 },
    ])
    expect(r).toMatchObject({ cardId: 'sv03.5-025', printingLabel: 'sv03.5 025/165', via: 'setcode' })
    const byName = await identifyCard('pokemon', [{ text: 'Galvantula HP 110', y: 1 }])
    expect(byName).toMatchObject({ cardId: 'sv06.5-002', via: 'name' })
    expect(await identifyCard('pokemon', [{ text: 'zzz', y: 1 }])).toBeNull()
  })
})
