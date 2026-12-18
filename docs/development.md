# Development

## Project layout

```
CardManager/
├── app/                   Nuxt 4 front end (SPA), Nuxt UI, Tailwind
│   ├── app/               the actual source: pages, components, composables, services
│   │   └── services/      collection, storage, decks, prices, sharing, backup, sync,
│   │                      and one module per game (search, card detail, deck rules, scan,
│   │                      card data import) under game/, search/, deck/, scan/, card/
│   └── test/unit/         Vitest tests on an in-memory SQLite built from the real migrations
├── src-tauri/             Tauri v2 (Rust): SQLite migrations, card image cache and
│   │                      protocol, bulk card data downloads, Google sign-in
│   ├── migrations/        user/ (collection, storage, decks, settings) and one folder per game
│   ├── plugins/           local Android plugins: card scanner (ML Kit), safe area, Google sign-in
│   └── icons/source/      app icon sources (SVG) and the tauri icon manifest
├── e2e/                   WebdriverIO tests on the real app (tauri-driver)
│   ├── specs/             the 24 end-to-end tests
│   └── screens/           screenshot tools (README, phone layouts, devices)
├── scripts/               licenses list, Android signing key, README prices
├── docs/                  architecture, games, testing, decisions, roadmap, incident history (in French)
├── .claude/               Claude Code session hook and skills (release, add-game)
└── .github/               workflows (checks, e2e, release), PR and issue templates, Dependabot
```

Detailed notes (in French):

- [`CLAUDE.md`](../CLAUDE.md): working rules (pull requests, scope, transactions, validation, pitfalls);
- [`architecture.md`](architecture.md): repository map, databases, game modules, shared features, scan, sync, mobile, performance, CI, releases;
- [`games/`](games/): data source, card database, import, search, deck rules and scan of each game;
- [`testing.md`](testing.md): what each test suite proves, test hooks, E2E conventions;
- [`decisions.md`](decisions.md), [`roadmap.md`](roadmap.md), [`history/`](history/).

## Requirements

- Rust (stable) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) (on Linux: `webkit2gtk-4.1`).
- Node.js 22 or newer and pnpm 9.
- For Android: JDK 17, the Android SDK and NDK.

## Run

```bash
pnpm install --ignore-workspace                 # root: Tauri CLI
cd app && pnpm install --ignore-workspace       # front end
cd .. && pnpm dev                               # desktop app (Nuxt + tauri dev)
pnpm dev:mobile                                 # Android device over USB
```

Development databases are separate from the released app's (`*.dev.db` in `~/.config/com.card-manager.app/` on Linux).

## Test

```bash
cd app && pnpm --ignore-workspace typecheck     # vue-tsc, must stay at 0 errors (unused locals included)
cd app && pnpm --ignore-workspace knip          # unused files, exports and dependencies
cd app && pnpm --ignore-workspace test:unit     # Vitest
cd e2e && npm ci && xvfb-run -a npm test        # builds the app in test mode, then runs the E2E tests
rustc --edition 2021 --test src-tauri/src/cache_store.rs -o /tmp/t && /tmp/t   # Rust modules without Tauri
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd src-tauri && cargo test --lib                 # Rust tests that need the whole crate (system libraries)
```

GitHub Actions runs `checks` (typecheck, knip, unit tests, Rust format; clippy and Rust tests) and `e2e` on every pull request and push to `dev`. Dependabot proposes grouped dependency updates every month (Tauri and its plugins are updated by hand, together).

## Releases

The `release` skill (`.claude/skills/release/`) walks through these steps.

1. Bump `version` in `src-tauri/tauri.conf.json`.
2. Write the notes of the new version in `.github/release-notes.md` (sections `### Added`, `### Changed`, `### Fixed`, one line per change). The same text is shown in the app after the update.
3. Merge into `dev`. The *Release* workflow sees the notes change, builds Linux, Windows, macOS and Android, signs the APK with the key stored in the repository secrets, and publishes `Card-Manager-v<version>-…` files in a GitHub Release tagged `v<version>`. A version that is already released is skipped.

A pushed `v*` tag, or a manual run from the Actions tab, publishes a release the same way (a `-beta.N` version is a pre-release).

## App icon

The sources are in `src-tauri/icons/source/`: `icon.svg` (desktop), `android-fg.svg` and `android-bg.svg` (Android adaptive icon), `android-mono.svg` (Android themed icon). To regenerate the icons:

```bash
pnpm tauri icon src-tauri/icons/source/icon.json -o /tmp/icons
```

then copy the desktop files from `/tmp/icons` to `src-tauri/icons/`. The release workflow generates the Android icons the same way.

## README screenshots

`e2e/screens/readme.spec.ts` drives the real app with real cards (the E2E card fixture and the sample of each game used by the tests) and saves the screenshots of the README:

```bash
python3 scripts/readme-prices.py /tmp/prices.json     # today's prices from YGOPRODeck and Scryfall
cd e2e && GDK_SCALE=2 README_PRICES=/tmp/prices.json SCREENS_DIR=/tmp/readme \
  xvfb-run -a -s "-screen 0 3000x2600x24" npx wdio run ./wdio.conf.ts --spec ./screens/readme.spec.ts
```

The images in `docs/assets/` are these screenshots, resized and saved as JPEG.

## Data

- `user.db`: collection, storage, decks, settings. Exported as JSON by *Settings → Backup*, and synced between devices through a single file in the hidden app folder of the user's Google Drive.
- One card database per game (`cards-ygo.db`, `cards-mtg.db`, …), downloaded and updated in the background from YGOPRODeck, Scryfall, RiftHunt, Lorcast and TCGdex. Card images are cached on disk, with a size limit set in *Settings → Storage*.
