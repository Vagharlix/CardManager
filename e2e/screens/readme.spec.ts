import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  resetDb,
  goTo,
  waitFor,
  click,
  waitForApp,
  typeInto,
  waitForPath,
  countOf,
  attrOf,
  openSelect,
  clickSelectOption,
} from '../specs/helpers.js'
import { browser } from '@wdio/globals'

// ============================================================
// CAPTURES DU README (docs/assets) : un outil, pas un test (hors de la suite).
//   python3 ../scripts/readme-prices.py /tmp/prices.json
//   cd e2e && GDK_SCALE=2 README_PRICES=/tmp/prices.json SCREENS_DIR=/tmp/readme \
//     xvfb-run -a -s "-screen 0 3000x2600x24" npx wdio run ./wdio.conf.ts --spec ./screens/readme.spec.ts
// Vraies cartes : la fixture YGO et les échantillons des autres jeux
// (app/test/unit/fixtures), sans les cartes sans image. README_PRICES : vrais
// prix du jour (YGOPRODeck, Scryfall). Thème sombre, appli en anglais.
// ============================================================

const OUT = process.env.SCREENS_DIR ?? './screens/out-readme'
const FIX = join(process.cwd(), '..', 'app', 'test', 'unit', 'fixtures')
const PRICES: { ygo: unknown[]; mtg: unknown[] } = process.env.README_PRICES
  ? JSON.parse(readFileSync(process.env.README_PRICES, 'utf8'))
  : { ygo: [], mtg: [] }
const DESKTOP: [number, number] = [1280, 800]
const PHONE: [number, number] = [390, 844]

// toutes les illustrations d'une carte YGO (la recherche du deck peut montrer
// une autre illustration que la principale)
const YGO_DB = new DatabaseSync(join(process.cwd(), 'fixtures', 'cards-ygo.test.db'), { readOnly: true })
const idsOf = (name: string) =>
  new Set(
    (YGO_DB.prepare('SELECT id FROM cards WHERE name = ?').all(name) as { id: string | number }[]).map((r) =>
      String(r.id)
    )
  )

// collection Yu-Gi-Oh! : passcode → copies
const YGO: [string, number][] = [
  ['46986414', 3], ['38033121', 2], ['89631139', 3], ['74677422', 2], ['70781052', 1],
  ['33396948', 1], ['40640057', 2], ['71625222', 1], ['91152256', 2], ['76812113', 2],
  ['55144522', 1], ['44095762', 2], ['53129443', 1], ['12580477', 1], ['5318639', 3],
  ['24094653', 2], ['72302403', 1], ['4031928', 1], ['4206964', 2],
]
// classeur : 9 cartes de la page 1, dans l'ordre des cases
const BINDER = ['89631139', '46986414', '74677422', '38033121', '33396948', '70781052', '76812113', '24094653', '55144522']
// deck de 40 cartes : nom → copies ; Pot of Greed, interdite en TCG, est
// ajoutée en Casual puis signalée au retour en TCG
const DECK: [string, number][] = [
  ['Dark Magician', 3], ['Dark Magician Girl', 3], ['Kuriboh', 3], ['Time Wizard', 3],
  ['Celtic Guardian', 3], ['Summoned Skull', 3], ['Harpie Lady', 3], ['Dark Hole', 3],
  ['Raigeki', 3], ['Mystical Space Typhoon', 3], ['Swords of Revealing Light', 3],
  ['Mirror Force', 3], ['Trap Hole', 3], ['Pot of Greed', 1],
]
// boîte de vrac : passcode → copies (cartes hors du deck, copies non rangées)
const BULK: [string, number][] = [['4031928', 1], ['24094653', 1], ['89631139', 2], ['74677422', 1]]

