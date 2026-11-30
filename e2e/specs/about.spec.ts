import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { goTo, waitFor, countOf, click, waitForApp, attrOf } from './helpers.js'
import { browser } from '@wdio/globals'

// ============================================================
// PARCOURS : Réglages → About
// Version (celle de tauri.conf.json), journal des changements de la
// version (sections du texte de la release), licences, confidentialité,
// lien vers le code source. La vérification des mises à jour (réseau) est
// testée en unitaire. Cibles via id/data-* uniquement (i18n-safe).
// ============================================================

const VERSION = JSON.parse(
  readFileSync(join(process.cwd(), '..', 'src-tauri', 'tauri.conf.json'), 'utf8')
).version as string

async function closeVia(id: string, gone: string) {
  await click(`#${id}`)
  await browser.waitUntil(async () => (await countOf(gone)) === 0, {
    timeout: 5000,
    timeoutMsg: `${gone} toujours affiché`,
  })
}

describe('About', () => {
  before(async () => {
    await waitForApp()
    await goTo('/settings')
    await waitFor('[data-section="about"]')
    await click('[data-section="about"]')
    await waitFor('#about')
  })

  it('version de l’appli et lien vers le code source', async () => {
    expect(await attrOf('#about-version', 'data-version')).toBe(VERSION)
    expect(await attrOf('#about-github', 'data-href')).toBe('https://github.com/Vagharlix/card-manager')
  })

  it('What’s new : le journal de cette version, par sections', async () => {
    await click('#about-whats-new')
    await waitFor('#whats-new [data-changelog]')
    expect(await attrOf('#whats-new [data-changelog]', 'data-changelog-version')).toBe(VERSION)
    expect(await countOf('#whats-new [data-changelog-section]')).toBeGreaterThan(0)
    expect(await countOf('#whats-new [data-changelog-item]')).toBeGreaterThan(0)
    await closeVia('whats-new-close', '#whats-new')
  })

  it('licences et confidentialité', async () => {
    await click('#about-licenses')
    await waitFor('#licenses')
    expect(await countOf('#licenses [data-license-item]')).toBeGreaterThan(20)
    expect(await countOf('#licenses [data-card-data-credits]')).toBe(1)
    // provenance des données : un crédit par jeu (définition de chaque jeu)
    expect(await countOf('#licenses [data-credits-game]')).toBe(5)
    await closeVia('licenses-close', '#licenses')
    await click('#about-privacy')
    await waitFor('#privacy-policy')
    await closeVia('privacy-close', '#privacy-policy')
  })
})
