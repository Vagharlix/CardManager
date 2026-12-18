import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'

// ============================================================
// Pokémon dans toutes les langues, sur des échantillons TCGdex réels :
//  - fixtures/tcgdex-sample.json : catalogue international (anglais) ;
//  - fixtures/tcgdex-asia-sample.json : cartes asiatiques de chaque langue
//    (japonais : l'Emonga M4-030 du rapport de bug, Pikachu du « 151 » au
//    même numéro 025/165 que l'anglaise ; chinois traditionnel, thaï,
//    indonésien, chinois simplifié, coréen, dont des extensions propres à
//    une langue et des cartes sans rareté) + noms français et allemands
//    des cartes internationales.
// Import, mise à jour par catalogue, scan (numéro, code d'extension, noms
// dans chaque écriture, langue de l'exemplaire), recherche, fiche, prix.
// ============================================================

const h = vi.hoisted(() => ({
  dbs: null as unknown as TestDatabases,
}))
vi.mock('~/composables/useDatabase', () => ({
  useDatabase: async () => h.dbs,
  resetDatabaseInstance: () => {},
}))
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (cmd: string, args: any) => {
    if (cmd === 'image_sources_count') return 0
    if (cmd === 'image_sources_set') return Object.keys(args.sources).length
    throw new Error(`unexpected invoke ${cmd}`)
  },
  convertFileSrc: (p: string) => p,
}))

const imp = await import('~/services/pokemonData/import')
const sync = await import('~/services/pokemonData/sync')
const { searchCards } = await import('~/services/search')
const { getCardDetail } = await import('~/services/card/detail')
const { identifyCard, scanEditionHint } = await import('~/services/scan')
const { resetPokemonScanCache } = await import('~/services/scan/pokemon')
const { invalidateSettingsCache, setGameEditions } = await import('~/services/settings')
const collection = await import('~/services/collection')

type Sets = import('~/services/pokemonData/import').TcgdexSet[]
type Card = import('~/services/pokemonData/import').TcgdexCard
type Catalog = import('~/services/pokemonData/import').AsianCatalog & { cards: Card[] }

const SAMPLE = JSON.parse(
  readFileSync(new URL('./fixtures/tcgdex-sample.json', import.meta.url), 'utf8')
) as { sets: Sets; cards: Card[] }
const ASIA = JSON.parse(
  readFileSync(new URL('./fixtures/tcgdex-asia-sample.json', import.meta.url), 'utf8')
) as { catalogs: Catalog[]; names: Record<string, Record<string, string>> }
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const intlNames = () =>
  new Map(Object.entries(ASIA.names).map(([lang, byId]) => [lang, new Map(Object.entries(byId))]))

// source TCGdex simulée : international + noms + asiatique
function source(opts: { asian?: Catalog[] } = {}): import('~/services/pokemonData/sync').PokemonSource {
  const asian = opts.asian ?? clone(ASIA.catalogs)
  return {
    sets: async () => clone(SAMPLE.sets),
    cards: async () => clone(SAMPLE.cards),
    names: async () => intlNames(),
    asianSets: async () => asian.map((c) => ({ lang: c.lang, sets: c.sets })),
    asianCards: async (lang) => asian.find((c) => c.lang === lang)?.cards ?? [],
  }
}

let dbs: TestDatabases
const q = <T>(sql: string, ...params: unknown[]) =>
  dbs.pokemon.raw.prepare(sql).all(...(params as never[])) as T[]
const line = (text: string, y: number) => ({ text, y, h: 20 })

beforeEach(async () => {
  dbs = createTestDatabases()
  h.dbs = dbs
  invalidateSettingsCache()
  resetPokemonScanCache()
  await sync.updatePokemon(dbs.pokemon as never, source(), { asia: true })
})

afterEach(() => {
  for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana, dbs.pokemon]) db.close()
})

