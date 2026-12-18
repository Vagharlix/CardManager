#!/usr/bin/env node
// ============================================================
// Liste des licences des dépendances livrées avec l'appli (écran
// Réglages → About → Open source licenses) : dépendances directes du
// front (app/package.json, hors outils de développement) et de la crate
// Rust (src-tauri/Cargo.toml, hors plugins locaux).
// À relancer après l'ajout d'une dépendance (un test le vérifie) :
//   node scripts/licenses.mjs
// Prérequis : deps du front installées (app/node_modules), cargo.
// ============================================================

import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))

function repoUrl(raw) {
  const r = typeof raw === 'string' ? raw : raw?.url
  if (!r) return null
  let url = r.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://')
  if (/^github:/.test(url)) url = `https://github.com/${url.slice(7)}`
  if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`
  return /^https?:\/\//.test(url) ? url : null
}

const npm = Object.keys(read('app/package.json').dependencies ?? {}).map((name) => {
  const pkg = read(`app/node_modules/${name}/package.json`)
  return {
    name,
    version: pkg.version,
    license: typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'Unknown'),
    url: repoUrl(pkg.repository) ?? pkg.homepage ?? `https://www.npmjs.com/package/${name}`,
    kind: 'npm',
  }
})

// cargo et rustc de l'installation rustup (CARGO_HOME, ~/.cargo par défaut),
// par chemin absolu plutôt que cherchés dans le PATH
const cargoBin = (tool) =>
  join(
    process.env.CARGO_HOME ?? join(homedir(), '.cargo'),
    'bin',
    process.platform === 'win32' ? `${tool}.exe` : tool
  )
const meta = JSON.parse(
  execFileSync(
    cargoBin('cargo'),
    [
      'metadata',
      '--format-version',
      '1',
      // dépendances de la plateforme de construction seulement (pas de
      // téléchargement des crates propres à Android)
      '--filter-platform',
      execFileSync(cargoBin('rustc'), ['-vV'], { encoding: 'utf8' }).match(/host: (\S+)/)[1],
      '--manifest-path',
      join(ROOT, 'src-tauri/Cargo.toml'),
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }
  )
)
// crates d'une autre plateforme (ex. Android) : version tirée de Cargo.lock,
// licence du paquet npm du même plugin Tauri (même dépôt, même licence)
const lock = readFileSync(join(ROOT, 'src-tauri/Cargo.lock'), 'utf8')
const lockVersion = (name) =>
  new RegExp(`name = "${name}"\\nversion = "([^"]+)"`).exec(lock)?.[1] ?? null
const npmTwin = (crate) => npm.find((p) => p.name === `@tauri-apps/${crate.replace(/^tauri-/, '')}`)

const root = meta.packages.find((p) => p.name === 'card-manager')
const resolved = meta.resolve.nodes.find((n) => n.id === root.id)
const crates = root.dependencies
  .filter((d) => d.kind === null && d.source) // pas les dépendances de build ni les plugins locaux
  .map((d) => {
    const id = resolved.deps.find((x) => x.name === d.name.replace(/-/g, '_'))?.pkg
    const pkg = meta.packages.find((p) => p.id === id) ?? meta.packages.find((p) => p.name === d.name)
    const twin = pkg ? null : npmTwin(d.name)
    return {
      name: d.name,
      version: pkg?.version ?? lockVersion(d.name),
      license: pkg?.license ?? twin?.license ?? 'Unknown',
      url: pkg?.repository ?? twin?.url ?? `https://crates.io/crates/${d.name}`,
      kind: 'crate',
    }
  })

const byName = (a, b) => a.name.localeCompare(b.name)
const out = { packages: [...npm.sort(byName), ...crates.sort(byName)] }
writeFileSync(join(ROOT, 'app/app/data/licenses.json'), JSON.stringify(out, null, 2) + '\n')
console.log(`${npm.length} npm packages, ${crates.length} crates`)
