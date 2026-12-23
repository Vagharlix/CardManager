# AGENTS.md

These instructions apply to the entire repository.

CardManager is a trading card collection manager for Yu-Gi-Oh!, Magic: The Gathering, Riftbound, Disney Lorcana and Pokémon TCG, on desktop (Linux, Windows, macOS) and Android: Tauri v2 (Rust), a Nuxt 4 single-page app in `app/`, Nuxt UI v4, Tailwind v4 and SQLite through `tauri-plugin-sql`. The owner decides, reviews and merges.

## Working agreement

- Never edit `README.md` (the repository root README) unless the owner explicitly asks for that change. Leave it out of every other pull request, including docs updates and releases; describe user-visible changes in the release notes or `docs/` instead.
- Deliver every repository change through a pull request into `dev` from a dedicated `claude/*` branch, created from an up-to-date `origin/dev`, never from `main`. Never push changes directly to `dev`. `main` always holds the code of the last published version: only the *Release* workflow moves it; never push to it or open a pull request against it. Do not stop at a local commit or branch: push it and open the pull request as a draft.
- Merge only when the owner explicitly says so ("fusionne"), and only once the merge gate below is met.
- Keep each pull request to one coherent outcome that can be understood, tested, and reviewed independently. When a piece of work needs several pull requests, each one says in which order to merge them.
- Commit frequently in small, coherent units with conventional messages (`feat`, `fix`, `chore`, `docs`, `ci`, `style`, `refactor`, `test`, `perf`). Prefer a failing focused contract test followed promptly by its implementation commit when test-first work is practical.
- Prefer the smallest straightforward change that satisfies the request and fits the existing architecture.
- Prefer established, maintained libraries for standard functionality over implementing it from scratch; check existing dependencies first and keep custom code focused on application-specific integration.
- Do not mix requested work with drive-by refactors, renames, formatting churn, dependency updates, or unrelated cleanup.
- Deduplicate an invariant or algorithm when two places genuinely need the same behavior; do not introduce a framework for a one-off.
- Read `CONTRIBUTING.md` and the relevant architecture, feature or test documentation before changing an unfamiliar area, including the [known pitfalls](docs/architecture.md#known-pitfalls).
- Propose a large behavior or architecture change to the owner (message or issue) and wait for approval before writing it. Record the owner's decisions in `docs/decisions/`, dated, with the options rejected; do not reopen one without new evidence.
- Update the documentation a change affects in the same pull request: `docs/`, the test READMEs, `CONTRIBUTING.md`, and `docs/releases/unreleased.md` for a user-visible change.
- Never commit secrets: the Android signing key and the Google client secrets live only in the repository's GitHub secrets.
- Never write the owner's name or other personal details (email address, real names) anywhere: files, code comments, test data, commit messages, issues, pull requests, release notes. Say "the owner"; in tests use neutral placeholders (`Zoé`, `player@example.com`). Before pushing, check the diff and the pull request text, and never quote the name in a command or a report shown there.
- Languages: reply to the owner in French. The app's interface is in English, with its vocabulary: *storage*, *unsorted*, *store*, *for trade*, *copy*, *binder*, *bulk box*, *1st edition*. Documentation, templates and release notes are in English; code comments stay in French.

## Scope, tests, and guards

- Implement the requested behavior rather than hypothetical adjacent requirements.
- Before building a feature request, check whether an existing feature already achieves it: a setting, a search filter or sort, multi-select, the CSV export, backups or sharing. If it can, do not build it; answer with how to do it instead.
- Do not add speculative abstractions, fallbacks, compatibility layers, validation, resource limits, or safety guards. A new guard should address an explicit requirement, a reproducible failure, or a documented invariant, and its reason should be clear in the pull request.
- Backup files, share codes and CSV exports are user-selected inputs. Do not invent fixed limits for file size, card counts or quantities. Preserve the existing format and version checks (`BackupError('NEWER')`, `ShareCodeError`, `SyncError('REMOTE_NEWER')`).
- Do not add broad or extensive test coverage by default. Add a focused regression test when behavior changes or a bug needs to stay fixed; do not duplicate coverage already provided by a suitable suite.
- Avoid adding test-only dependencies or expanding fixtures unless the changed behavior genuinely needs them.
- End-to-end tests target `id`s, `data-*` attributes and ARIA roles, never interface text. Add a new or changed scenario before its implementation, with a fixed name and its planned assertions, so a path that never runs cannot look like a passing suite.
- Never skip, disable or quarantine a test to get a green run. A timeout too short for the CI runner is lengthened; the code is not "fixed" for it.

## Accessibility

- Changes to colour, contrast, focus or keyboard navigation, screen-reader semantics (roles, ARIA labels), motion, or font sizing affect accessibility.
- Open an accessibility-affecting change with the `accessibility` label and screenshots of both themes (light and dark), on desktop and phone widths when both change.

## Multi-game contract

- Everything that is not a rule of one game is shared by all games: a feature exists for every game or for none. What belongs to one game lives in its folder (`app/app/games/<game>/`) and goes through its module. Nothing specific to Yu-Gi-Oh! lives outside its files (`multiGame.test.ts` guards this).
- Each game's contract is its document: [Yu-Gi-Oh!](docs/yu-gi-oh.md), [Magic](docs/magic.md), [Riftbound](docs/riftbound.md), [Lorcana](docs/lorcana.md), [Pokémon](docs/pokemon.md). The shared features have theirs: [card data updates](docs/card-data-updates.md), [prices](docs/prices.md), [scan](docs/scan.md), [sharing](docs/sharing.md), [device sync](docs/sync.md), [backups](docs/backup-format.md). Extending a contract needs the owner's approval.
- Card ids stay stable across card data updates: the collection, decks, storage and shares reference them. A source that changes its ids needs a migration of the references in `user.db`.
- Magic, Riftbound, Lorcana and Pokémon store one card per printing; the logical card (`card_meta.root`) carries deck limits, collection grouping and share matching.
- Keep trust rules in one place, in Rust: allowed URLs and image addresses in `card_sources.rs`, safe file names and paths in `cache_store.rs` (`is_safe_name`, `parse_image_path`), Google hosts in `google.rs`. Never put a full URL taken from card data in `<img src>` or a request; send a hint that Rust validates and completes.
- Respect each data source's terms: the project's User-Agent without personal data, at most one RiftHunt catalogue download a day, pauses between pages, retries on 429 and 50x.
- Prices are shown in the chosen currency and never converted.

## Transaction boundaries

- Every SQLite query goes through `useDatabase()`: queries are serialized per database and each database uses exactly one connection (`db_single_connection`, see [the database-locked analysis](docs/history/DATABASE-LOCKED-RCA.md)). Never call `Database.load` directly. A `user.db` write outside `useDatabase()` also escapes the write counter that the device sync relies on.
- `cardDataQueue` owns heavy card-database writes (updates, full price refreshes): one at a time, never during an import of the same game. Per-card price writes stay outside the queue.
- An import or update is one transaction: data, logical cards, full-text index and `sync_meta` commit together; on failure, `ROLLBACK` leaves the previous database intact and readable throughout. Follow-up work (image hints sent to Rust, notifications) runs after the `COMMIT`.
- Device sync merges and backup imports go through `repairTables`, take a restore point (`sync_state.backup`), then apply in one transaction. Publishing is conditional (ETag, `If-Match`): a refused write is merged again, never overwritten.
- Keep what depends on a removal in the same operation: `removeCard` detaches the entry from its storage before the soft delete (never a direct `UPDATE … deleted_at`); removing a storage or a deck removes its links.
- Never put `PRAGMA journal_mode` or `foreign_keys` in a migration: the plugin wraps each migration in a transaction and SQLite refuses WAL there. Never edit an applied migration (its checksum is verified); write a new one. A `user/` migration bumps `USER_SCHEMA_VERSION`.

## Registries

The games, the editions of a game and the settings each have one registry: `services/game/modules/index.ts`, `GameModule.cardData.editions`, and `services/settings.ts` with the seeds of migration `user/002`.

- Add an entry and its default together; do not introduce a parallel key, a separate save path or a second registry. Settings are written through `useSettings`.
- Say for each setting whether it is synced (`SYNC_TABLES`) and backed up. A stored value that is not valid falls back to the default without throwing.
- Hiding a feature (a hidden game, a disabled edition) keeps its data.
- Removing an option means deleting its entry, its default and its gate; do not keep dead settings.

## Repository map

- `app/app/` is the front end's source (note the double `app/`): `pages/`, `components/`, `composables/` (`useDatabase.ts`), `games/<game>/` (everything one game owns: definition, module, card, deck, search, scan, import and sync, filters), `services/` (shared services, the registries `game/index.ts` and `game/modules/index.ts`, the shared `card/`, `search/`, `deck/`, `scan/` layers), `utils/`, `plugins/test-reset.client.ts` (test hooks). [docs/architecture.md](docs/architecture.md) maps it.
- `app/test/unit/` holds the Vitest suites on an in-memory SQLite built from the real migrations; [its README](app/test/README.md) says what each proves.
- `src-tauri/` holds the Rust side: commands, the image cache and its `cardimg` protocol, bulk downloads, the one-connection pool, Google sign-in, `migrations/` (`user/` and one folder per game), and the local Android plugins in `plugins/`.
- `e2e/` holds the WebdriverIO suite on the real app (npm, not pnpm), with tools outside the suite in `perf/` and `screens/`; [its README](e2e/README.md) says what each scenario proves.
- Generated files change only with their source or through their script: `e2e/fixtures/cards-ygo.test.db` (`build-fixture.sh`), `app/app/data/licenses.json` (`scripts/licenses.mjs`), `src-tauri/icons/` (`pnpm tauri icon`), `docs/assets/*.jpg` (`e2e/screens/readme.spec.ts`), `src-tauri/plugins/*/android/gradle.lockfile` (*Release* workflow, *Gradle lockfiles*), lockfiles.
- Component files are PascalCase (`CardDetail.vue`, `DeckBoard.vue`), each game's filter panel `games/<game>/SearchFilters.vue`; pages and layouts stay lowercase (Nuxt routes).

## Validation

Run the narrowest existing checks that exercise the change; `CONTRIBUTING.md` lists the commands.

- Documentation-only changes: inspect the rendered Markdown, links, and final diff; code tests are not required.
- Install with `pnpm install` at the root (one workspace with `app/`) and `npm ci` in `e2e/`.
- Every code change: `lint` at the root (ESLint: undeclared names, unused bindings, redeclarations; tests, end-to-end specs and scripts included).
- Front-end changes, tests included: `typecheck` (0 errors, unused locals and parameters included; Nuxt enables `noUncheckedIndexedAccess`, so `rows[0]` is `T | undefined`), `knip` (0 unused files, exports or dependencies; a symbol used only in its own file is not exported), `test:unit`.
- Database or migration changes: the front-end checks and a start on a blank database. A new card database is registered in `src-tauri/src/lib.rs`, `createTestDatabases`, `e2e/wdio.conf.ts` and the `multiGame.test.ts` guard; regenerate the fixture when `ygo/001` changes.
- Rust changes: `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --lib`.
- Screens or flows covered by end-to-end tests: the affected spec, then the whole suite on the `CardManager` cloud environment, otherwise the pull request's CI.
- Data source changes (import, update, prices): the game's unit tests and its live test against the real catalogue (`*_LIVE=1`, `MTG_GZ`).
- Scan changes: `scan`, `scanScripts` and the game's tests, the `scan` scenario; on a phone when possible, otherwise say it was not checked.
- New dependency: `node scripts/licenses.mjs` (`about.test.ts` fails otherwise). Tauri and its plugins move together, crate and npm package aligned.

Do not claim a check that was not run. Report each command and its exact outcome in the pull request, and each relevant check that did not run with the reason.

## Diagnostics coverage

- When a feature, setting, data source or the scanner changes, keep what diagnoses it current: the scan diagnostics (`#scan-debug`: camera, frames, OCR time, text read, result), the version and channel in About (`#about-version`), the card data report (`CardDataReport`) and local versions in Settings, and the raw sync error when it is not an expected one (`syncErrorMessage`).
- Keep each diagnostic independent, so one that fails leaves the others readable.
- Never put tokens, secrets, email addresses or collection content in a log, an error message, a diagnostic or a request to a third-party service.

## Performance

- Benchmark changes that may affect runtime speed using representative inputs and the production path: `perf.test.ts` (5,000 cards, duration and query count), `e2e/perf/perf.spec.ts` (2,000 cards in the real app), real catalogues for imports. Compare before and after under the same conditions. Documentation-only changes do not need benchmarks.
- Prioritize speed issues introduced or worsened by the change. Fix measured in-scope regressions before merging, then repeat the benchmark and relevant correctness tests; do not stop at reporting the slowdown.
- Prefer small fixes for demonstrated unnecessary work. Preserve correctness, transaction boundaries, and complete results; do not hide performance problems with arbitrary product caps or expand the task into speculative optimization. Keep one query per batch, never one per card; virtualized grids with plain props per card; images through `cardImageUrl` (the `cardimg` protocol), never a Rust call per thumbnail.
- Record the benchmark command or reproducible setup, compared revisions, input size, environment (a container renders in software under xvfb: pessimistic), repeated-sample results, and limitations in the pull request. Distinguish targeted timings from end-to-end latency, including work deferred outside the measured interval; do not claim a speedup from a single noisy run.

## Reviewable pull requests

Before opening the pull request:

- Perform a simplification pass over the complete diff (`/simplify`). Look for code that can be removed or replaced by existing helpers, services, transaction paths and Nuxt UI components. Apply worthwhile reuse when semantics, ownership, lifetime, and trust boundaries match; do not force reuse across genuinely different boundaries. Summarize the result in the pull request.
- Self-review `git diff --check` and the complete branch diff against its base, and run `/code-review` for bugs.
- Remove accidental generated files, fixture output, debug logging, and unrelated edits.
- Use a clear conventional title and a body following `.github/PULL_REQUEST_TEMPLATE.md`: the problem, the chosen behavior, the important implementation details, and the validation performed.
- Include screenshots for visible UI changes and call out intentional generated updates (fixture, `licenses.json`, icons, screenshots, lockfiles).

Before merging a pull request:

- Require successful completed CI checks (`checks`, `rust`, `e2e`) and a clean merge state for the exact head SHA.
- Fix every substantive review finding and resolve every review thread.
- Query SonarQube Cloud directly for the pull request and require zero unresolved issues, zero security hotspots, and zero new-code duplication. A green quality-gate check alone is insufficient when it still reports issues.
- Re-run the gate after every follow-up commit, including documentation-only fixes, then squash-merge through GitHub and start again from an up-to-date `dev`.
- After the merge, nothing of the pull request stays open: GitHub closes it and deletes its head branch (the repository's *Automatically delete head branches* setting). A pull request whose content reached `dev` through another one is closed with a comment naming that one.

Cloud sessions run the whole suite, end-to-end tests included, only on the `CardManager` environment; on the Default environment, rely on the pull request's CI. WebKitWebDriver ignores `browser.keys` and native clicks: use the helpers of `e2e/specs/helpers.ts`.
