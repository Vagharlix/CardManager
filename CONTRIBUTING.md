# Contributing to CardManager

Thank you for considering a contribution. This guide explains how to set up a development checkout, run the checks, and submit a change.

## Before you start

- Open an issue before a large behaviour or architecture change and wait for the owner's agreement.
- Keep each pull request to one coherent outcome. Do not mix it with unrelated refactors, renames, formatting or dependency updates.
- The owner may decline a change that does not fit the project, even a working one.
- [AGENTS.md](AGENTS.md) holds the working rules (scope, tests, transactions, validation, reviewable pull requests). [docs/architecture.md](docs/architecture.md) maps the code; each feature and game has its own document in [docs/](docs/).

## Set up a development checkout

Requirements:

- Rust (stable) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) (on Linux: `webkit2gtk-4.1`).
- Node.js 22 or newer (`node:sqlite` for the unit tests) and pnpm 9.
- For Android: JDK 17, the Android SDK and NDK.

```bash
pnpm install                                    # one workspace: root (Tauri CLI) and app/ (front end)
pnpm dev                                        # desktop app (Nuxt + tauri dev)
pnpm dev:mobile                                 # Android device over USB
```

The root and `app/` form one pnpm workspace (`pnpm-workspace.yaml`, one `pnpm-lock.yaml` at the root). `e2e/` uses npm.

Development databases are separate from the released app's: `*.dev.db` in `~/.config/com.card-manager.app/` on Linux. To start from a blank database, close the app and delete `user.dev.db*` (and `cards-<game>.dev.db*` for a card database). If port 3000 is busy: `lsof -ti:3000 | xargs kill -9`.

## Run the checks

These are the commands CI runs; [app/test/README.md](app/test/README.md) and [e2e/README.md](e2e/README.md) say what each suite proves.

```bash
pnpm lint                                       # ESLint at the root: undeclared names, unused bindings, redeclarations
cd app && pnpm typecheck                        # vue-tsc on the app and its tests, 0 errors (unused locals and parameters included)
cd app && pnpm knip                             # unused files, exports and dependencies, 0
cd app && pnpm test:unit                        # Vitest
cd app && pnpm generate                         # front-end build alone
```

```bash
cd src-tauri && cargo fmt --check               # and in each src-tauri/plugins/*/
cd src-tauri && cargo clippy --all-targets -- -D warnings
cd src-tauri && cargo test --lib                # needs the Tauri system libraries
rustc --edition 2021 --test src-tauri/src/card_sources.rs -o /tmp/t && /tmp/t   # std-only modules (also cache_store.rs, oauth_loopback.rs)
```

End-to-end tests build the app in test mode, then run the suite (~5 minutes on Linux with `webkit2gtk-driver`, `xvfb` and `tauri-driver`):

```bash
cd e2e && npm ci && xvfb-run -a npm test
cd e2e && npx wdio run ./wdio.conf.ts --spec ./specs/deck-range.spec.ts   # one scenario
```

Tests against the real catalogues (network):

```bash
cd app && MTG_GZ=/path/default-cards.jsonl.gz npx vitest run test/unit/mtgFullImport.test.ts
cd app && RB_LIVE=1 npx vitest run test/unit/riftboundLive.test.ts
cd app && LOR_LIVE=1 npx vitest run test/unit/lorcanaLive.test.ts
cd app && PKM_LIVE=1 npx vitest run test/unit/pokemonLive.test.ts --reporter=verbose
```

Performance measurements:

```bash
cd app && npx vitest run test/unit/perf.test.ts --reporter=verbose          # 5,000 cards, duration and query count
cd e2e && xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./perf/perf.spec.ts # 2,000 cards in the real app
```

Generated files change only with their source or through their script:

```bash
./e2e/fixtures/build-fixture.sh                 # Yu-Gi-Oh! fixture, after a new sync or a change to migration ygo/001
node scripts/licenses.mjs                       # app/app/data/licenses.json, after adding a dependency
```

GitHub Actions runs `checks` (lint, typecheck, knip, unit tests, Rust format), `rust` (clippy, Rust tests) and `e2e` on every pull request and push to `dev`; SonarQube Cloud analyses every pull request. Dependabot proposes grouped dependency updates every month; Tauri and its plugins are updated by hand, together (crate and npm package aligned).

The local Android plugins lock their Gradle dependencies (`src-tauri/plugins/*/android/gradle.lockfile`). After updating Tauri or a plugin's Android dependency, regenerate them from the *Release* workflow ([docs/architecture.md](docs/architecture.md#release-pipeline)).

## Pull requests

- Branch from `dev` and open the pull request against `dev`: `main` holds the last published version and only the *Release* workflow moves it. Check the target branch when opening it by hand, since GitHub proposes the default branch. Use a conventional title (`feat`, `fix`, `chore`, `docs`, `ci`, `style`, `refactor`, `test`, `perf`).
- Fill in [the template](.github/PULL_REQUEST_TEMPLATE.md): the problem and the change, the benefit, the scope and trade-offs, and the validation, with each command and its exact result, and what did not run and why.
- Include screenshots of visible changes (light and dark themes; desktop and phone when both change). An accessibility-affecting change carries the `accessibility` label.
- Update the documentation the change affects in the same pull request, and add a line to `docs/releases/unreleased.md` for a user-visible change.
- The README changes only when the owner asks.

## Releases

The `release` skill (`.claude/skills/release/`) walks through these steps.

1. Bump `version` in `src-tauri/tauri.conf.json`.
2. Rename `docs/releases/unreleased.md` to `docs/releases/<version>.md`, complete it (`### Added`, `### Changed`, `### Fixed`, one line per change) and start a new empty `unreleased.md`. The same text is shown in the app after the update.
3. Merge into `dev`. The *Release* workflow sees the new notes, builds Linux, Windows, macOS and Android, signs the APK with the key stored in the repository secrets, and publishes `Card-Manager-v<version>-…` files in a GitHub Release tagged `v<version>`. A version already released is skipped.

A pushed `v*` tag, or a manual run from the Actions tab, publishes a release the same way (a `-beta.N` version is a pre-release). The pipeline is described in [docs/architecture.md](docs/architecture.md#release-pipeline).

## App icon

The sources are in `src-tauri/icons/source/`: `icon.svg` (desktop), `android-fg.svg` and `android-bg.svg` (Android adaptive icon), `android-mono.svg` (Android themed icon). To regenerate the icons:

```bash
pnpm tauri icon src-tauri/icons/source/icon.json -o /tmp/icons
```

then copy the desktop files from `/tmp/icons` to `src-tauri/icons/`. The release workflow generates the Android icons the same way.

## README screenshots

`e2e/screens/readme.spec.ts` drives the real app with real cards (the end-to-end fixture and each game's test sample) and saves the README screenshots:

```bash
python3 scripts/readme-prices.py > /tmp/prices.json   # today's prices from YGOPRODeck and Scryfall
cd e2e && GDK_SCALE=2 README_PRICES=/tmp/prices.json SCREENS_DIR=/tmp/readme \
  xvfb-run -a -s "-screen 0 3000x2600x24" npx wdio run ./wdio.conf.ts --spec ./screens/readme.spec.ts
```

The images in `docs/assets/` are these screenshots, resized and saved as JPEG.

## Reporting bugs

Open an issue and fill in every section of the template: the problem, the debug log (app version from Settings → About, device and system, the game; for a scan problem, the scan diagnostics from the bug button on the scan screen), why it is a problem, and the ideal solution. An issue with a missing or empty section is closed automatically; fill it in and reopen it. Never include tokens, email addresses or your collection.