describe('import du catalogue asiatique', () => {
  it('une impression par id TCGdex, préfixée ; données de la 1re langue, nom dans chacune', () => {
    const data = imp.mapPokemonAsia(clone(ASIA.catalogs))
    const byId = new Map(data.prints.map((p) => [p.id, p]))
    // M4-030 : l'Emonga du rapport de bug (pas encore d'image chez TCGdex)
    expect(byId.get('asia-M4-030')).toMatchObject({
      lang: 'ja',
      tcgdexId: 'M4-030',
      setCode: 'M4',
      setId: 'asia-M4',
      localId: '030',
      setOfficial: 83,
      imageHint: null,
    })
    // SV1S-001 existe en japonais, chinois, thaï, indonésien : une seule
    // impression (données japonaises), un nom par langue
    expect(byId.get('asia-SV1S-001')?.lang).toBe('ja')
    expect(
      data.names
        .filter((n) => n.cardId === 'asia-SV1S-001')
        .map((n) => [n.lang, n.name])
        .sort()
    ).toEqual([
      ['id', 'Cacnea'],
      ['ja', 'サボネア'],
      ['th', 'ซาโบเนีย'],
      ['zh-tw', '刺球仙人掌'],
    ])
    // extensions propres à une langue : leurs données, leur langue
    expect(byId.get('asia-SC2D-001')).toMatchObject({ lang: 'zh-tw', rarity: null })
    expect(byId.get('asia-SVDs-001')?.lang).toBe('th')
    expect(byId.get('asia-SV4s-001')?.lang).toBe('id')
    expect(byId.get('asia-SV7a-001')?.lang).toBe('zh-cn')
    // TCGdex réutilise des ids internationaux (« neo1-001 » japonaise) : préfixe
    expect(byId.has('asia-neo1-001')).toBe(true)
    // cartes logiques à part, jamais légales en tournoi international
    expect(data.prints.every((p) => p.root.startsWith('pka_'))).toBe(true)
    expect(data.legality.filter((l) => l.status === 'not_legal').length).toBe(data.cards.size * 2)
  })

  it('base : les deux catalogues côte à côte, noms traduits des cartes internationales', () => {
    const [n] = q<{ intl: number; asia: number; names: number }>(
      `SELECT (SELECT COUNT(*) FROM pk_prints WHERE lang = 'en') AS intl,
              (SELECT COUNT(*) FROM pk_prints WHERE card_id LIKE 'asia-%') AS asia,
              (SELECT COUNT(*) FROM pk_names WHERE card_id NOT LIKE 'asia-%') AS names`
    )
    expect(n!.asia).toBe(new Set(ASIA.catalogs.flatMap((c) => c.cards.map((x) => x.id))).size)
    expect(n!.intl).toBeGreaterThan(15)
    // « Pikachu » est le même en français : seuls les noms différents sont gardés
    expect(q(`SELECT lang, name FROM pk_names WHERE card_id = 'swsh10-046' ORDER BY lang`)).toEqual([
      { lang: 'de', name: 'Strahlendes Quajutsu' },
      { lang: 'fr', name: 'Amphinobi Radieux' },
    ])
    expect(q(`SELECT COUNT(*) AS n FROM pk_names WHERE card_id = 'sv03.5-025'`)).toEqual([{ n: 0 }])
    // impression : code imprimé
    expect(q(`SELECT set_code FROM printings WHERE id = 'asia-M4-030'`)).toEqual([{ set_code: 'M4 030/083' }])
  })

  it('mise à jour par catalogue : rien à réécrire ; asiatique retiré sans réglage ni carte possédée', async () => {
    const later = new Date(Date.now() + 31 * 86_400_000)
    const again = await sync.updatePokemon(dbs.pokemon as never, source(), { asia: true, now: later })
    expect(again).toMatchObject({ catalog: true, changed: 0, removed: 0 })
    const off = await sync.updatePokemon(dbs.pokemon as never, source(), { asia: false })
    expect(off.removed).toBeGreaterThan(10)
    expect(q(`SELECT COUNT(*) AS n FROM pk_prints WHERE card_id LIKE 'asia-%'`)).toEqual([{ n: 0 }])
    expect(q(`SELECT COUNT(*) AS n FROM pk_cards WHERE root LIKE 'pka%'`)).toEqual([{ n: 0 }])
    expect(q(`SELECT COUNT(*) AS n FROM pk_names WHERE card_id LIKE 'asia-%'`)).toEqual([{ n: 0 }])
    // le catalogue international, lui, est intact
    expect(q<{ n: number }>(`SELECT COUNT(*) AS n FROM pk_prints`)[0]!.n).toBeGreaterThan(15)
  })

  it('édition voulue : réglage du jeu, ou carte asiatique possédée (synchronisée d’un autre appareil)', async () => {
    expect(await sync.wantsAsianCards()).toBe(false)
    await setGameEditions('pokemon', ['asia'])
    expect(await sync.wantsAsianCards()).toBe(true)
    await setGameEditions('pokemon', [])
    await collection.addCard({ game: 'pokemon', cardId: 'asia-M4-030' })
    expect(await sync.wantsAsianCards()).toBe(true)
  })
})

