# Architecture

Technical reference for CardManager. The working rules are in [AGENTS.md](../AGENTS.md), the setup and checks in [CONTRIBUTING.md](../CONTRIBUTING.md), each game's sources and rules in its own document ([Yu-Gi-Oh!](yu-gi-oh.md), [Magic](magic.md), [Riftbound](riftbound.md), [Lorcana](lorcana.md), [Pokémon](pokemon.md)), the shared features in [card data updates](card-data-updates.md), [prices](prices.md), [scan](scan.md), [sharing](sharing.md), [device sync](sync.md) and [backups](backup-format.md), the owner's decisions in [decisions/](decisions/), and what each test proves in [app/test/README.md](../app/test/README.md) and [e2e/README.md](../e2e/README.md).

Guiding principle: everything that is not a rule of one game is **shared** (a feature exists for every game or for none); what belongs to one game goes through its module (`GameModule`).

## Stack

- Tauri v2 (Rust) + a Nuxt 4 single-page app (`app/`) + Nuxt UI v4 (embeds Reka UI) + Tailwind v4 + SQLite (`tauri-plugin-sql`) + VueUse. `withGlobalTauri: true`.
- The owner develops on CachyOS (Arch). Databases live in `~/.config/com.card-manager.app/` on Linux.

## Repository map

```
CardManager/                  # repository Vagharlix/CardManager (formerly card-manager)
├── package.json              # root (name "card-manager"): @tauri-apps/cli, concurrently, wait-on;
│                             #   dev/build/tauri scripts; pnpm-workspace.yaml (root + app/), the only pnpm-lock.yaml
├── AGENTS.md                 # working rules (CLAUDE.md imports it)
├── CONTRIBUTING.md           # setup, checks, pull requests, bug reports
├── docs/                     # architecture, feature and game docs, decisions/, history/, assets/
├── .claude/                  # settings.json, hooks/session-start.sh (cloud sessions), skills/
├── src-tauri/
│   ├── src/lib.rs            # db_name() (test/dev/prod), migrations, commands
│   ├── src/image_cache.rs    # cardimg protocol (images served from the disk cache, downloaded on demand) + size / clear / prune commands
│   ├── src/card_sources.rs   # (std only, tested) image URLs per game (hints: Riftbound, Lorcana, Pokémon) + allowed URLs (GET by prefix, exact POST)
│   ├── src/card_data.rs      # streamed bulk downloads (Magic JSONL gzip): jsonl_open/next/close, card_data_get, card_data_post
│   ├── src/cache_store.rs    # disk logic of the cache (std only, tested with rustc --test)
│   ├── src/db_pool.rs        # ONE SQLite connection per database: replaces the sql plugin's pool after its load (db_single_connection)
│   ├── src/http.rs           # shared HTTP client (images, Google), project User-Agent
│   ├── src/google.rs         # google_request (HTTPS to Google hosts only) + oauth_loopback_start/wait
│   ├── src/oauth_loopback.rs # desktop OAuth return on 127.0.0.1 (std only, tested with rustc --test)
│   ├── plugins/card-scanner/ # LOCAL Android plugin: ML Kit OCR (`recognize`), Kotlin in android/
│   ├── plugins/safe-area/    # LOCAL Android plugin: system insets → CSS variables --safe-* (`insets`)
│   ├── plugins/google-auth/  # LOCAL Android plugin: native Google sign-in (Identity AuthorizationClient)
│   ├── capabilities/         # default.json, mobile.json (barcode-scanner), android.json (local plugins)
│   ├── icons/source/         # app icon sources (SVG) and the tauri icon manifest
│   ├── build.rs              # rerun-if-env-changed=VITE_TEST_MODE
│   └── migrations/           # user/ (001–011) and one folder per game (ygo, mtg, riftbound, lorcana, pokemon)
├── app/                      # Nuxt config root (package "app": generate/dev/build/typecheck/knip/test:unit)
│   ├── knip.jsonc            # unused code: entry points and dependencies knip cannot see
│   ├── vitest.config.ts      # alias ~ → app/app, node environment, test/unit/**
│   ├── test/                 # README.md (what each suite proves), unit/ (Vitest), unit/fixtures/, unit/helpers/
│   └── app/                  # ⚠️ DOUBLE app/: THE REAL SOURCE is here
│       ├── pages/            # collection.vue (storage too), search.vue, decks/, scan.vue, share.vue, settings.vue, index.vue → /collection
│       ├── components/       # PascalCase; settings/ = the larger Settings sections (DeviceSync, Backup, CardDatabase, ImageCache), card/ = the parts of the card detail (Locations, CopyEditForm, Facts, Rulings, Printings), collection/ = the collection page's filters, card list and removal dialog, deck/ = the deck page's card search panel and alerts
│       ├── composables/      # useDatabase.ts (not in services/), useSettings.ts, useCurrentGame.ts, useDeviceSync.ts, useCardImage.ts, useFilterPanel.ts (state of every game's search filter panel), useDeckCardSearch.ts (the deck page's card search, kept while its phone panel is closed)…
│       ├── games/            # one folder per game: ygo/ mtg/ riftbound/ lorcana/ pokemon/, each with definition.ts, module.ts,
│       │                     #   card.ts, deck.ts, search.ts, scan.ts, sync.ts (+ import.ts, pure), SearchFilters.vue (+ mtg/rulings.ts)
│       ├── services/
│       │   ├── game/         # shared game types (types, common), index.ts = definition registry, modules/index.ts = module registry
│       │   ├── card/ search/ deck/ scan/   # shared layers (meta.ts, detail.ts, search/common.ts with the per-printing search, deck/limits.ts, types.ts…); each game's part is in games/<game>/
│       │   ├── cardData.ts, cardDataQueue.ts, cardDataProgress.ts  # card database updates (router, queue, progress)
│       │   ├── cardSource.ts       # helpers every source uses: sync_meta, column lists, batched INSERT/DELETE, print diff by fingerprint, retries on 429/50x, card_data_get, image URLs sent to Rust
│       │   ├── prices.ts, priceRows.ts, rulings.ts                 # prices, rows written by sources (leaf module), rulings
│       │   ├── collection.ts, containers.ts, deckLink.ts, settings.ts, backup.ts, appInfo.ts
│       │   ├── share/        # codec.ts (CMSHARE), frames.ts (animated QR), index.ts
│       │   └── userSync/     # device sync: tables, snapshot, merge, index, google, drive, cloud
│       ├── utils/            # db-names.ts, hash.ts (cyrb53), currency.ts, changelog.ts, avif.ts, platform.ts, imageEnhance.ts…
│       ├── data/licenses.json  # dependency licences (generated by scripts/licenses.mjs)
│       ├── plugins/test-reset.client.ts  # test hooks (VITE_TEST_MODE)
│       └── app.vue
├── e2e/                      # WebdriverIO on the real app, npm (package-lock.json), not pnpm
│   ├── README.md             # what each scenario proves, selector conventions, WebKitWebDriver workarounds
│   ├── wdio.conf.ts, specs/*.spec.ts, specs/helpers.ts
│   ├── perf/perf.spec.ts     # measuring TOOL (2,000 cards), outside the suite
│   ├── screens/              # screenshot TOOLS (README, mobile, devices), outside the suite
│   └── fixtures/             # cards-ygo.test.db (committed), build-fixture.sh, passcodes.txt
├── scripts/                  # android-keystore.sh, licenses.mjs, readme-prices.py
├── .sonarcloud.properties    # SonarQube Cloud: sources, tests and exclusions
└── .github/                  # workflows (checks, e2e, release, issue-template), dependabot.yml, PR and issue templates,
                              #   scripts/issue-template.mjs (closes incomplete issues) and its test,
                              #   release-install.md (appended to each GitHub release)
```

