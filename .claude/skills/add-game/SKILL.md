---
name: add-game
description: Add a card game to CardManager (data source, card database, game module, images, search, deck, scan, tests, docs). Use when the owner asks to support a new TCG (One Piece, Digimon, Flesh and Blood…).
---

# Add a game

A game plugs in through its **module** (`GameModule`); the rest of the app is generic. Models to follow: Lorcana (REST catalogue per set) and Pokémon (GraphQL, optional editions). Read first [docs/architecture.md](../../../docs/architecture.md) (*Databases*, *Game modules*), [docs/card-data-updates.md](../../../docs/card-data-updates.md) and one game document ([docs/lorcana.md](../../../docs/lorcana.md), [docs/pokemon.md](../../../docs/pokemon.md)).

## 0. Agree with the owner (a large change)

- Data source: free, no key, use allowed, stable; volume, rate limits, required User-Agent, images (address derivable from the id or not), prices, card languages.
- What belongs to the game: deck formats and zones, copy limits, the logical card (what is a reprint?), what is printed at the bottom of a card for the scan.
- Record the decision and the sources set aside in `docs/decisions/` (next number, same format).

## 1. Tests first

- A real sample of the source in `app/test/unit/fixtures/<source>-sample.json` (traps chosen on purpose: variants, promos, cards without an image, languages).
- `app/test/unit/<game>.test.ts`: import, incremental update (second pass = 0 writes), search, card detail, deck limits and rules, collection and sharing v2, scan (imperfect OCR readings). `<game>Live.test.ts` behind a `<GAME>_LIVE=1` variable.
- A `window.__seed<Game>(sample)` test hook (the real importer, no network) for the README screenshots. No end-to-end scenario per game: `mtg` proves the game switch for every game, and the game's rules belong in its unit tests.

## 2. Implement

1. **Definition** `games/<game>/definition.ts` (one folder `app/app/games/<game>/` holds everything below), registered in `services/game/index.ts`: vocabulary, `cardDb`, conditions (a subset of NM/LP/MP/HP/DMG), languages, `cardAspect`, `shortLabel`, `foilLabel` if needed; deck zones declared in the `Board` type (`deck/types.ts`).
2. **Card database**: `src-tauri/migrations/<game>/001_initial.sql` providing the shared contract (`cards`, `printings`, `printing_rarities`, `card_meta`, `card_legality`, `card_prices`, `sync_meta`, `card_hashes`, FTS), registered in `src-tauri/src/lib.rs`.
3. **Data** `games/<game>/import.ts` (pure: mapping, logical card, default printing, legalities, fingerprints) + `games/<game>/sync.ts` (download, one transaction, incremental, `sync_meta` inside the transaction); built on `services/cardSource.ts` (`meta`/`setMeta`, `columns`/`CARD_COLS`, `insertRows`, `deleteIds`, `printChanges`, `fullUpdateMeta`, `getJson`/`withRetries`, `pushImageUrls`) rather than copies; requests through `card_data_get` / `card_data_post`, hosts added to `card_sources::card_data_url_allowed` (exact URL in `card_data_post_allowed` for a POST).
4. **Module** `games/<game>/module.ts` + one line in `services/game/modules/index.ts`: `deck` (`games/<game>/deck.ts`, `deckIssues` for whole-deck rules), `search` (`games/<game>/search.ts`, on `searchPrintings` for a game stored per printing), `detail` (`games/<game>/card.ts`), `scan` + `scanZones` (`games/<game>/scan.ts`), `cardData`, `prices`, `rulings` if the source has them.
5. **Images**: a branch in `src-tauri/src/card_sources.rs` (`image_source`; an address not derivable from the id → `needs_hint` + hints through `image_sources_set`); a Rust test for refused hints.
6. **Search filters** (optional): `games/<game>/SearchFilters.vue` on `useFilterPanel`, wired in `utils/gameUi.ts`.
7. **Credits**: the source and the trademark in Settings → About (`[data-card-data-credits]`).

## 3. Wire the tools

- `app/test/unit/helpers/testDb.ts` (`createTestDatabases`), `e2e/wdio.conf.ts` (`cards-<game>.test.db` files deleted), the lists of the `multiGame.test.ts` guard.
- Measure the import on the real catalogue (duration, SQL queries, second pass) and record it in the pull request and the game's document.

## 4. Document

- `docs/<game>.md` (database, source, import and updates, images, search, card detail, deck, scan, tests, *Not verified on a device*), a link in [docs/architecture.md](../../../docs/architecture.md) and the rhythm table of [docs/card-data-updates.md](../../../docs/card-data-updates.md); a rule in `AGENTS.md` only if one is added.
- `docs/releases/unreleased.md` (*Added*); the README only if the owner asks.

## 5. Validate

- `typecheck`, `knip`, `test:unit`, the live test, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --lib`, then the whole end-to-end suite.
- Screenshots of search, card detail and deck (both themes, desktop and phone).
- What did not run on a real phone (download, images, scan) goes in the game document's *Not verified on a device* section and in the pull request.
