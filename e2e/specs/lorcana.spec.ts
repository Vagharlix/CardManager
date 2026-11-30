import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  resetDb,
  goTo,
  typeInto,
  waitFor,
  waitForPath,
  countOf,
  click,
  waitForApp,
  attrOf,
  waitForAttr,
  openSelect,
  clickSelectOption,
} from './helpers.js'
import { browser } from '@wdio/globals'

// ============================================================
// PARCOURS : Disney Lorcana
// Bascule de jeu → base Lorcana remplie avec l'échantillon Lorcast réel
// (vrai importeur, sans réseau) → recherche (filtres Lorcana, encres) →
// fiche : choix de l'impression (Enchanted) + ajout → deck : 4 copies par
// nom complet (toutes impressions), règle des deux encres → retour à YGO.
// Cibles via id/data-* uniquement (i18n-safe).
// ============================================================

interface LorCard {
  id: string
  name: string
  version?: string | null
  set: { code: string }
  collector_number: string
}
const SAMPLE = JSON.parse(
  readFileSync(
    join(process.cwd(), '..', 'app', 'test', 'unit', 'fixtures', 'lorcast-sample.json'),
    'utf8'
  )
) as { sets: unknown[]; cards: LorCard[] }
const id = (name: string, set?: string, num?: string) =>
  SAMPLE.cards.find(
    (c) =>
      `${c.name}${c.version ? ` - ${c.version}` : ''}` === name &&
      (set === undefined || c.set.code === set) &&
      (num === undefined || c.collector_number === num)
  )!.id

async function pickGame(game: string) {
  await openSelect('game-picker')
  await clickSelectOption(game)
  await browser.waitUntil(async () => (await attrOf('#game-picker', 'data-current-game')) === game, {
    timeout: 8000,
    timeoutMsg: `jeu ${game} non sélectionné`,
  })
}

async function issueCodes(): Promise<string[]> {
  return browser.execute(() =>
    [...document.querySelectorAll('[data-deck-issue]')].map(
      (e) => e.getAttribute('data-deck-issue') ?? ''
    )
  )
}

async function addFromSearch(query: string, cardId: string, times = 1) {
  await typeInto('#deck-search-input', query)
  await browser.waitUntil(
    async () => (await countOf(`.deck-search-result[data-search-card-id="${cardId}"]`)) > 0,
    { timeout: 8000, timeoutMsg: `résultat ${query} absent` }
  )
  for (let i = 0; i < times; i++) {
    await click(`.deck-search-result[data-search-card-id="${cardId}"]`)
    await browser.pause(150)
  }
}

describe('Lorcana', () => {
  before(async () => {
    await waitForApp()
    await resetDb()
    await pickGame('lorcana')
    const res = await browser.execute(async (sample: unknown) => {
      try {
        return await (window as any).__seedLorcana(sample)
      } catch (e: any) {
        return { error: String(e?.message ?? e) }
      }
    }, SAMPLE as never)
    if ((res as any)?.error) throw new Error(`seedLorcana: ${(res as any).error}`)
    expect((res as any).changed).toBe(SAMPLE.cards.length)
  })

  it('recherche : une ligne par nom complet, filtre d’encres', async () => {
    await goTo('/search')
    await waitFor('[data-lor-filters]')
    await waitFor('[data-common-filters]')
    await typeInto('#search-card-input', 'Hades King of Olympus')
    await browser.waitUntil(async () => (await countOf('#search-results .card-thumb')) === 1, {
      timeout: 8000,
      timeoutMsg: 'une seule carte attendue',
    })
    expect(await attrOf('#search-results .card-thumb', 'data-card-id')).toBe(
      id('Hades - King of Olympus', '1', '5')
    )
  })

  it('fiche : choisir l’impression Enchanted puis l’ajouter', async () => {
    await click('#search-results .card-thumb')
    await waitFor('#card-detail')
    await waitFor('#card-printing-select')
    const enchanted = id('Hades - King of Olympus', '1', '205')
    await openSelect('card-printing-select')
    await clickSelectOption(enchanted)
    await waitForAttr('#card-detail-owned', 'data-owned-here', (v) => v === '0')
    await click('#btn-quick-add')
    await waitForAttr('#card-detail-owned', 'data-owned-count', (v) => v === '1')
    // prix connu (échantillon Lorcast) : affiché en dollars, la seule devise de Lorcana
    expect(await attrOf('#card-detail-price', 'data-price-currency')).toBe('usd')
    await click('#card-detail-close')
  })

  it('deck : 4 copies par nom complet, deux encres au plus', async () => {
    await goTo('/decks')
    await waitFor('#deck-create-empty, #deck-create-btn')
    await click((await countOf('#deck-create-empty')) ? '#deck-create-empty' : '#deck-create-btn')
    await typeInto('#deck-name-input', 'Amber Steel')
    await click('#deck-create-confirm')
    await waitForPath((p) => /^\/decks\/.+/.test(p))
    expect(await countOf('[data-board="main"]')).toBe(1)

    // Mickey : 5 clics, 4 acceptés (impression par défaut de la recherche)
    const mickey = id('Mickey Mouse - True Friend', '1', '12')
    await addFromSearch('Mickey Mouse True Friend', mickey, 5)
    await waitForAttr(
      `[data-board="main"] .deck-board-card[data-deck-card-id="${mickey}"]`,
      'data-quantity',
      (v) => v === '4'
    )
    // 2 cartes Steel : l'encre Steel passe devant une encre à 1 carte
    await addFromSearch('Rapunzel Ethereal Protector', id('Rapunzel - Ethereal Protector'), 2)
    await browser.waitUntil(async () => (await issueCodes()).includes('main'), {
      timeout: 8000,
      timeoutMsg: 'règle « main » (60 cartes) attendue',
    })
    expect(await issueCodes()).not.toContain('inks')
    // 3e encre (Ruby) : signalée, la carte en cause encadrée
    const ralph = id('Wreck-it Ralph - Raging Wrecker')
    await addFromSearch('Wreck-it Ralph', ralph)
    await browser.waitUntil(async () => (await issueCodes()).includes('inks'), {
      timeout: 8000,
      timeoutMsg: 'règle « inks » attendue',
    })
    expect(await countOf(`.deck-board-card[data-deck-card-id="${ralph}"][data-warned]`)).toBe(1)
  })

  it('retour à YGO : ses cartes, pas celles de Lorcana', async () => {
    await pickGame('ygo')
    await goTo('/search')
    await waitFor('#search-card-input')
    expect(await countOf('[data-lor-filters]')).toBe(0)
    await goTo('/collection')
    await browser.pause(500)
    expect(await countOf('#container-content .container-card')).toBe(0)
  })
})