Structural traps:

- **Double `app/`**: the code lives in `app/app/`.
- **Component names**: every file in `components/` is PascalCase and used under its PascalCase tag (`<CardDetail>`); pages and layouts stay lowercase, they are routes.
- **Three `package.json`** (root, `app/`, `e2e/`) and three separate installs.
- Storage management (container tree, binder view, deck boxes, binders, bulk boxes and *unsorted*) lives **in `collection.vue`**, route `/collection`; there is no dedicated page. The default view is **All my collection** (`ALL_ID = '__all__'`, next to `UNSORTED_ID` in `utils/container.ts`). `/` redirects to `/collection`.

## Databases

Two kinds of database, each name suffixed by mode.

- **One card database per game** (`GameDefinition.cardDb`, e.g. `cards-ygo`), opened by `useDatabase().cards(game)`, the only access point. **Shared contract** (what the generic layers read, through `services/card/meta.ts`): `cards(id, name, image_url*, legal_text)`, `printings`, `printing_rarities`, and two views each game defines on its own schema: `card_meta(card_id, root, type)` (one row per card; `root` = the logical card, which artworks and reprints share; `type` = a hint for the deck engine) and `card_legality(card_id, format, status)` (no row = no restriction). Every card database also has `card_prices(card_id, printing, currency, normal, foil, source, updated_at)` (`printing` = '' for the card; Yu-Gi-Oh!: printing code, or `code@rarity`) and `sync_meta`; Magic and Riftbound add `card_rulings(root, position, published, source, question, text, url)`.
- **`user.db`**: collection, storage, decks, settings. Migrations:
  - `001`: collection, containers, decks, deck_cards, deckbox_cards, deckbox_decks, binder_slots, bulk_box_contents, `*_details`, view `card_locations`;
  - `002`: settings (key/value) and their seeds;
  - `003`: `printing_id` on collection;
  - `004`: cleans the assignments of soft-deleted entries;
  - `005`: `binder_slots` rebuilt without `UNIQUE(collection_id)` (several slots per stack), `card_locations` recreated;
  - `006`: `collection.trade_qty` (copies for trade, 0..quantity, bounded by the app);
  - `007`: `shared_collections` (received collections, one per game and owner, code stored as received);
  - `008`: `collection.rarity` (NULL = not specified), `collection.first_edition` (0/1);
  - `009`: `sync_state` key/value (`device_id`, `base` = snapshot of the last sync, `backup` = local state before the last merge; never synced);
  - `010`: `containers.games` (games of a storage, `ygo,mtg`, NULL = every game; existing storage takes the games of its cards);
  - `011`: `deck_cards` rebuilt so that `board` accepts any short zone name (`CHECK(length(board) BETWEEN 1 AND 32)`) for Riftbound's zones; `card_locations` recreated.

Each game's own schema is described in its document.

