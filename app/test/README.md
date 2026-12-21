# Unit tests

This page is an index: each suite in `unit/` with what it proves, plus what the code does not say on its own (setup, environment, conventions). The commands are in [CONTRIBUTING.md](../../CONTRIBUTING.md#run-the-checks).

## Environment

- Node 22 or newer (`node:sqlite`); the warning *SQLite is an experimental feature* is expected.
- A real in-memory SQLite through `node:sqlite` (built into Node 22, no native module). The schema is **the real migrations** of `src-tauri/migrations/` applied in order, so tests cannot drift from production.
- `useDatabase` is replaced with `vi.mock('~/composables/useDatabase')`, so services run unchanged. To test another service, copy the `vi.hoisted` + `vi.mock` + `createTestDatabases()` / `createSeeder()` pattern at the top of `deckLink.test.ts`.
- Unit tests use one connection and cannot see connection-pool problems; the `db-transaction` and `db-connection` end-to-end scenarios guard those ([e2e/README.md](../../e2e/README.md)).
- `pnpm typecheck` also checks `test/` with the app's strictness (`test/tsconfig.json`, which extends the generated Nuxt config and adds the Node types).

## Helpers and fixtures

- `helpers/testDb.ts`: `TestDatabase` imitates the plugin's `select` / `execute` (`?` parameters) and enables foreign keys; `{ upTo: n }` + `applyMigration(n)` test a migration on existing data; `queries` counts round trips (each one is a WebView → Rust call in the app).
- `helpers/seed.ts`: builders (`card`, `owned`, `deck`, `deckCard`, `deckbox`, `binder`, `bulkBox`, `inDeckbox` / `inBinder` / `inBulk`, `softDelete*`, `linkDeck`) and readers (`contentsOf`, `deckboxesOfDeck`, `capacityOf`).
- `helpers/ygoCards.ts`: complete Yu-Gi-Oh! cards for search tests.
- `helpers/fakeGame.ts` + `fixtures/fake-game/001_cards.sql`: a fake game (text ids, variants without alias, bans per format, a hero in a commander zone).
- Real samples of each source, chosen for their traps and also used by the end-to-end `mtg` scenario and the README screenshots: `fixtures/scryfall-sample.jsonl` (36 Magic printings), `rifthunt-sample.json` (59 Riftbound printings, bulk and card objects), `lorcast-sample.json` (37 Lorcana printings and every set), `tcgdex-sample.json` (24 Pokémon cards and every set, TCG Pocket included), `tcgdex-asia-sample.json` (19 Asian cards in ja, zh-tw, th, id, zh-cn, ko, including Emonga M4-030, plus French and German names).

## Suites

### Collection, storage and decks

- `collection.test.ts`: the *All my collection* view (grouping, search, for-trade filter, sorts, deleted entries ignored), bounded `trade_qty`, migration `user/006`, per-game add defaults, `removeCard` detaches from storage, storage counters, `updateCard` refuses a quantity below the stored copies, migration `user/004`.
- `containers.test.ts`: multi-copy binders, full binder, deck box capacity, unsorted, removal, artwork grouping, migration `user/005` (orphans dropped, view intact), storage per game (encoding, filters, migration `user/010`).
- `decks.test.ts`: automatic placement (*XYZ Monster* → Extra), alias and banlist limits per format, moves, validation, owned per logical card, search filters, migration `user/011`.
- `deckLink.test.ts`: deck → deck box plan and apply (26 cases): merged aliases and boards, already there, partial, unsorted first, several sources ordered by name, deleted storage, isolation per game, purge (alternate art kept), capacity (NULL, deduced purge, overflow), single relink, idempotence, no over-assignment, soft-deleted entries. It found the bug where `removeCard` left assignment rows that `deckLink` then counted; assignment queries now join `collection … AND c.deleted_at IS NULL`.

### Search and card detail

- `search.test.ts`: Yu-Gi-Oh! FTS on name and effect, categories, sub-types (OR, case-insensitive), equalities, numeric filters (unknown operator ignored), Link arrows, combinations, pagination, search / count consistency, filter options.
- `cardDetail.test.ts`: stats, Link, printings sorted with all their rarities (and the fallback), artworks by alias, `printingRarities`.
- `cardDisplay.test.ts`: card shape per game (Yu-Gi-Oh! 59 × 86, others 63 × 88), a landscape image turned in a portrait slot (`fitStyle`), first install in the background through `syncCardData`.

### Games

- `multiGame.test.ts`: the fake game end to end (collection, storage, decks, deck → deck box, search, card detail, rarities, sharing v2 and animated QR, CSV, device sync) and the **guard** that no game's name or tables (`'ygo'`, `ygo_details`, `scryfall`, `rb_prints`…) appear outside its `games/<game>/` folder and the few shared files listed in `SHARED_FILES`.
- `ygoSync.test.ts`: nothing written when nothing changed, prices ignored, errata / banlist / new rarity, card removed everywhere, `force`, database without fingerprints, `syncYgo` with a mocked `fetch`.
- `mtgImport.test.ts`: mapping, import, replacement, error → previous database kept, spaced updates; **incremental database = full import**, row for row; nothing new; duplicates; bans through `oracle_cards`; window; URLs; migration `mtg/002`; full / incremental routing.
- `mtg.test.ts`: search, filters, card detail, per-format rules, Commander, collection, sharing, scan (multilingual cases included).
- `riftbound.test.ts`: scan with imperfect OCR and two-line names; import, dated legalities, incremental, daily check / catalogue / force / 30 days, `syncRiftbound` + hints, search and filters, card detail, limits, every deck rule, collection and sharing v2.
- `lorcana.test.ts`: import, incremental update, search, card detail, deck rules (inks), collection, scan.
- `pokemon.test.ts`: import, update, search, card detail, deck rules (per name, ACE SPEC, Radiant, Basic), collection, scan.
- `pokemonAsia.test.ts`: Asian catalogue import, update per catalogue, scan in each language (including the Emonga M4-030 from the bug report), search by translated name, card detail, prices.
- **Live tests** against the real catalogues (network, skipped unless their variable is set): `mtgFullImport.test.ts` (`MTG_GZ=/path/default-cards.jsonl.gz`), `riftboundLive.test.ts` (`RB_LIVE=1`), `lorcanaLive.test.ts` (`LOR_LIVE=1`), `pokemonLive.test.ts` (`PKM_LIVE=1`, international and Asian).

### Scan

- `scan.test.ts`: printing codes (regional variants, OCR confusions, false positives), extraction from noise, name similarity, name candidates, stabilization (confirmation, duplicates, re-add after leaving, sequences), identification on the database (code → card and printing, non-English code → EN printing, damaged name → main artwork, close names told apart, nothing → null), languages.
- `scanScripts.test.ts`: scripts per game, rotation, names in every script, language guessing.
- `imageEnhance.test.ts`: `enhanceForOcr` (pale grey text on a light background → black on white; colours → luminance; a uniform image without division by zero).

### Sharing, sync and backups

- `share.test.ts`: codec (round trip, merged stacks, damaged copy and paste, errors, future version, refused ids, 650 cards in one QR), animated QR (5,000 cards out of order mixed with another share's frames, the **real chain qrcode → pixels → jsQR** on 1,000 cards), service (build, crossed resolution, save / replace / delete).
- `userSync.test.ts`: a "PC" and a "phone" database with a memory transport, data created by the real services: first sync, union without a base, idempotence, parallel adds, different fields, same field (most recent wins), removal vs edit, propagated deletion, storage deleted elsewhere, over-storing, disputed binder slot, shared and device settings, race between devices (merge again), newer state refused, older state accepted, restore point before the merge; `USER_SCHEMA_VERSION` = number of `user/` migrations.
- `drive.test.ts`: a fake Google (appDataFolder listing, v2 ETag, `If-Match` / 412, multipart creation and simultaneous creation, 401, two devices through Drive, PKCE RFC 7636, refresh / `invalid_grant` / disconnect).
- `backup.test.ts`: round trip between two devices, undo both ways, nothing to restore, invalid or newer file, `sync_state` excluded, CSV and escaping, file names.

### Settings, prices, interface

- `settings.test.ts`: seeds, decoded types, cache and invalidation, bounds (cache limit), share name, per-game settings (registry, isolation, unknown game, old global key ignored).
- `prices.test.ts`: reading order (printing + rarity, printing, card; foil otherwise normal; never converted), displayed currency, formatting, collection value (per logical card, other currency, no price sorted last, storage views, 900 cards per query), each source's rows (YGOPRODeck, Scryfall dollars / euros and etched, owned cards by 75).
- `about.test.ts`: version from `tauri.conf.json`, channel and build date; version order (semver, pre-releases first); the release notes (`Added` / `Changed` / `Fixed`, one line per change) and their parsing; update check (stable, pre-release, drafts ignored, GitHub error shown); *What's new* rule; licences (`app/app/data/licenses.json` lists every dependency).
- `clickShield.test.ts`: the ghost-click shield (closing by a tap on the background swallows the next click once; ✕ or Back blocks nothing; no open panel → nothing blocked).
- `segments.test.ts`: `computeSegments` (single screen, Surface Duo spanned with a 34 px hinge, continuous foldable, horizontal hinge without columns).

### Performance

`perf.test.ts`: **5,000 cards** (storage, a 1,000-slot binder, a deck); measures each operation's **duration and query count** (`TestDatabase.queries`). Thresholds are wide (maximum queries per operation, under 3 s) to catch a "one query per card" loop. `npx vitest run test/unit/perf.test.ts --reporter=verbose` prints the table. Measured in Nov 2026: whole collection 2 queries / ~40 ms; deck → deck box plan 11 queries (was 67, a loop per card grouped into four queries); sync without changes 1 version check.
