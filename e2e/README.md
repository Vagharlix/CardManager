# End-to-end tests

This page is an index: each scenario in `specs/` with what it proves, plus the conventions and workarounds the code does not explain. The suite drives the real app (a test build) through WebdriverIO, `tauri-driver` and WebKitWebDriver. The commands are in [CONTRIBUTING.md](../CONTRIBUTING.md#run-the-checks).

## Environment

- npm, not pnpm (`npm ci`, `package-lock.json`). The root dependencies (the `tauri` CLI) must be installed too.
- wdio's `onPrepare` runs `nuxt generate` and `tauri build --no-bundle` in test mode (`VITE_TEST_MODE=true`), so the app uses `*.test.db` databases, copies `fixtures/cards-ygo.test.db` and exposes test hooks. It sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` (2.5× faster without a GPU).
- The window is 1000×700, so scenarios see the desktop layout unless they resize it.
- On Linux run under `xvfb-run -a`. The cloud environment `CardManager` has every dependency; the Default environment cannot run the suite, so rely on the pull request's CI.
- `free(): corrupted unsorted chunks` when the app closes is harmless.

## Test hooks

`app/app/plugins/test-reset.client.ts`, active only when `VITE_TEST_MODE === 'true'`:

- `window.__resetTestDb()` empties the user tables (except `_sqlx_migrations`).
- `window.__seedOwned(cardId, qty, game = 'ygo')` inserts one `collection` row for an exact `card_id` (reads `PRAGMA table_info(collection)` to fill the columns that exist).
- `window.__seedRarities(setCode, rarities)` fills `printing_rarities` for a code (the fixture has none).
- `window.__seedPrices(game, rows)` writes prices like a source, marks `prices_at` and bumps `pricesVersion` (README screenshots).
- `window.__seedMtg(objects)`, `__seedRiftbound(sample)`, `__seedLorcana(sample)`, `__seedPokemon({ sets, cards, asia? })` run the real importers on the unit-test samples, without network.
- `window.__txProbe` (concurrent queries, then a backup export and re-import) and `window.__dbConnectionProbe(n)` (`{ switches, error, left }`, see the [database-locked RCA](../docs/history/DATABASE-LOCKED-RCA.md)).
- On `/scan`, `window.__scanFeed(lines, zoneLines?)` feeds the real scan pipeline without camera or ML Kit.
- `app.vue` skips the card data update in test mode; the *Which game?* window and *What's new* never appear; `localStorage.__forceAndroid` / `__forceTouch` = `'1'` and `window.__testSegments` fake a platform.

## Scenarios

The suite proves what the unit tests cannot see: the real app starting, the Rust commands, the database connections and transactions in the WebView, and one path per main screen wired end to end. A rule of a game, a filter, a sort or a service's edge case belongs in the unit suites ([app/test/README.md](../app/test/README.md)); do not add a scenario that repeats one.

1. `smoke`: header and navigation.
2. `collection-add`: `/search` → Dark Magician → `#card-detail` → `#btn-quick-add` → `data-owned-count >= 1`.
3. `container-assign`: add a card → `/collection` → deck box → *unsorted* (`__unranged__`) → `#btn-range-card` → picker → `#picker-confirm` → select again → `data-content-card-id` → `[data-unassign]` → `#unassign-confirm`.
4. `binder-slots`: a one-page binder → slot `[data-slot-page=0][data-slot-row=0][data-slot-col=0]` → picker → `data-slot-filled` / `data-slot-card-id` → `[data-slot-clear]`.
5. `deck-build`: `#deck-search-input` (300 ms debounce) → `.deck-search-result` → Main board `data-quantity=1` → menu `add` → 2 → `remove` × 2 → gone.
6. `deck-range`: create a deck → add the first result → read its `data-deck-card-id` → `__seedOwned(thatId)` → deck box → store (`USelect` combobox) → `data-plan-total >= 1` → confirm → the card is in the deck box.
7. `settings-storage`: `[data-section=storage]` → `#image-cache-size[data-cache-bytes]` numeric → `#image-cache-clear` → `0` (the Rust commands are registered).
8. `share`: `__seedOwned` → `/share` → `#share-owner-input` → `#share-generate-btn` → `[data-share-code]` (CMSHARE1) and `#share-qr[data-qr-frames]` → `[data-share-section=receive]` → `#share-import-input` → `#share-import-btn` → `#shared-view` `.shared-card[data-shared-qty][data-mine]` → `#shared-only-missing` → `#shared-delete-btn`.
9. `scan`: `__scanFeed` with `LOB-EN005` and `MP25-EN050` twice → `[data-scan-count]` / `[data-scan-entry]`; no duplicate while the card stays; a second copy after three empty frames; `[data-scan-undo]`; manual mode `#scan-auto-add` + `#scan-add-btn`; 1st edition read and toggled; rarity to choose when the code has several (`__seedRarities`); the printing code read again in its zone when the whole card does not give it (`zoneLines`, handled by the page).
10. `mobile`: 390×844 window (`browser.setWindowSize` after `waitForApp`): tab bar (`[data-tab]`, four outside Android, `data-active`), `[data-mobile-segment]` and creating a storage from the mobile list, `[data-mobile-back-all]`, card detail as a bottom panel and quick add, deck `[data-mobile-board]` (one zone at a time) and `[data-mobile-deck-add]` → search panel, share `[data-mobile-share-section]`, stacked settings (`[data-section-body]`).
11. `mtg`: `#game-picker` (`data-current-game`) → `__seedMtg` → search (one row per card, `[data-mtg-filters]`) → card detail `#card-printing-select` and add → collection → the game's deck zones (main and commander, no extra) → back to Yu-Gi-Oh!: one game switch through the interface, for every game.
12. `db-transaction`: concurrent queries, then a backup export and re-import (`__txProbe`): the transaction holds (it failed before `useDatabase` serialized queries).
13. `db-connection`: `__dbConnectionProbe(3000)`: 3,000 successive writes on the Lorcana database while three other databases work stay on the same connection (TEMP table), then a cancelled transaction of 1,000 writes leaves nothing. Without `db_pool.rs`: *database is locked*, the phone's error in v1.0.0.

## Conventions

- Scenarios target `id`s, `data-*` attributes and ARIA roles, **never interface text**. No `data-testid`: semantic kebab-case `id`s and `data-*` (inspired by github.com/Morgawr/kechimochi).
- A new or changed scenario is written before its implementation, with a fixed name and its planned assertions.
- **Own the exact card**: *Dark Magician* has several artworks and the order of results differs between `/search` and the deck's search, so the owned card was not the deck's card (`owned = 0`). A test that needs a precise collection owns the exact `card_id` through `__seedOwned` and never depends on search order.
- **`UDropdownMenu` and `USelect`** are targeted through the `#item` slot, where the app renders `:data-menu-action` / `:data-select-value`, with `:data-menu-trigger` / an `id` on the trigger. Teleported content (portal) is found with `document.querySelector`.
- **`USelect` (Nuxt UI 4) is a Reka combobox** (`<button role="combobox">` + teleported `reka-select-content-*`), not a native `<select>`: open the trigger, then click the teleported option with `data-select-value`.
- Never skip, disable or quarantine a scenario. A timeout too short for the CI runner is lengthened.

## WebKitWebDriver workarounds

Everything goes through `browser.execute` (helpers in `specs/helpers.ts`):

- `browser.keys` (Escape…) does not reach the WebView: close a panel with its ✕ button.
- `elementSendKeys` fails → `typeInto` (the `HTMLInputElement` **or** `HTMLTextAreaElement` prototype setter, going down into the Nuxt UI wrapper when needed, then `input` / `change` events).
- The Actions API fails → no native scroll or click. Native clicks are intercepted → `click` dispatches a pointer / mouse sequence. `opacity-0 group-hover` elements still take the JS click.

## Yu-Gi-Oh! fixture

`fixtures/cards-ygo.test.db` (~244 KB): **54 cards** (~20 classic names with their alternate artworks and aliases), 663 printings, **one Forbidden card** (Pot of Greed, passcode 55144522), FTS *Dark* = 20 results, no foreign-key violation. Regenerate it with `fixtures/build-fixture.sh` after a new sync or a change to migration `ygo/001` (selection by name, alternate arts and aliases included, whole lookups, FTS rebuilt, foreign keys checked, WAL flattened). `.gitignore` has the exception `!e2e/fixtures/cards-ygo.test.db`.

## Tools outside the suite

- `perf/perf.spec.ts`: performance measurement on 2,000 synthetic cards (see [architecture.md](../docs/architecture.md#performance)).
- `screens/mobile.spec.ts`, `screens/devices.spec.ts`: phone and device screenshots.
- `screens/readme.spec.ts`: README screenshots ([CONTRIBUTING.md](../CONTRIBUTING.md#readme-screenshots)).

They run with `--spec` and are not part of `npm test`.