**Names** (`app/app/utils/db-names.ts`, `dbName(base)`): `.test.db` when `VITE_TEST_MODE === 'true'`, `.dev.db` when `import.meta.env.DEV`, otherwise `.db`. On the Rust side (`src-tauri/src/lib.rs`, `db_name()`): `option_env!("VITE_TEST_MODE") == Some("true")` → `.test.db`; `cfg!(debug_assertions)` → `.dev.db`; otherwise `.db`. Release builds therefore never touch development data.

**`useDatabase.ts`** caches connections through a shared promise (one concurrent initialization), applies `PRAGMA foreign_keys = ON` per connection, and serializes queries per database (`serialized()`, one at a time): the plugin opens up to ten connections and lends them in turn, so the statements of one transaction landed on different connections. Serializing was not enough: since v1.0.1 `useDatabase` calls `db_single_connection` right after each `Database.load`, which gives every database a sqlx pool of **one** connection with the same options (foreign keys, 5 s busy timeout) and no `max_lifetime` or `idle_timeout` (sqlx otherwise closed a connection after 30 minutes, even mid-transaction). The full analysis is in [history/DATABASE-LOCKED-RCA.md](history/DATABASE-LOCKED-RCA.md).

**Resetting development databases** (after a broken migration checksum): close the app, delete `user.dev.db*` and/or `cards-<game>.dev.db*`, run `pnpm dev` (recreated from scratch), download the card data again in the app, and regenerate the end-to-end fixture (`./e2e/fixtures/build-fixture.sh`) if the Yu-Gi-Oh! database changed.

## Game modules

- **Module** (`services/game/modules/`): `GameModule { def, deck, search, detail, scan?, scanZones?, cardData?, prices?, rulings? }`; `registerGameModule` (tests use it too), `gameModule(game)`. The routers (`deckEngine`, `searchCards`, `getCardDetail`, `canScan` / `identifyCard`, `syncCardData`, `refreshPrices`) go through it. The `add-game` skill (`.claude/skills/add-game/`) holds the checklist for a new game.
- **`user.db` constraints a game must respect**: conditions are a subset of NM/LP/MP/HP/DMG (`collection.condition` CHECK; labels are free); deck zones may have any short name (migration `user/011`) and are declared in the `Board` type (`deck/types.ts`). Rules over the whole deck go through `DeckEngine.deckIssues` (optional). Images whose address cannot be derived from the id use hints (`card_sources::needs_hint`, `image_sources_set`).
- **Current game**: `useCurrentGame()` (session choice, otherwise the favourite game, otherwise the first). Pages read `const GAME = useCurrentGame().game.value`; switching game **remounts the page** (page key in `app.vue`) and starts the update of that game's card database. `GamePicker` (desktop header, mobile Collection title, `#game-picker`) and `GameLaunchModal` (`[data-game-choice]`, `#game-launch-remember`) only appear with several games. The `enabled_games` setting (synced; empty = all) limits the games offered (Settings → Games, `[data-enabled-game]`, at least one); a hidden game keeps its data.
- **Card shape**: `GameDefinition.cardAspect` (width / height; default `CARD_ASPECT_STANDARD` = 63/88, Yu-Gi-Oh! 59/86) → `cardAspectOf(game)`, `useCurrentGame().cardAspect`, CSS variable `--card-aspect` set by `app.vue`, Tailwind utilities `aspect-card` / `aspect-card-landscape` (`main.css`). **Never a hard-coded ratio**; `VirtualGrid` estimates its rows and the scan frame its shape from the game's aspect.
- **Landscape cards** (Riftbound battlefields, Lorcana locations): in a portrait slot (grids, binders, deck search) the image is **turned a quarter turn** to fill it (`composables/useCardFit.ts`, `fitStyle`, pure and tested: the image's orientation is compared with its slot's when it loads; `ArtThumb :rotate="false"` for an intended crop such as a deck cover). Card detail: `CardDetail.landscape` → landscape frame (`[data-landscape]`). Deck: `BoardDef.landscape` → landscape slots, fewer columns.
- **Generic features**: collection, storage, decks (zones and limits come from the engine; `getDeckContents` / `validateDeck` / `planDeckToDeckbox` infer the game from the deck), sharing, backups (CSV names per game), card detail (`CardDetail.facts` / `badges` provided by the module), images (`cardimg://<game>/<size>/<id>`, `cardImageUrl` / `useCardImage`, ids filtered by `cache_store::parse_image_path` / `is_safe_name`; Yu-Gi-Oh! keeps its historical cache folder). `GameDefinition.foilLabel` names the foil box (Pokémon: *Reverse holo*).
- **Fake game** (`app/test/unit/helpers/fakeGame.ts` + `fixtures/fake-game/001_cards.sql`: text ids, variants without alias, bans per format, a hero in a commander zone): `multiGame.test.ts` takes it through collection, storage, decks, deck → deck box, search, card detail, rarities, sharing (v2 and animated QR), CSV and device sync. The same file **guards** that no `'ygo'`, `ygo_details` or `ygoprodeck` appears outside the Yu-Gi-Oh! files (`YGO_FILES`).

## Shared search and deck rules

