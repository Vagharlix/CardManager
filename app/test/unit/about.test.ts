import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestDatabases, type TestDatabases } from './helpers/testDb'
import { createSeeder } from './helpers/seed'

// ============================================================
// Réglages → About : version, journal des changements (le texte de la
// release GitHub), comparaison de versions, vérification des mises à jour,
// fenêtre « What's new » après une mise à jour, liste des licences à jour.
// ============================================================

const h = vi.hoisted(() => ({ dbs: null as unknown as TestDatabases }))
vi.mock('~/composables/useDatabase', () => ({
  useDatabase: async () => h.dbs,
  resetDatabaseInstance: () => {},
}))

const about = await import('~/services/appInfo')
const { parseChangelog, parseInline } = await import('~/utils/changelog')
const settings = await import('~/services/settings')

const ROOT = new URL('../../../', import.meta.url)
const read = (p: string) => readFileSync(new URL(p, ROOT), 'utf8')

let dbs: TestDatabases
beforeEach(() => {
  dbs = createTestDatabases()
  h.dbs = dbs
  settings.invalidateSettingsCache()
})
afterEach(() => {
  for (const db of [dbs.user, dbs.ygo, dbs.mtg, dbs.riftbound, dbs.lorcana, dbs.pokemon]) db.close()
})

describe('version', () => {
  it('celle de tauri.conf.json ; canal ; date de construction', () => {
    expect(about.APP_VERSION).toBe(JSON.parse(read('src-tauri/tauri.conf.json')).version)
    expect(about.channelOf('1.0.0', false)).toBe('Stable')
    expect(about.channelOf('1.1.0-beta.2', false)).toBe('Beta')
    expect(about.channelOf('1.0.0', true)).toBe('Dev')
    expect(about.formatBuildTime('2026-11-30T08:45:00')).toBe('30/11/2026 08:45')
    expect(about.formatBuildTime(null)).toBeNull()
    expect(about.formatBuildTime('nope')).toBeNull()
  })

  it('ordre des versions (semver, pré-versions avant la version finale)', () => {
    const sorted = ['1.0.0', '0.3.3', '1.0.0-beta.2', '1.0.0-beta.10', 'v1.1.0', '1.0.1', '0.10.0']
      .slice()
      .sort(about.compareVersions)
    expect(sorted).toEqual(['0.3.3', '0.10.0', '1.0.0-beta.2', '1.0.0-beta.10', '1.0.0', '1.0.1', 'v1.1.0'])
    expect(about.compareVersions('1.0.0', 'v1.0.0')).toBe(0)
    expect(about.compareVersions('1.0.0-alpha', '1.0.0-beta')).toBeLessThan(0)
    expect(about.parseVersion('dev-latest')).toBeNull()
  })
})

