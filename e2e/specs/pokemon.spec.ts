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
// PARCOURS : Pokémon TCG
// Bascule de jeu → base Pokémon remplie avec l'échantillon TCGdex réel
// (vrai importeur, sans réseau ; TCG Pocket écarté) → recherche (filtres
// Pokémon) → fiche : impressions identiques + ajout → deck : 4 par nom,
// Énergies de base illimitées, 1 ACE SPEC → retour à YGO.
// Cibles via id/data-* uniquement (i18n-safe).
// ============================================================

const SAMPLE = JSON.parse(
  readFileSync(
    join(process.cwd(), '..', 'app', 'test', 'unit', 'fixtures', 'tcgdex-sample.json'),
    'utf8'
  )
) as { sets: unknown[]; cards: { id: string; set: { id: string } }[] }
const POCKET = SAMPLE.cards.filter((c) => /^(A\d|B\d|P-A)/.test(c.set.id)).length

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

describe('Pokémon', () => {
  before(async () => {
    await waitForApp()
    await resetDb()
    await pickGame('pokemon')
    const res = await browser.execute(async (sample: unknown) => {
      try {
        return await (window as any).__seedPokemon(sample)
      } catch (e: any) {
        return { error: String(e?.message ?? e) }
      }
    }, SAMPLE as never)
    if ((res as any)?.error) throw new Error(`seedPokemon: ${(res as any).error}`)
    // écrites maintenant ou déjà là (un autre parcours a pu semer la même base)
    expect((res as any).changed + (res as any).unchanged).toBe(SAMPLE.cards.length - POCKET)
  })

  it('recherche : rééditions identiques = une ligne, filtres Pokémon', async () => {
    await goTo('/search')
    await waitFor('[data-pk-filters]')
    await typeInto('#search-card-input', "Professor's Research")
    await browser.waitUntil(async () => (await countOf('#search-results .card-thumb')) === 1, {
      timeout: 8000,
      timeoutMsg: 'une seule carte attendue',
    })
  })

  it('fiche : choisir l’autre impression puis l’ajouter', async () => {
    await click('#search-results .card-thumb')
    await waitFor('#card-detail')
    await waitFor('#card-printing-select')
    await openSelect('card-printing-select')
    await clickSelectOption('swsh10.5-084')
    await waitForAttr('#card-detail-owned', 'data-owned-here', (v) => v === '0')
    await click('#btn-quick-add')
    await waitForAttr('#card-detail-owned', 'data-owned-count', (v) => v === '1')
    await click('#card-detail-close')
  })

  it('deck : 4 par nom, Énergies de base illimitées, 1 ACE SPEC', async () => {
    await goTo('/decks')
    await waitFor('#deck-create-empty, #deck-create-btn')
    await click((await countOf('#deck-create-empty')) ? '#deck-create-empty' : '#deck-create-btn')
    await typeInto('#deck-name-input', 'Pikachu')
    await click('#deck-create-confirm')
    await waitForPath((p) => /^\/decks\/.+/.test(p))
    expect(await countOf('[data-board="main"]')).toBe(1)

    await addFromSearch('Pikachu ex', 'sv08.5-028', 5)
    await waitForAttr(
      '[data-board="main"] .deck-board-card[data-deck-card-id="sv08.5-028"]',
      'data-quantity',
      (v) => v === '4'
    )
    await addFromSearch('Fire Energy', 'mee-002', 10)
    await waitForAttr(
      '[data-board="main"] .deck-board-card[data-deck-card-id="mee-002"]',
      'data-quantity',
      (v) => v === '10'
    )
    await addFromSearch('Dangerous Laser', 'sv06.5-058')
    await addFromSearch('Poké Vital A', 'sv06.5-062')
    await browser.waitUntil(async () => (await issueCodes()).includes('ace-spec'), {
      timeout: 8000,
      timeoutMsg: 'règle « ace-spec » attendue',
    })
    expect(await issueCodes()).toContain('main') // pas encore 60 cartes
    expect(await issueCodes()).not.toContain('basic')
  })

  it('retour à YGO : ses cartes, pas celles de Pokémon', async () => {
    await pickGame('ygo')
    await goTo('/search')
    await waitFor('#search-card-input')
    expect(await countOf('[data-pk-filters]')).toBe(0)
    await goTo('/collection')
    await browser.pause(500)
    expect(await countOf('#container-content .container-card')).toBe(0)
  })
})