- **Search**: `SearchParams.common { set, rarity, format }` + `sort` (`relevance` | `name` | `newest` | `oldest`); `CardSearchEngine.options()` (newest sets first, rarities in the game's order, the deck engine's formats except casual); `CommonSearchFilters.vue` (`[data-common-filters]`, `#search-sort`, `#search-set-filter` (virtualized `USelectMenu`), `#search-rarity-filter`, `#search-format-filter`). With a set or rarity filter, the matching printing is shown. One row per logical card (Yu-Gi-Oh!: `alias IS NULL`). Safe shared FTS query (`ftsMatch`: quoted words); the exact name comes first everywhere.
- **Multi-select** (`#search-select-btn[data-active]`): a click ticks a card instead of opening it (`CardGrid` `selectable` / `selectedIds`, `.card-thumb[data-selected]`); the selection survives pages and searches; bar `#search-selection-bar[data-selected-count]`, `#search-clear-selection`, `#search-add-selected`. Batch add: `#search-batch-qty` (copies of each card), `#search-batch-storage` (the game's storage, optional), `#search-batch-confirm` → `addCard` (the game's defaults) then `assignCardToContainer`. `.card-thumb[data-owned]` marks owned cards.
- **Deck size**: each zone's size is checked for every game (`boardSizeIssues`, code = zone id) unless the engine already reported that zone; `DeckEngine.boardSize(board, format)` (null = the engine checks it).
- **Rulings** (`GameModule.rulings`, `services/rulings.ts`): Magic and Riftbound, see their documents. Card detail: `#card-rulings[data-rulings-count]`, `#card-rulings-toggle`, `[data-ruling]`.

## Settings

- `services/game/`: one definition per game (`GameDefinition`: conditions, languages, defaults). The generic layers ask the registry; no Yu-Gi-Oh! value is hard-coded.
- `services/settings.ts` (database + cache) and `composables/useSettings.ts` (global reactive store, `createGlobalState`, direct writes, `ensureLoaded()` at start). The registry and its defaults are in `settings.ts`, seeded by migration `user/002`.
- Add-to-collection defaults are resolved per game (`services/collection.ts`); `CardDetail.vue` reads the registry.
- **Storage** (image cache): size shown, clear, limit applied (LRU by mtime: a file read again is touched) on save and at launch, at most once a day (`app.vue` → `pruneImageCache`, `localStorage.imageCachePrunedAt`). A deleted image is downloaded again the next time it is requested.
- **Card database**: local version shown (YGOPRODeck number, or the date of the last update), *Check for updates*, *Download everything again* (`force`), report as a notification (`CardDataReport`: new / changed / removed), progress `[data-sync-status]`.
- **Sharing** (display name, same setting as the Share page) and **Appearance** (system / light / dark, `useColorMode`).
- `favoriteGame` and `showGamePicker` drive `useCurrentGame` (game opened at launch, *Which game?* window); hidden while there is only one game.
- **About** (`AboutPanel.vue`, section `about`): app icon, version (`#about-version[data-version][data-channel]`, e.g. *Stable 1.0.0 (30/11/2026 08:45)*; version read from `src-tauri/tauri.conf.json` at build time, date = `__BUILD_TIME__` from `nuxt.config`), *Check for updates* (`#about-check-updates`: latest GitHub release through the public API, pre-releases included when the installed version is one; newer → a window with its notes and *Download* to the release page), *What's new* (`#about-whats-new`), *Open source licenses* (`#about-licenses`, `[data-license-item]`, `[data-card-data-credits]`: data sources and trademarks), *Privacy policy* (`#about-privacy`), GitHub link (`#about-github[data-href]`). No website, Discord, "coming soon" or "help translate" ([decision 0008](decisions/0008-plain-about-page.md)).
- **What's new on the first launch of a new version** (`WhatsNewOnUpdate.vue` in `app.vue`, `shouldShowWhatsNew`): the last seen version is kept in `last_seen_version` (per device: neither synced nor backed up); not on a first install; an install with data but no seen version is an update from a version older than this window, so it is shown; it waits for *Which game?* to close; never in end-to-end tests. Content = `docs/releases/<version>.md` embedded at build time (`import.meta.glob`, `?raw`), rendered by `ChangelogView` (`#whats-new`, `[data-changelog][data-changelog-version]`, `[data-changelog-section=added|changed|fixed]`, `[data-changelog-item]`) without raw HTML; http(s) links open in the browser (`utils/external.ts`, opener plugin).
- **Licences**: run `node scripts/licenses.mjs` after adding a dependency (npm `dependencies` of `app/package.json` and the crates of `src-tauri/Cargo.toml`, local plugins excluded); `about.test.ts` fails when one is missing.

## Collection and storage

