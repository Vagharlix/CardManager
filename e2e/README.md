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

1. `smoke`: header and navigation.
2. `collection-add`: `/search` → Dark Magician → `#card-detail` → `#btn-quick-add` → `data-owned-count >= 1`.
3. `container-crud`: create a deck box, check it, rename it, delete it.
4. `container-assign`: add a card → `/collection` → deck box → *unsorted* (`__unranged__`) → `#btn-range-card` → picker → `#picker-confirm` → select again → `data-content-card-id` → `[data-unassign]` → `#unassign-confirm`.
5. `binder-slots`: a one-page binder → slot `[data-slot-page=0][data-slot-row=0][data-slot-col=0]` → picker → `data-slot-filled` / `data-slot-card-id` → `[data-slot-clear]`.
6. `deck-crud`: both buttons (`#deck-create-btn` and `#deck-create-empty`); `createDeckVia` waits for `/decks/<id>`, then goes back to `/decks` (avoids a `router.push` race); rename and delete through the menu.
7. `deck-build`: `#deck-search-input` (300 ms debounce) → `.deck-search-result` → Main board `data-quantity=1` → menu `add` → 2 → `remove` × 2 → gone.
8. `deck-range`: create a deck → add the first result → read its `data-deck-card-id` → `__seedOwned(thatId)` → deck box → store (`USelect` combobox) → `data-plan-total >= 1` → confirm → the card is in the deck box.
9. `deck-banlist`: switching casual → TCG (`#deck-format-select`) flags the forbidden card (`data-flagged` on `.deck-board-card`, `data-banlist-alert`).
10. `settings-storage`: `[data-section=storage]` → `#image-cache-size[data-cache-bytes]` numeric → `#image-cache-clear` → `0` (the Rust commands are registered).
11. `collection-all`: `__seedOwned` → `/search` then `/collection` (the app already starts on `/collection`) → card detail → `[data-entry-edit]` → `#entry-trade-qty-input` → `#entry-save-btn` → badge `[data-trade-qty]` → `#collection-only-trade` → `#collection-search`.
12. `share`: `__seedOwned` → `/share` → `#share-owner-input` → `#share-generate-btn` → `[data-share-code]` (CMSHARE1) and `#share-qr[data-qr-frames]` → `[data-share-section=receive]` → `#share-import-input` → `#share-import-btn` → `#shared-view` `.shared-card[data-shared-qty][data-mine]` → `#shared-only-missing` → `#shared-delete-btn`.
13. `scan`: `__scanFeed` with `LOB-EN005` and `MP25-EN050` twice → `[data-scan-count]` / `[data-scan-entry]`; no duplicate while the card stays; a second copy after three empty frames; `[data-scan-undo]`; manual mode `#scan-auto-add` + `#scan-add-btn`; language (`LOB-FR005` → fr), 1st edition read and toggled, rarity to choose when the code has several (`__seedRarities`); zone lines (last case).
14. `mobile`: 390×844 window (`browser.setWindowSize` after `waitForApp`): tab bar (`[data-tab]`, four outside Android, `data-active`), `[data-mobile-segment]` and creating a storage from the mobile list, `[data-mobile-back-all]`, card detail as a bottom panel and quick add, deck `[data-mobile-board]` (one zone at a time) and `[data-mobile-deck-add]` → search panel, share `[data-mobile-share-section]`, stacked settings (`[data-section-body]`).
15. `mtg`: `#game-picker` (`data-current-game`) → `__seedMtg` → search (one row per card, `[data-mtg-filters]`) → card detail `#card-printing-select` and add → collection → deck (main / side / commander, six Forests accepted, a fifth Lightning Bolt refused) → back to Yu-Gi-Oh!.
16. `db-transaction`: concurrent queries, then a backup export and re-import (`__txProbe`): the transaction holds (it failed before `useDatabase` serialized queries).
17. `container-games`: a storage created in Yu-Gi-Oh! (game ticked by default) and one without a game → switch to Magic: the first is hidden in *This game*, shown with a badge in *All games*, then linked to Magic too through *Edit*.
18. `search-select`: `#search-select-btn` → tick and untick (no card detail opens) → `#search-add-selected` → two copies stored in a deck box → `.card-thumb[data-owned]` and the deck box contents.
19. `riftbound`: `__seedRiftbound` → search (`[data-rb-filters]`) → card detail and add → deck: six zones `[data-board]`, the legend placed alone, the champion chosen through `[data-menu-action=move-to-champion]`, 12 runes accepted (a 13th refused), one battlefield, rules `[data-deck-issue]` (identity, main, battlefields).
20. `lorcana`: `__seedLorcana` → search (`[data-lor-filters]`, `[data-common-filters]`) → card detail: Enchanted printing and add, price in dollars (`#card-detail-price[data-price-currency=usd]`) → deck: four per full name (a fifth refused), rule `main`, a third ink → `inks` and the offending card `[data-warned]`.
21. `pokemon`: `__seedPokemon` (TCG Pocket left out) → search (`[data-pk-filters]`, identical reprints = one row) → card detail: another printing and add → deck: four Pikachu ex (a fifth refused), ten basic Energy, two ACE SPEC → `ace-spec`.
22. `about`: Settings → About: `#about-version[data-version]` = the version in `tauri.conf.json`, `#about-github[data-href]`, *What's new* (`#whats-new [data-changelog-section]`), licences (`[data-license-item]`, `[data-card-data-credits]`), privacy (`#privacy-policy`).
23. `db-connection`: `__dbConnectionProbe(3000)`: 3,000 successive writes on the Lorcana database while three other databases work stay on the same connection (TEMP table), then a cancelled transaction of 1,000 writes leaves nothing. Without `db_pool.rs`: *database is locked*, the phone's error in v1.0.0.
24. `scan-languages`: Pokémon without the Asian catalogue → `__scanFeed` with the Japanese lines of Emonga M4-030 → `[data-scan-edition-hint][data-edition=asia]` → `#scan-edition-dismiss`; with the Asian sample → `[data-scan-entry="asia-M4-030"][data-scan-language=ja]` → `[data-scan-language-select]` → ko.

## Conventions

- Scenarios target `id`s, `data-*` attributes and ARIA roles, **never interface text**. No `data-testid`: semantic kebab-case `id`s and `data-*` (inspired by github.com/Morgawr/kechimochi).
- A new or changed scenario is written before its implementation, with a fixed name and its planned assertions.
- **Own the exact card**: *Dark Magician* has several artworks and the order of results differs between `/search` and the deck's search, so the owned card was not the deck's card (`owned = 0`). A test that needs a precise collection owns the exact `card_id` through `__seedOwned` and never depends on search order.
- **`UDropdownMenu` and `USelect`** are targeted through the `#item` slot, where the app renders `:data-menu-action` / `:data-select-value`, with `:data-menu-trigger` / an `id` on the trigger. Teleported content (portal) is found with `document.querySelector`.
- **`USelect` (v4.8) is a Reka combobox** (`<button role="combobox">` + teleported `reka-select-content-*`), not a native `<select>`: open the trigger, then click the teleported option with `data-select-value`.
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