describe('scan dans toutes les langues', () => {
  it('Emonga japonaise M4-030 (capture du rapport de bug) : nom en japonais + bas de carte', async () => {
    const found = await identifyCard('pokemon', [
      line('たね', 5),
      line('エモンガ', 30),
      line('HP70', 32),
      line('ちいさなおつかい', 400),
      line('J M4 030/083 C', 900),
    ])
    expect(found).toMatchObject({
      cardId: 'asia-M4-030',
      printingId: 'asia-M4-030',
      printingLabel: 'M4 030/083',
      language: 'ja',
    })
  })

  it('même carte lue en latin (nom illisible) : le code d’extension « M4 » suffit', async () => {
    const found = await identifyCard('pokemon', [line('IEVH', 30), line('-704', 32), line('J M4 030/083 C', 900)])
    expect(found).toMatchObject({ cardId: 'asia-M4-030', language: 'ja' })
  })

  it('« 025/165 » : Pikachu japonaise (151) ou anglaise, selon ce qui est lu', async () => {
    expect(await identifyCard('pokemon', [line('ピカチュウ', 30), line('SV2a 025/165', 900)])).toMatchObject({
      cardId: 'asia-SV2a-025',
      language: 'ja',
    })
    expect(await identifyCard('pokemon', [line('Pikachu', 30), line('025/165', 900)])).toMatchObject({
      cardId: 'sv03.5-025',
    })
    // chinois traditionnel : même impression asiatique, langue du nom reconnu
    expect(await identifyCard('pokemon', [line('皮卡丘', 30), line('SV2a 025/165', 900)])).toMatchObject({
      cardId: 'asia-SV2a-025',
      language: 'zh-tw',
    })
    // rien pour départager (ni nom, ni code) : pas d'ajout au hasard
    expect(await identifyCard('pokemon', [line('IEVH', 30), line('025/165', 900)])).toBeNull()
  })

  it('coréen, thaï, indonésien, chinois simplifié et traditionnel', async () => {
    expect(await identifyCard('pokemon', [line('비구술', 30), line('SV4M 001/066', 900)])).toMatchObject({
      cardId: 'asia-SV4M-001',
      language: 'ko',
    })
    // thaï : écriture illisible par ML Kit, le bas de carte suffit
    expect(await identifyCard('pokemon', [line('SVDs 001/163', 900)])).toMatchObject({
      cardId: 'asia-SVDs-001',
      language: 'th',
    })
    expect(
      await identifyCard('pokemon', [line('Surskit', 30), line('Pilih 1 kartu dari dek dan tambahkan ke tangan', 400), line('SV4s 001/132', 900)])
    ).toMatchObject({ cardId: 'asia-SV4s-001', language: 'id' })
    expect(await identifyCard('pokemon', [line('蛋蛋', 30), line('SV7a 001/064', 900)])).toMatchObject({
      cardId: 'asia-SV7a-001',
      language: 'zh',
    })
    expect(await identifyCard('pokemon', [line('妙蛙花V', 30), line('SC2D 001/157', 900)])).toMatchObject({
      cardId: 'asia-SC2D-001',
      language: 'zh-tw',
    })
  })

  it('cartes internationales en français / allemand : nom traduit → impression et langue', async () => {
    expect(await identifyCard('pokemon', [line('Amphinobi Radieux', 30), line('046/189', 900)])).toMatchObject({
      cardId: 'swsh10-046',
      language: 'fr',
    })
    // nom seul (numéro illisible)
    expect(await identifyCard('pokemon', [line('Strahlendes Quajutsu', 30)])).toMatchObject({
      name: 'Radiant Greninja',
      language: 'de',
    })
  })

  it('nom japonais seul : la carte logique', async () => {
    const found = await identifyCard('pokemon', [line('エモンガ', 30), line('HP70', 31)])
    expect(found?.cardId).toMatch(/^asia-(M4-030|SV6-042)$/)
    expect(found?.language).toBe('ja')
  })

  it('carte asiatique lue sans le catalogue asiatique : le scan propose de le télécharger', async () => {
    const japanese = [line('エモンガ', 30), line('ちいさなおつかい', 400)]
    expect(await scanEditionHint('pokemon', japanese)).toBeNull() // installé
    await sync.updatePokemon(dbs.pokemon as never, source(), { asia: false })
    resetPokemonScanCache()
    expect(await identifyCard('pokemon', japanese)).toBeNull()
    expect(await scanEditionHint('pokemon', japanese)).toMatchObject({ edition: 'asia', label: 'Asian cards' })
    // texte latin : rien à proposer
    expect(await scanEditionHint('pokemon', [line('Emolga', 30)])).toBeNull()
  })
})