- **All my collection**: `listCollectionCards(game, { search, onlyTrade, sort })` (`services/collection.ts`) returns one row per logical card (artworks grouped, thumbnail = the most owned artwork) with owned, for-trade and unsorted quantities; sort by name, quantity or recently added. Filter bar in `collection.vue` (search debounced 250 ms).
- **Remove, edit**: `removeCard` detaches the entry from its storage (deck box, binder, bulk box) before the soft delete; `updateCard` refuses a quantity below the stored copies (`QUANTITY_BELOW_ASSIGNED`, its own notification in `CardDetail.vue`). Assignment queries join `collection … AND c.deleted_at IS NULL`.
- **For trade**: `trade_qty` per stack, edited in the card detail (`#entry-trade-qty-input`), bounded by the quantity (on add, on edit, and when the quantity drops). Sharing relies on it. Selling is not modelled.
- **Storage per game**: a storage belongs to **no, one or several games** (`containers.games`, `encodeGames` / `decodeGames`, `containerInGame` in `services/containers.ts`); none = offered everywhere. On creation the current game is ticked (`ContainerGameSelect.vue`, `[data-container-game-option]`, `[data-selected]`), editable in *Edit* (`#container-edit-save`). The tree (`ContainerTree.vue`) shows *This game* / *All games* (`[data-storage-filter=game|all]`, remembered in `localStorage.storageShowAllGames`); in *All games* the current game's storage comes first, then by game, with a badge `[data-container-games]` (*YGO · MTG*). Storage pickers (`listContainers(game)` / `listContainersWithCapacity(game)`) only offer the game's storage. Cards already stored do not move.

## Mobile interface

- **Principle**: the desktop layout is unchanged; everything mobile goes through `useResponsive().isMobile` (exclusive `v-if`s, so never the same `id` twice). End-to-end tests run at 1000×700 and see the desktop layout unless a scenario resizes the window.
- **Shell** (`layouts/default.vue`): no global header on mobile; `MobileTabBar.vue` at the bottom (Collection · Search · **Scan** in the middle, Android only · Decks · Share; `[data-tab]`). Settings = `#mobile-settings-btn` at the top of Collection. `definePageMeta({ fullscreen: true })` (scan) hides the tabs and the top margin.
- **System insets**: `viewport-fit=cover` (`nuxt.config`) and the variables `--safe-top/bottom/left/right` (`main.css`, `env()` by default). On Android (edge to edge, SDK 35+) the `safe-area` plugin pushes the real values; `plugins/safe-area.client.ts` asks again at start.
- **`AppPage`**: `title` / `subtitle` props (large mobile title), `#leading` / `#actions` slots; the sidebar becomes a bottom `UDrawer` opened from the title; `:mobile-sidebar="false"` lets the page render that content itself; `:sidebar-button="false"` + `v-model:sidebar-open` lets the page open the panel (deck: *Add cards*).
- **Pages**: Collection switches between Cards and Storage (`[data-mobile-segment]`; `ContainerTree` has a mobile variant with large rows and a floating *New* button) with chip filters; the card detail is a `UDrawer`; the deck shows one zone at a time (`[data-mobile-board][data-board-count]`); Share switches between Show and Receive (`[data-mobile-share-section]`); Settings stacks every section as cards; notifications at the top (`UApp :toaster`). Adding a card from the deck's search panel does not open the card detail on mobile.
- **Bottom panels** (card detail and `AppPage` sidebar): `handle-only` (only the handle drags, so the content scrolls without closing), a ✕ button in the header (`#card-detail-close`, `[data-drawer-close]`), maximum height below the camera (`100dvh - --safe-top`), side insets, fixed-size detail image (no jump on load).
- **Ghost click shield** (`composables/useClickShield.ts` + `plugins/click-shield.client.ts`): a tap on the dimmed background closes the panel on `pointerdown`, and the `click` of the release used to land on the card underneath and reopen it. The next click is swallowed **only** when a panel was open (`[data-vaul-drawer][data-state=open]`) when the finger went down and the finger is still down at close; ✕ and Back block nothing. The library still reports outside touches right after a close, so the open-panel test is required.
- **Every device**: `isMobile` = width < 768 px **or** a phone in landscape (height < 520 px and coarse pointer). Tailwind variants (`main.css`): `touch:` (`hover: none`, so `opacity-0 group-hover:` buttons are visible to a finger) and `short:` (height < 520 px: compact tab bar without labels). `composables/useMobileTabs.ts` holds the tabs and the raised Scan button; `RAISED_TAB_OVERLAP` is the bottom margin of the page under it. The desktop shell applies the four `--safe-*` too (tablets, landscape). Foldables and dual screens: `composables/useViewportSegments.ts` (+ pure, tested `utils/segments.ts`) reads `window.viewport.segments` (or `getWindowSegments`); with two columns the `AppPage` sidebar takes the left screen and the content starts after the hinge (`[data-dual-screen]`), and the header follows (`GamePicker compact`, `GameDefinition.shortLabel`, e.g. *MTG*). Narrow folded screens (280 px) get smaller titles.
- **Test flags** (test mode only, `utils/platform.ts` `testFlag`): `localStorage.__forceAndroid` / `__forceTouch` = `'1'`, `window.__testSegments` = fake segments.
- **Screenshots** (tools, not tests): `cd e2e && SCREENS_DIR=/tmp/out SCREEN_DARK=1 xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./screens/mobile.spec.ts` (390×844) and `--spec ./screens/devices.spec.ts` (Galaxy A52s portrait and landscape with a fake punch-hole camera, Galaxy Fold folded and unfolded, Surface Duo spanned with its hinge, tablet).

## Performance

