import { version as tauriVersion } from '../../../src-tauri/tauri.conf.json'

// ============================================================
// À PROPOS — version de l'appli (src-tauri/tauri.conf.json, lue à la
// construction), date de construction, journal des changements de cette
// version (docs/releases/<version>.md : le même texte que la release
// GitHub), vérification des mises à jour (dernière release publiée sur
// GitHub) et fenêtre « What's new » au 1er lancement d'une nouvelle version.
// ============================================================

declare const __BUILD_TIME__: string | undefined

export const APP_VERSION: string = tauriVersion
export const BUILD_TIME: string | null = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : null
const REPO = 'Vagharlix/CardManager'
export const REPO_URL = `https://github.com/${REPO}`
const RELEASES_URL = `${REPO_URL}/releases`
// notes de chaque version publiée (docs/releases/X.Y.Z.md) ; celles de cette
// version, vides tant qu'elle n'est pas publiée (texte brut, cf. utils/changelog)
const notesByFile = import.meta.glob<string>('../../../docs/releases/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export const RELEASE_NOTES: string = notesByFile[`../../../docs/releases/${APP_VERSION}.md`] ?? ''

interface ParsedVersion {
  core: [number, number, number]
  pre: (string | number)[] // 'beta.2' → ['beta', 2] ; vide = version finale
}

export function parseVersion(raw: string): ParsedVersion | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(raw.trim())
  if (!m) return null
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
  }
}

// ordre des versions (semver) : < 0 si a est plus ancienne que b ; une
// version finale passe devant ses pré-versions (1.0.0 > 1.0.0-beta.3)
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return x ? 1 : y ? -1 : 0
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i]! - y.core[i]!
  if (!x.pre.length || !y.pre.length) return (x.pre.length ? -1 : 0) - (y.pre.length ? -1 : 0)
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i]
    const q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    if (p === q) continue
    if (typeof p === 'number' && typeof q === 'number') return p - q
    if (typeof p === 'number') return -1
    if (typeof q === 'number') return 1
    return p < q ? -1 : 1
  }
  return 0
}

type Channel = 'Stable' | 'Beta' | 'Dev'

export function channelOf(version: string, dev = import.meta.env.DEV): Channel {
  if (dev) return 'Dev'
  return parseVersion(version)?.pre.length ? 'Beta' : 'Stable'
}

// « 30/11/2026 08:45 » (heure locale)
export function formatBuildTime(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// ── mises à jour (releases GitHub) ──────────────────────────

export interface ReleaseInfo {
  version: string // '1.1.0' (sans le « v »)
  url: string // page de la release (téléchargements)
  notes: string // texte de la release (journal + installation)
  publishedAt: string | null
}

interface GitHubRelease {
  tag_name?: string
  html_url?: string
  body?: string | null
  published_at?: string | null
  draft?: boolean
  prerelease?: boolean
}

type FetchJson = (url: string) => Promise<unknown>

const githubJson: FetchJson = async (url) => {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
  return res.json()
}

function toRelease(r: GitHubRelease): ReleaseInfo | null {
  if (!r.tag_name || r.draft || !parseVersion(r.tag_name)) return null
  return {
    version: r.tag_name.replace(/^v/, ''),
    url: r.html_url ?? `${RELEASES_URL}/tag/${r.tag_name}`,
    notes: r.body ?? '',
    publishedAt: r.published_at ?? null,
  }
}

// dernière release publiée ; pré-versions comprises si on en utilise une
async function latestRelease(
  opts: { prerelease?: boolean; fetchJson?: FetchJson } = {}
): Promise<ReleaseInfo | null> {
  const get = opts.fetchJson ?? githubJson
  if (!opts.prerelease) {
    return toRelease((await get(`https://api.github.com/repos/${REPO}/releases/latest`)) as GitHubRelease)
  }
  const list = ((await get(`https://api.github.com/repos/${REPO}/releases?per_page=20`)) ?? []) as GitHubRelease[]
  return (
    list
      .map(toRelease)
      .filter((r): r is ReleaseInfo => !!r)
      .sort((a, b) => compareVersions(b.version, a.version))[0] ?? null
  )
}

export async function checkForUpdate(
  current = APP_VERSION,
  fetchJson?: FetchJson
): Promise<{ available: boolean; latest: ReleaseInfo | null }> {
  const latest = await latestRelease({ prerelease: channelOf(current, false) === 'Beta', fetchJson })
  return { available: !!latest && compareVersions(latest.version, current) > 0, latest }
}

// ── « What's new » au 1er lancement d'une nouvelle version ──
// Pas à la 1re installation (rien de neuf pour quelqu'un qui découvre
// l'appli) : une installation sans version vue mais avec des données =
// mise à jour depuis une version d'avant cet écran.
export function shouldShowWhatsNew(lastSeen: string | null, current: string, hasData: boolean): boolean {
  if (lastSeen === null) return hasData
  return compareVersions(current, lastSeen) > 0
}