const SCRYFALL = readFileSync(join(FIX, 'scryfall-sample.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
const mtgId = (name: string) => SCRYFALL.find((c) => c.name === name)!.id as string
const MTG: [string, number][] = [
  ['Black Lotus', 1], ['Jace, the Mind Sculptor', 1], ['Tarmogoyf', 2], ['Lightning Bolt', 4],
  ['Counterspell', 2], ['Dark Ritual', 1], ['Sol Ring', 1], ["Atraxa, Praetors' Voice", 1],
  ['Goblin Guide', 2], ['Brainstorm', 3], ['Ponder', 2], ['Llanowar Elves', 3], ['Forest', 8],
]

// échantillons des autres jeux, sans les cartes que la source donne sans image
function riftboundSample() {
  const s = JSON.parse(readFileSync(join(FIX, 'rifthunt-sample.json'), 'utf8'))
  const cards = s.bulk.cards.filter((c: any) => ['Unit', 'Legend', 'Spell'].includes(c.type))
  const ids = new Set(cards.map((c: any) => c.printing_id))
  return { ...s, bulk: { ...s.bulk, cards }, prints: s.prints.filter((p: any) => ids.has(p.id)) }
}
function pokemonSample() {
  const s = JSON.parse(readFileSync(join(FIX, 'tcgdex-sample.json'), 'utf8'))
  return { ...s, cards: s.cards.filter((c: any) => c.image) }
}
const lorcanaSample = () => JSON.parse(readFileSync(join(FIX, 'lorcast-sample.json'), 'utf8'))

async function size([w, h]: [number, number]) {
  await browser.setWindowSize(w, h)
  await browser.pause(500)
}

// attend les images visibles (téléchargées au besoin par le protocole cardimg)
async function images(timeout = 25000) {
  await browser
    .waitUntil(
      () =>
        browser.execute(() =>
          Array.from(document.images)
            .filter((i) => {
              const r = i.getBoundingClientRect()
              return r.width > 0 && r.bottom > 0 && r.top < innerHeight
            })
            .every((i) => i.complete && i.naturalWidth > 0)
        ),
      { timeout, interval: 500 }
    )
    .catch(() => {})
}

// capture sans les notifications (masquées le temps de la capture)
async function shot(name: string) {
  await images()
  await browser.execute(() => {
    const s = document.createElement('style')
    s.id = '__readme-shot'
    s.textContent = 'ol[data-slot="viewport"] { display: none !important; }'
    document.head.appendChild(s)
  })
  await browser.pause(900)
  await browser.saveScreenshot(`${OUT}/${name}.png`)
  await browser.execute(() => document.getElementById('__readme-shot')?.remove())
}

async function dark() {
  await browser.execute(() => {
    localStorage.setItem('nuxt-color-mode', 'dark')
    document.documentElement.classList.add('dark')
    document.documentElement.classList.remove('light')
  })
}

async function pickGame(id: string) {
  await openSelect('game-picker')
  await clickSelectOption(id)
  await browser.waitUntil(async () => (await attrOf('#game-picker', 'data-current-game')) === id, {
    timeout: 8000,
    timeoutMsg: `jeu ${id} non sélectionné`,
  })
}

async function seed(hook: string, ...args: unknown[]) {
  const res = await browser.execute(
    async (h: string, a: unknown[]) => {
      try {
        return await (window as any)[h](...a)
      } catch (e: any) {
        return { error: String(e?.message ?? e) }
      }
    },
    hook,
    args
  )
  if ((res as any)?.error) throw new Error(`${hook}: ${(res as any).error}`)
  return res
}

// remonte la page Collection (les données viennent d'être écrites en base)
async function openCollection() {
  await goTo('/search')
  await goTo('/collection')
  await waitFor('#container-content')
}

async function createContainer(type: string, name: string, pages?: number): Promise<string> {
  await click('#container-create-btn')
  await waitFor(`[data-type="${type}"]`)
  await click(`[data-type="${type}"]`)
  await typeInto('#container-name-input', name)
  if (pages) {
    await waitFor('#container-pages-input')
    await typeInto('#container-pages-input', String(pages))
  }
  await click('#container-create-confirm')
  const item = `.container-item[data-container-name="${name}"]`
  await browser.waitUntil(async () => (await countOf(item)) === 1, {
    timeout: 8000,
    timeoutMsg: `${name} non créé`,
  })
  return (await attrOf(item, 'data-container-id'))!
}

const slot = (row: number, col: number) =>
  `.binder-slot[data-slot-page="0"][data-slot-row="${row}"][data-slot-col="${col}"]`

describe('captures du README', () => {
  let deckBox = ''
  let bulkBox = ''

  before(async () => {
    await waitForApp()
    await dark()
    await resetDb()
    await size(DESKTOP)
  })

  it('Yu-Gi-Oh! : rangements et classeur', async () => {
    for (const [id, qty] of YGO) await seed('__seedOwned', id, qty)
    await seed('__seedPrices', 'ygo', PRICES.ygo)
    await openCollection()

    deckBox = await createContainer('deckbox', 'Dark Magician deck')
    bulkBox = await createContainer('bulk_box', 'Bulk commons')
    await createContainer('binder', 'Main binder', 3)
    // le classeur créé est affiché : 9 cartes sur la 1re page
    for (let i = 0; i < BINDER.length; i++) {
      const s = slot(Math.floor(i / 3), i % 3)
      await waitFor(s)
      await click(s)
      const card = `.unranged-picker-card[data-picker-card-id="${BINDER[i]}"]`
      await waitFor(card, { timeout: 8000 })
      await click(card)
      await browser.waitUntil(async () => (await attrOf(s, 'data-slot-filled')) === 'true', {
        timeout: 8000,
        timeoutMsg: `case ${i} non remplie`,
      })
    }
  })

  it('Yu-Gi-Oh! : deck rangé dans sa deck box', async () => {
    await goTo('/decks')
    await waitFor('#deck-create-empty, #deck-create-btn')
    await click((await countOf('#deck-create-empty')) ? '#deck-create-empty' : '#deck-create-btn')
    await waitFor('#deck-name-input')
    await typeInto('#deck-name-input', 'Dark Magician')
    await click('#deck-create-confirm')
    await waitForPath((p) => /^\/decks\/.+/.test(p))
    await waitFor('#deck-search-input')
    await openSelect('deck-format-select')
    await clickSelectOption('casual')
    for (const [name, times] of DECK) {
      const ids = idsOf(name)
      await typeInto('#deck-search-input', name)
      await browser.waitUntil(async () => ids.has((await attrOf('.deck-search-result', 'data-search-card-id')) ?? ''), {
        timeout: 8000,
        timeoutMsg: `${name} absent de la recherche du deck`,
      })
      for (let i = 0; i < times; i++) {
        await click('.deck-search-result', 0)
        await browser.pause(200)
      }
    }
    await typeInto('#deck-search-input', 'Magician')
    await browser.pause(900)
    await openSelect('deck-format-select')
    await clickSelectOption('tcg')
    await waitFor('[data-banlist-alert]', { timeout: 8000 })

    // ranger le deck dans sa deck box (les copies possédées y vont)
    await click('#deck-range-btn')
    await waitFor('#deck-range-select')
    await openSelect('deck-range-select')
    await clickSelectOption(deckBox)
    await browser.waitUntil(async () => Number(await attrOf('[data-plan-total]', 'data-plan-total')) >= 1, {
      timeout: 8000,
      timeoutMsg: 'rien à ranger',
    })
    await click('#deck-range-confirm')
    await browser.pause(1200)
    await shot('deck')

    await size(PHONE)
    await browser.pause(800)
    await shot('phone-deck')
    await size(DESKTOP)
  })

  it('Yu-Gi-Oh! : collection (ordinateur et téléphone)', async () => {
    // quelques cartes dans la boîte de vrac
    for (const [id, qty] of BULK) {
      await openCollection()
      await click('[data-container-id="__unranged__"]')
      const card = `#container-content .container-card[data-content-card-id="${id}"] .card-thumb`
      await waitFor(card, { timeout: 8000 })
      await click(card)
      await waitFor('#btn-range-card', { timeout: 8000 })
      await click('#btn-range-card')
      await waitFor(`[data-picker-container-id="${bulkBox}"]`)
      await click(`[data-picker-container-id="${bulkBox}"]`)
      if (qty > 1 && (await countOf('#picker-qty-input'))) await typeInto('#picker-qty-input', String(qty))
      await click('#picker-confirm')
      await browser.pause(400)
    }

    await openCollection()
    await size([1280, 1180])
    await click('.container-item[data-container-name="Main binder"]')
    await waitFor('.binder-slot[data-slot-filled="true"]')
    await shot('binder')
    await size(DESKTOP)
    await click('[data-container-id="__all__"]')
    await browser.pause(800)
    await shot('hero')

    await size(PHONE)
    await openCollection()
    await shot('phone-collection')
    await click('#container-content .container-card .card-thumb')
    await waitFor('#card-detail')
    await shot('phone-card')
    await click('#card-detail-close')
    await browser.pause(500)

    await goTo('/search')
    await waitFor('#search-results .card-thumb', { timeout: 15000 })
    await shot('games-ygo')
    await size(DESKTOP)
  })

  it('partage', async () => {
    await goTo('/share')
    await waitFor('#share-owner-input')
    await typeInto('#share-owner-input', 'Alex')
    await click('#share-generate-btn')
    await waitFor('#share-qr', { timeout: 10000 })
    await shot('share')
  })

  it('Magic : collection avec sa valeur, fiche avec prix et impressions', async () => {
    await pickGame('mtg')
    await seed('__seedMtg', SCRYFALL)
    await seed('__seedPrices', 'mtg', PRICES.mtg)
    for (const [name, qty] of MTG) await seed('__seedOwned', mtgId(name), qty, 'mtg')
    await openCollection()
    await shot('mtg-collection')
    await click(`#container-content .card-thumb[data-card-id="${mtgId('Black Lotus')}"]`)
    await waitFor('#card-detail')
    await shot('mtg-card')
    await size(PHONE)
    await goTo('/search')
    await waitFor('#search-results .card-thumb', { timeout: 15000 })
    await shot('games-mtg')
    await size(DESKTOP)
  })

  for (const [game, sample, hook] of [
    ['riftbound', riftboundSample, '__seedRiftbound'],
    ['lorcana', lorcanaSample, '__seedLorcana'],
    ['pokemon', pokemonSample, '__seedPokemon'],
  ] as const) {
    it(`${game} : recherche sur téléphone`, async () => {
      await pickGame(game)
      await seed(hook, sample())
      await size(PHONE)
      await goTo('/collection')
      await goTo('/search')
      await waitFor('#search-results .card-thumb', { timeout: 15000 })
      await shot(`games-${game}`)
      await size(DESKTOP)
    })
  }

  after(async () => {
    await pickGame('ygo').catch(() => {})
  })
})