- **Measuring**: `cd e2e && xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./perf/perf.spec.ts` prints a table (time to display, worst frame, JS → Rust calls) for 2,000 synthetic cards with cached thumbnails (hard links). On the services side, `cd app && npx vitest run test/unit/perf.test.ts --reporter=verbose` (5,000 cards, duration and query count). Under xvfb rendering is software: timings are pessimistic; compare before and after on the same machine.
- **Images**: Rust protocol `cardimg` (`image_cache::serve`, `register_asynchronous_uri_scheme_protocol`): `<img src="cardimg://localhost/ygo%2Fsmall%2F<id>">` (`http://cardimg.localhost/…` on Android and Windows, `convertFileSrc(…, 'cardimg')`). Read from the cache or downloaded (at most six in parallel, tokio semaphore; `cache_store::write_atomic` = temporary file + rename). No JS → Rust call per thumbnail (before: 1,958 calls to open 2,000 cards); the browser loads only visible images.
- **Grids**: `VirtualGrid` (collection grid and list, received collections, unsorted card picker) renders only the visible rows (+3); columns by window width (`{ base: 3, sm: 4, md: 5, lg: 6, xl: 8 }`), measured row height. Its `:key` = what is shown (storage + filters): changing view starts from the top, a reload keeps the position.
- **Re-renders**: in a large list, one component per card with **plain props** (`CollectionCard.vue`), never an object built in the template (`:card="{…}"` is a new object on every render, so every thumbnail is redrawn); objects built once (`thumbCards` in `share.vue`). Lists in `shallowRef`. No `v-memo` in a slot called per item (shared cache).
- **Card detail**: copies read once, quantity = sum of copies, storage read only when the storage picker opens; the thumbnail shows at once and the large image replaces it once loaded (`bigLoaded`).
- **Icons**: Lucide bundled (`@iconify-json/lucide`, `icon.clientBundle` in `nuxt.config.ts`: scans `.vue` **and** `.ts` files plus Nuxt UI's own icons, list `NUXT_UI_ICONS`); a Nuxt UI icon missing from the list would be fetched from the network again (the measuring tool counts `NET iconify`).
- **Decks**: `getDeckState` (contents + limits per logical card + validation, one read); the page applies each action on screen first (`bump`, validation by `validateContents`), writes in click order (`persist`), and reads again once nothing is pending; an extra copy is refused in place (`limitCheck`, shared with `addCardToDeck`; `deckSearchMeta` for results). `DeckCard.root` = logical card.
- **Sync on return to the app**: `useDatabase` counts `execute` calls on `user.db` (`utils/userWrites`); the sync writes through `uncounted(db)`. Nothing written since the last successful sync of the session and the same published version → one version check and nothing else. Sync and cache pruning start 1.5 s after opening or returning (`FOREGROUND_DELAY_MS`).
- **Mobile**: tab bar without `backdrop-blur`; the scan encodes JPEG with `toBlob` (off the main thread) instead of `toDataURL`.
- **Linux / DMABUF**: `WEBKIT_DISABLE_DMABUF_RENDERER=1` is set only inside the AppImage (`APPIMAGE` defined): DMABUF is clearly smoother on a real GPU ([decision 0018](decisions/0018-linux-packages.md)). Without a GPU (xvfb) it is the reverse (2.5× slower), so `wdio.conf.ts` disables it for end-to-end tests. A blank window: `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- **Figures** (2,000 cards, xvfb, before → after): collection shown with its images ~4 s → 0.2 s; scrolling 50 ms per frame (35–50 % > 50 ms) → 28 ms (1/120); card detail 1.2–1.6 s → 0.19 s; entering selection 0.45–0.6 s → 0.04 s; ticking 0.1–0.5 s → 0.02 s; adding to a deck 0.08–0.18 s (18–20 queries before display) → 0.02–0.05 s (shown before the write).

## Icon and README

- **Icon**: Card Studio's icon barely changed and turned purple ([decision 0009](decisions/0009-visual-identity-and-readme.md)): tile `#2a1a5c`, disc `#9a78f0`, a tilted white card (artwork window in the disc colour, two lines `#d4c5f9`), and two light cards `#e6defb` fanned behind it (the collection). Light tints = the disc mixed with white (57 % for the lines, 75.5 % for the cards behind). Sources in `src-tauri/icons/source/`: `icon.svg` (desktop: full tile with rounded corners), `android-fg.svg` / `android-bg.svg` (adaptive icon: the canvas is 108 dp with 72 visible; drawing scaled 0.7833 = 2/3 × 1.175, the zoom Card Studio shows at on the owner's phone), `android-mono.svg` (themed icons, Android 13+), manifest `icon.json`. The commands are in [CONTRIBUTING.md](../CONTRIBUTING.md#app-icon).
- **README**: English, *Pokemon* written without the accent, same layout as CardStudio's and Mango's (centred logo, tagline, badges, links, screenshots, *Install in 30 seconds*, *Features*, *First steps*, FAQ in `<details>`, bugs, *Built with AI* without a model name, credits, legal notice). It changes only when the owner asks. Screenshots `docs/assets/*.jpg` come from `e2e/screens/readme.spec.ts` (real app, real cards from the fixture and the samples, dark theme, `GDK_SCALE=2`) and `scripts/readme-prices.py` (today's YGOPRODeck and Scryfall prices).

## Continuous integration

On every push to `dev` and every pull request, `ubuntu-22.04`. Node comes from `.node-version` (22, for `node:sqlite`), pnpm from `packageManager`. Every action is pinned to a commit SHA with its version in a comment, checkouts keep no credentials (`persist-credentials: false`), and each workflow reads only (`contents: read`) except the jobs that publish a release and move `main`, and the one that closes issues.

- **`checks.yml`, job `checks`** (~1 min): `pnpm install --frozen-lockfile` at the root (the whole workspace) → `lint` (ESLint, `eslint.config.mjs`) → `typecheck` (vue-tsc with `noUnusedLocals` / `noUnusedParameters`, on the app then on `test/` through `app/test/tsconfig.json`) → `knip` (unused exports, files and dependencies, `app/knip.jsonc`) → `test:unit` → `cargo fmt --check` (crate and local plugins).
- **`checks.yml`, job `rust`**: Tauri's system libraries, `cargo clippy --all-targets --locked -- -D warnings`, then `cargo test --lib --locked`; an empty `app/.output/public` is enough for `generate_context!`.
- **`e2e.yml`** (~10 min, 30-minute timeout, `concurrency` cancel-in-progress): system packages (`libwebkit2gtk-4.1-dev`, gtk-3, ayatana-appindicator3, rsvg2, xdo, ssl, build-essential, `webkit2gtk-driver`, `xvfb`) → Rust + `Swatinem/rust-cache` → `cargo install tauri-driver --locked` → the pnpm workspace (root with the `tauri` CLI, and `app/`), `e2e/` (`npm ci --ignore-scripts`) → `xvfb-run -a npm test` → logs uploaded on failure. The build is not duplicated: wdio's `onPrepare` runs `nuxt generate` and `tauri build --no-bundle`. A slow apt mirror can hit the 30-minute timeout; run the job again.
- **SonarQube Cloud** analyses every pull request automatically (check *SonarCloud Code Analysis*, settings in `.sonarcloud.properties`).
- **`issue-template.yml`**: closes a new issue whose template section is missing or empty, except the owner's and collaborators' (`.github/scripts/issue-template.mjs`); on pull requests that touch it, runs its tests (`node --test`).
- **Dependabot** (`.github/dependabot.yml`): monthly grouped minor updates (actions, npm at the root, `app/` and `e2e/`, cargo). Tauri and its plugins (`@tauri-apps/*`, `tauri*`) and `sqlx` are excluded: they move together, by hand ([decision 0016](decisions/0016-stay-on-tauri-2-11.md)).

## Release pipeline

- **Notes** (`docs/releases/X.Y.Z.md`, one file per published version; `unreleased.md` collects the changes merged since the last one): English changelog format ([decision 0017](decisions/0017-numbered-releases-and-changelog-notes.md)): `### Added`, `### Changed`, `### Fixed` (only those that apply, in that order), one line per change without a final period, short and from the user's point of view, no technical detail, **no title** (the release name gives it). The same text is used for the GitHub release **and** inside the app, which bundles the file of its own version (*What's new*, Settings → About); the files before 1.0.0 keep their original French format; `release-install.md` (installation, English) is appended only on GitHub, after `---`.
- **Triggers**: a push to `dev` that adds or changes `docs/releases/X.Y.Z.md` (version = `src-tauri/tauri.conf.json`; nothing if the tag exists, so **bump the version with the notes**; publishing fails if that version has no notes file); a pushed `vX.Y.Z` tag; or Actions → *Run workflow* (Linux / Windows / macOS / Android boxes + tag; `-beta.N` = pre-release; no tag = build only, files as artifacts). A pull request that changes the workflow builds everything and publishes nothing.
- **Branches** ([decision 0028](decisions/0028-main-holds-published-versions.md)): `dev` receives every pull request; `main` always holds the code of the last published version. Once the release is published (not a pre-release), the job *Move main to the released commit* fast-forwards `main` through the API (`force=false`: a diverged `main` makes the job fail instead of being rewritten). A failed build or publication leaves `main` where it was; the job can be run again alone.
- **`main` as GitHub's default branch**: the displayed README, the issue template, the issue bot and `dependabot.yml` are read from it, so their changes take effect at the next release. *Run workflow* also proposes it: choose the branch. `Closes #N` in a pull request into `dev` does not close the issue at the merge: close it by hand. Dependabot's version updates target `dev` (`target-branch`), but its security updates always target the default branch: redo them on a branch from `dev`.
- **Files**: `CardManager-vX.Y.Z-linux-x86_64` (standalone executable, the one the owner uses), `-linux-amd64.deb`, `-linux-x86_64.rpm`, `-linux-x86_64.AppImage`, `-windows-x64-setup.exe` (+ `.msi` except for pre-releases: WiX refuses `-beta`), `-macos-arm64.dmg` (unsigned), `-android-arm64.apk`.
- **Names**: `productName` `CardManager` (icon, installers), `mainBinaryName` `card-manager` (executable), identifier `com.card-manager.app` (data folder, Android package). The Windows installers replace the copy installed under the old `card-manager` name: pinned WiX `upgradeCode`, NSIS hook `src-tauri/windows/installer-hooks.nsh` ([decision 0025](decisions/0025-app-named-cardmanager.md)).
- **Version**: `tauri.conf.json` only (0.2.0 was the first numbered version; the old `dev-latest` builds were 0.1.N). The Android versionCode derives from it.
- Windows and macOS are built by CI and **never tested on a device**.
- **AppImage broken on CachyOS**: "Could not create default EGL display: EGL_BAD_PARAMETER", even with `GDK_BACKEND=x11` and `WEBKIT_DISABLE_*`: the bundled graphics libraries (Ubuntu 22.04) disagree with the system's. Hence the standalone executable, `.deb` and `.rpm`, which use the system libraries.
- **Android**: `src-tauri/gen/` is not versioned → `tauri android init --ci` and `tauri icon` in CI, `--target aarch64` build, then `zipalign` and `apksigner`.
- **Gradle lockfiles**: each local Android plugin locks its dependency versions (`dependencyLocking` in its `build.gradle.kts`, `gradle.lockfile` beside it); a build that resolves another version fails. After updating Tauri or a plugin's Android dependency, regenerate them: Actions → *Release* → *Run workflow* on the branch, only *Android* and *Gradle lockfiles* ticked; the job prints each file in its log (group `gradle.lockfile`) and uploads them as the `gradle-lockfiles` artifact; commit them in the same pull request.
- **Signing** (public repository): the key is **never** in git (`*.keystore` / `*.jks` ignored). It lives in the secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (configured on 6 Nov 2026; `scripts/android-keystore.sh` makes a new one). Losing it means installed APKs can no longer update. Certificate SHA-1 (Android OAuth client of the sync): `41:26:48:4D:D2:52:D7:C7:45:74:9D:35:81:98:51:3C:7B:B1:D6:DA`. Without the secrets a **publication fails** (never an APK that could not update the installed app); a build-only run signs with a throwaway key and a warning. The old test key (`.github/release/android-test.keystore`, public through history) is abandoned: an APK signed with it must be uninstalled first.
- **Local APK build (cloud session)**: Android SDK in `/opt/android-sdk` (cmdline-tools → `platforms;android-34`, `build-tools;34.0.0`, `ndk;27.2.12479018`, `rustup target add aarch64-linux-android`), `ANDROID_HOME` + `NDK_HOME`, then the `android` job's commands. Maven Central can answer **429** from the container's shared IP → a Gradle init script `~/.gradle/init.d/maven-central-mirror.gradle` that asks the mirror `https://maven-central.storage-download.googleapis.com/maven2/` first. A local AppImage needs `xdg-utils`.
- **GitHub Actions billing** (6 Nov 2026): jobs refused without a runner ("account locked due to billing issue") because of a $0 Actions budget. Fixed (repository made public + account unblocked). If it returns: Settings → Billing → Budgets.

## Cloud sessions

- `.claude/hooks/session-start.sh` (only when `CLAUDE_CODE_REMOTE=true`) installs the pnpm workspace, again only when a `package.json`, `pnpm-lock.yaml` or the script change.
- **Cloud environment `CardManager`** (personal, created in Nov 2026 as `card-manager`, renamed with the repository on 3 Dec 2026): its setup script adds WebKitGTK, `webkit2gtk-driver`, `xvfb`, `tauri-driver` and the dependencies of the three `package.json`. A session there runs **everything**: `cargo check`, typecheck, Vitest and the whole end-to-end suite (`cd e2e && xvfb-run -a npm test`, ~5 min with the build). On the Default environment, rely on the pull request's CI for end-to-end tests. Measurements and screenshots in a container use software rendering (xvfb) and are pessimistic.

## Known pitfalls

- **Several artworks**: the "first result" differs between `/search` and the deck's search, so a test that needs a precise collection owns the exact `card_id` (`__seedOwned`, see [e2e/README.md](../e2e/README.md)).
- YGOPRODeck types have varying case (*XYZ Monster*): always compare in lower case.
- Removing a constraint in SQLite means rebuilding the table in a migration (drop then recreate the views that depend on it, or the `RENAME` fails) and filtering orphan rows.
- Unit tests use one connection and cannot see pool problems: the `db-transaction` and `db-connection` end-to-end scenarios guard them.
- Older migrations say *Pas de PRAGMA ici (règle §3.3 de CLAUDE.md)*: that is the no-PRAGMA rule now in [AGENTS.md](../AGENTS.md#transaction-boundaries). Applied migrations cannot be edited, so the comments stay.
- A new `user/` migration → bump `USER_SCHEMA_VERSION`; a device still on the old version then refuses to sync, so every device must update.
- **Circular imports** (`services/prices` ↔ `game/modules` ↔ importers): a value imported from a module that is still loading is `undefined`, so never use one **at load time** (a module constant computed from an import). A pure importer imports `services/priceRows`; settings import `utils/currency`; a constant read while a game module loads comes from a pure module (`games/<game>/import.ts`), never from `sync.ts`. Real bug: `new Set(LOR_INKS)` empty at load.
- A card slot's shape: `aspect-card` / `aspect-card-landscape`, never a hard-coded value; a landscape card in a portrait slot is turned by `useCardFit`.
- TCGdex GraphQL: a **required** schema field missing from the data turns the **whole** card into null, so do not request an unreliable required field in the main query; `@locale(lang: …)` goes on the field.
- Pokémon: the four-copy limit is per **name**; basic Energy is unlimited (`deck_limit` -1).
- Nuxt UI types `onClick` as `void | Promise<void>`: no inline handler that returns a value (`@click="open = true"`); use a named function, or the `close` of `UModal`'s `#footer` slot.
- Linux: AppImage broken on CachyOS (EGL) → standalone executable, `.deb` or `.rpm`; blank window → `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- WebKitWebDriver: `browser.keys` and native clicks do not work → the helpers of `e2e/specs/helpers.ts`.