describe('journal des changements', () => {
  it('les notes de cette version : sections Added / Changed / Fixed, une ligne par changement', () => {
    const log = parseChangelog(about.RELEASE_NOTES)
    expect(log.sections.length).toBeGreaterThan(0)
    for (const s of log.sections) {
      expect(['added', 'changed', 'fixed', 'removed', 'security']).toContain(s.key)
      expect(s.items.length).toBeGreaterThan(0)
    }
    // pas de titre : la release GitHub le donne
    expect(about.RELEASE_NOTES).not.toMatch(/^#\s/m)
  })

  it('lecture : sections, puces sur plusieurs lignes, gras, code, liens, fin au « --- »', () => {
    const log = parseChangelog(
      [
        '# Card Manager v9.9.9',
        'Short intro.',
        '',
        '### Added',
        '',
        '- **Bold** thing with `code`',
        '  continued here',
        '- See [the docs](https://example.com/docs) and [bad](javascript:alert(1))',
        '',
        '### Fixed',
        '* A bug',
        '',
        '---',
        '## Installation',
        '- not a change',
      ].join('\n')
    )
    expect(log.intro).toEqual([[{ text: 'Short intro.' }]])
    expect(log.sections.map((s) => [s.key, s.title, s.items.length])).toEqual([
      ['added', 'Added', 2],
      ['fixed', 'Fixed', 1],
    ])
    expect(log.sections[0]!.items[0]).toEqual([
      { text: 'Bold', bold: true },
      { text: ' thing with ' },
      { text: 'code', code: true },
      { text: ' continued here' },
    ])
    expect(log.sections[0]!.items[1]).toContainEqual({ text: 'the docs', href: 'https://example.com/docs' })
    // lien non http(s) : laissé en texte
    expect(log.sections[0]!.items[1]!.some((p) => p.href?.startsWith('javascript'))).toBe(false)
    expect(parseInline('plain')).toEqual([{ text: 'plain' }])
  })
})

describe('mises à jour', () => {
  const release = (tag: string, extra: object = {}) => ({
    tag_name: tag,
    html_url: `https://github.com/Vagharlix/card-manager/releases/tag/${tag}`,
    body: '### Added\n\n- Something\n\n---\n\n## Installation',
    published_at: '2026-12-01T10:00:00Z',
    ...extra,
  })

  it('version stable : la dernière release publiée ; plus récente = disponible', async () => {
    const urls: string[] = []
    const fetchJson = async (url: string) => {
      urls.push(url)
      return release('v1.2.0')
    }
    const r = await about.checkForUpdate('1.0.0', fetchJson)
    expect(urls).toEqual(['https://api.github.com/repos/Vagharlix/card-manager/releases/latest'])
    expect(r).toMatchObject({ available: true, latest: { version: '1.2.0' } })
    expect(parseChangelog(r.latest!.notes).sections.map((s) => s.key)).toEqual(['added'])
    expect((await about.checkForUpdate('1.2.0', fetchJson)).available).toBe(false)
    expect((await about.checkForUpdate('1.3.0', fetchJson)).available).toBe(false)
  })

  it('pré-version installée : les pré-versions comptent ; brouillons ignorés', async () => {
    const fetchJson = async (url: string) => {
      expect(url).toContain('/releases?per_page=20')
      return [release('v1.1.0-beta.1'), release('v1.1.0-beta.3', { prerelease: true }), release('v2.0.0', { draft: true })]
    }
    const r = await about.checkForUpdate('1.1.0-beta.2', fetchJson)
    expect(r).toMatchObject({ available: true, latest: { version: '1.1.0-beta.3' } })
  })

  it('erreur de GitHub : remontée (message affiché)', async () => {
    await expect(
      about.checkForUpdate('1.0.0', async () => {
        throw new Error('GitHub answered 403')
      })
    ).rejects.toThrow('403')
  })
})

describe('« What\'s new » après une mise à jour', () => {
  it('règle : nouvelle version vue → oui ; 1re installation → non ; mise à jour depuis avant cet écran → oui', () => {
    expect(about.shouldShowWhatsNew('0.3.3', '1.0.0', true)).toBe(true)
    expect(about.shouldShowWhatsNew('1.0.0', '1.0.0', true)).toBe(false)
    expect(about.shouldShowWhatsNew('1.1.0', '1.0.0', true)).toBe(false) // retour en arrière
    expect(about.shouldShowWhatsNew(null, '1.0.0', false)).toBe(false)
    expect(about.shouldShowWhatsNew(null, '1.0.0', true)).toBe(true)
  })

  it('version vue gardée sur l’appareil (jamais synchronisée) ; données existantes détectées', async () => {
    expect(await settings.getLastSeenVersion()).toBeNull()
    await settings.setLastSeenVersion('1.0.0')
    settings.invalidateSettingsCache()
    expect(await settings.getLastSeenVersion()).toBe('1.0.0')
    expect(await settings.hasUserData()).toBe(false)
    createSeeder(dbs).owned('46986414', 1)
    expect(await settings.hasUserData()).toBe(true)
    const { SYNC_TABLES } = await import('~/services/userSync/tables')
    const table = SYNC_TABLES.find((t) => t.name === 'settings')!
    expect(table.include!({ key: 'last_seen_version', value: '1.0.0' } as never)).toBe(false)
    expect(table.include!({ key: 'price_currency', value: 'eur' } as never)).toBe(true)
  })
})

describe('licences', () => {
  it('chaque dépendance livrée est listée (relancer node scripts/licenses.mjs après un ajout)', () => {
    const list = JSON.parse(read('app/app/data/licenses.json')).packages as {
      name: string
      kind: string
      license: string
      version: string | null
    }[]
    const npm = Object.keys(JSON.parse(read('app/package.json')).dependencies)
    for (const name of npm) expect(list.some((p) => p.kind === 'npm' && p.name === name), name).toBe(true)
    // [dependencies] et dépendances par plateforme de Cargo.toml, hors plugins locaux (path = …)
    const cargo = read('src-tauri/Cargo.toml')
    const blocks = cargo
      .split(/^\[/m)
      .filter((b) => b.startsWith('dependencies]') || /^target\..*\.dependencies\]/.test(b))
    const crates = blocks
      .flatMap((b) => [...b.matchAll(/^([a-z0-9_-]+)\s*=\s*(.+)$/gm)])
      .filter(([, , spec]) => !/path\s*=/.test(spec!))
      .map(([, name]) => name!)
    expect(crates.length).toBeGreaterThan(5)
    for (const name of crates) expect(list.some((p) => p.kind === 'crate' && p.name === name), name).toBe(true)
    expect(list.every((p) => p.license && p.license !== 'Unknown' && p.version)).toBe(true)
  })
})