describe('recherche, fiche, prix', () => {
  it('nom traduit ou japonais ; filtre d’édition', async () => {
    const fr = await searchCards('pokemon', { query: 'Amphinobi' })
    expect(fr.map((r) => r.name)).toContain('Radiant Greninja')
    const ja = await searchCards('pokemon', { query: 'エモンガ' })
    expect(ja.length).toBeGreaterThan(0)
    expect(ja.every((r) => r.id.startsWith('asia-'))).toBe(true)
    const asian = await searchCards('pokemon', { filters: { edition: 'asia' }, limit: 200 })
    const intl = await searchCards('pokemon', { filters: { edition: 'intl' }, limit: 200 })
    expect(asian.length).toBeGreaterThan(5)
    expect(asian.every((r) => r.id.startsWith('asia-'))).toBe(true)
    expect(intl.some((r) => r.id.startsWith('asia-'))).toBe(false)
  })

  it('fiche d’une impression asiatique : code imprimé, édition, noms dans les autres langues', async () => {
    const d = await getCardDetail('pokemon', 'asia-SV2a-025')
    const fact = (label: string) => d?.facts?.find((f) => f.label === label)?.value
    expect(d?.name).toBe('ピカチュウ')
    expect(fact('Set')).toBe('ポケモンカード151 (SV2a 025/165)')
    expect(fact('Edition')).toBe('Asian (Japanese)')
    expect(fact('Other names')).toBe('皮卡丘 (Chinese (Traditional))')
    expect(d?.badges?.map((b) => b.label).sort()).toEqual(['Not legal in Expanded', 'Not legal in Standard'])
  })

  it('prix : REST dans la langue du catalogue de la carte', async () => {
    const urls: string[] = []
    const get = async (url: string) => {
      urls.push(url)
      return JSON.stringify({ pricing: { cardmarket: { trend: 0.09 } } })
    }
    const targets = new Map([['asia-SV4s-001', { lang: 'id', tcgdexId: 'SV4s-001' }]])
    const rows = await sync.fetchPokemonPrices(['asia-M4-030', 'sv03.5-025', 'asia-SV4s-001'], get, 0, targets)
    expect(urls).toEqual([
      'https://api.tcgdex.net/v2/ja/cards/M4-030',
      'https://api.tcgdex.net/v2/en/cards/sv03.5-025',
      'https://api.tcgdex.net/v2/id/cards/SV4s-001',
    ])
    expect(rows.map((r) => r.cardId)).toEqual(['asia-M4-030', 'sv03.5-025', 'asia-SV4s-001'])
  })
})
