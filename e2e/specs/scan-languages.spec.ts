import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  resetDb,
  goTo,
  waitFor,
  click,
  waitForApp,
  attrOf,
  openSelect,
  clickSelectOption,
} from './helpers.js'
import { browser } from '@wdio/globals'

// ============================================================
// PARCOURS : scan d'une carte japonaise (Pokémon). Lignes OCR simulées
// (window.__scanFeed : la vraie chaîne, sans caméra ni ML Kit), telles que
// les lirait le modèle japonais sur l'Emonga M4-030 du rapport de bug.
//  1. catalogue asiatique absent → le scan propose de le télécharger ;
//  2. présent (échantillon TCGdex réel) → la carte est ajoutée, en japonais ;
//  3. la langue de l'exemplaire se change dans la liste du scan.
// Cibles via id/data-* uniquement (i18n-safe).
// ============================================================

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), '..', 'app', 'test', 'unit', 'fixtures', name), 'utf8'))
const SAMPLE = fixture('tcgdex-sample.json') as { sets: unknown[]; cards: unknown[] }
const ASIA = fixture('tcgdex-asia-sample.json') as { catalogs: unknown[] }

const EMOLGA_JA = [
  { text: 'たね', y: 5 },
  { text: 'エモンガ', y: 30 },
  { text: 'HP70', y: 32 },
  { text: 'ちいさなおつかい', y: 400 },
  { text: 'J M4 030/083 C', y: 900 },
]

async function pickGame(game: string) {
  await openSelect('game-picker')
  await clickSelectOption(game)
  await browser.waitUntil(async () => (await attrOf('#game-picker', 'data-current-game')) === game, {
    timeout: 8000,
    timeoutMsg: `jeu ${game} non sélectionné`,
  })
}

async function seed(asia: boolean) {
  await browser.execute(
    async (s: unknown, a: unknown) => {
      const sample = s as { sets: unknown[]; cards: unknown[] }
      await (window as any).__seedPokemon({ ...sample, asia: a ?? undefined })
    },
    SAMPLE,
    asia ? ASIA.catalogs : null
  )
}

async function feed(lines: { text: string; y?: number }[]) {
  const res = await browser.execute(async (l: unknown) => {
    const w = window as any
    if (!w.__scanFeed) return 'absent'
    await w.__scanFeed(l)
    return 'ok'
  }, lines)
  if (res !== 'ok') throw new Error('__scanFeed absent')
}

async function openScan() {
  await goTo('/search')
  await goTo('/scan')
  await waitFor('#scan-view')
  await browser.waitUntil(async () => browser.execute(() => !!(window as any).__scanFeed), {
    timeout: 5000,
    timeoutMsg: '__scanFeed non exposé',
  })
}

describe('Scan multilingue (Pokémon japonais)', () => {
  before(async () => {
    await waitForApp()
    await resetDb()
    await pickGame('pokemon')
  })

  after(async () => {
    await goTo('/collection')
    await pickGame('ygo')
  })

  it('carte japonaise sans le catalogue asiatique : le scan propose de le télécharger', async () => {
    await seed(false)
    await openScan()
    await feed(EMOLGA_JA)
    await waitFor('[data-scan-edition-hint][data-edition="asia"]', { timeout: 5000 })
    expect(await attrOf('[data-scan-count]', 'data-scan-count')).toBe('0')
    await click('#scan-edition-dismiss')
    await browser.waitUntil(
      async () => browser.execute(() => !document.querySelector('[data-scan-edition-hint]')),
      { timeout: 3000, timeoutMsg: 'proposition toujours affichée' }
    )
  })

  it('catalogue asiatique présent : Emonga M4-030 ajoutée, en japonais ; langue modifiable', async () => {
    await seed(true)
    await openScan()
    await feed(EMOLGA_JA)
    await feed(EMOLGA_JA)
    await waitFor('[data-scan-entry="asia-M4-030"]', { timeout: 5000 })
    expect(await attrOf('[data-scan-entry="asia-M4-030"]', 'data-scan-language')).toBe('ja')
    expect(await attrOf('[data-scan-count]', 'data-scan-count')).toBe('1')

    // langue lue à corriger (ex. carte coréenne de la même extension lue sans son texte)
    await click('[data-scan-language-select]')
    await clickSelectOption('ko')
    // l'attribut ne change qu'une fois l'exemplaire réécrit dans la collection
    await browser.waitUntil(
      async () => (await attrOf('[data-scan-entry="asia-M4-030"]', 'data-scan-language')) === 'ko',
      { timeout: 5000, timeoutMsg: 'langue non modifiée' }
    )
  })
})
