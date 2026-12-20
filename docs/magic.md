# Magic: The Gathering

The second game (Nov 2026), chosen by the owner. Data: Scryfall. Module: `games/mtg/module.ts`.

## Card database

`cards-mtg.db`. **One card = one printing** (`cards.id` = Scryfall uuid); the logical card (`root`) = `oracle_id`. Tables `mtg_oracle` (rules text, `default_print` = the printing search shows, `deck_limit`), `mtg_prints` (set, number, rarity, `promo`, `variation`…), `card_meta` / `card_legality` (**tables** filled by the import, not views: the join was too slow on 110,000 rows), `printings` (view, code *BLB #280*), `printing_rarities` (empty), FTS `mtg_oracle_fts` (rebuilt on every import), `card_prices`, `card_rulings`, `sync_meta` (`db_version` = Scryfall `updated_at`, `synced_at`, `full_at`, `oracle_at`, `needs_full`).

## Source

- Scryfall bulk file `default_cards` (every paper printing, in English or in its only language) as **gzip JSONL** (~80 MB, 650 MB uncompressed, ~120,000 objects). Metadata: `GET https://api.scryfall.com/bulk-data/default-cards` (`updated_at`, `jsonl_download_uri`) through the Rust command `card_data_get` (Scryfall requires a User-Agent).
- Streaming: `jsonl_open(url, keys)` → `jsonl_next(id)` → …: a Rust thread reads HTTP → gzip → lines, keeps the requested keys (`SCRYFALL_KEYS`) and sends batches of 500 through a **bounded** channel (four batches), so the download follows the writes and never sits whole in memory. URLs limited by `card_sources::card_data_url_allowed` (api.scryfall.com, data.scryfall.io).

## Import

- `games/mtg/import.ts` (pure): digital-only cards (`digital` / no `paper`) and Art Series are dropped; faces joined with ` // `; restrictions of the followed formats (banned / restricted / not_legal); `deck_limit` (-1 for basic lands and "any number of cards named", 7 Seven Dwarves, 9 Nazgûl); default printing = normal set, plain number, not promo or variant, English, most recent.
- `games/mtg/sync.ts`: one transaction (DELETE then INSERT by batches; the previous database stays readable until the `COMMIT`, `ROLLBACK` on error), logical cards and legalities at the end, FTS `rebuild`. Real file (Nov 2026): 108,000 printings, 36,000 cards, ~12 s in Node, ~1,060 queries.

## Updates

- At launch, nothing before `AUTO_DAYS` = 7 days (no request).
- Then **incremental** (`updateMtgIncremental`, injected sources): 1) new printings through Scryfall search (`recentPrintsUrl`: `date>=… game:paper`, `unique=prints`, extras and variants, pages of 175, 120 ms between pages, 404 = nothing new; window `recentWindowStart` = last update − 21 days, at most 60 days; ~1,600 printings over four weeks); 2) rules and legalities (errata, bans, rotations) from `oracle_cards` (~25 MB, Rust stream) every `ORACLE_DAYS` = 30 days; 3) default printing recomputed (`recomputeDefaults`, hence `promo` / `variation` in the database, migration `mtg/002`) and FTS rebuilt.
- **Full** (`importMtg`, `default_cards`): on install, *Force*, `needs_full` (set by migration `mtg/002` on a filled database) and every `FULL_DAYS` = 90 days (printings added late or only in a foreign language, deletions).
- Prices: every printing on a full import; owned cards by batches of 75 (see [prices](prices.md)).
- **Rulings**: Scryfall `/cards/<id>/rulings` on demand, kept 30 days; offline = what is stored (`games/mtg/rulings.ts`).

## Images

`https://cards.scryfall.io/{small|normal|art_crop}/front/a/b/<uuid>.jpg`, derived from the id (`card_sources::image_source`), cache `card-images/mtg/<size>/`.

## Search

`games/mtg/search.ts`: one row per logical card (default printing), FTS on name or text (quoted words, prefix), exact name first; filters on colours (*has all these colours*), colourless, types (OR), mana value, legal in a format (`games/mtg/SearchFilters.vue`, `[data-mtg-filters]`, `[data-mtg-color]`, `#mtg-format-filter`).

## Card detail

`games/mtg/card.ts`: every printing of the card, each a card (`CardPrinting.cardId`) → `cardDetail.vue` shows `#card-printing-select`: choosing a printing changes the image, the copies counted and what is added. The counter and *My copies* cover **the whole logical card** (`entriesForCards`, `[data-owned-count]` = total, `[data-owned-here]` = the printing shown; a copy of another printing is `[data-entry-variant]`, clickable). No *1st edition* (`GameDefinition.firstEdition` is Yu-Gi-Oh! only). *Banned / Restricted in …* and *Reserved List* badges.

## Deck

`games/mtg/deck.ts`: zones main (60+), side (15), commander (0–2, `pickable`: placed by hand, menu *Move to Commander*); formats casual (default, four copies), standard, pioneer, modern, legacy, vintage, pauper, commander (one copy); banned / not_legal → 0, restricted → 1, `deck_limit` first. Messages through `DeckEngine.limitLabel` / `limitMessage`. **Commander** (`mtgIssues`): one or two commanders (`canBeCommander`, `pairOk`: Partner, Partner with, Friends forever, Background, Doctor's companion), 100 cards, **colour identity** (`identity`, offending cards framed), commander zone empty outside Commander (`zone`).

## Scan

`games/mtg/scan.ts`: bottom left of recent cards, *BLB • EN* (set + language, the dot often misread; also JA, KO, RU, CS, CT…) + number (*0280*, *280/281*) → exact printing and its language; several plausible numbers → the one whose name looks like the name read; otherwise the name (faces included) → default printing. `Identified.printingLabel` (*BLB #280*) is shown in the session.

**Known limit**: cards from before 2014 without a *BLB • FR* line in a foreign language are recognized only by their English name (translated names = MTGJSON, 52 MB, set aside for now).

## Sharing

uuid ids → `CMSHARE2` (~37 characters per card; 1,000 cards ≈ 40 animated QR frames).

## Tests

`mtgImport.test.ts` (mapping, import, replacement, error → previous database kept, spaced updates, incremental = full import row for row), `mtg.test.ts` (search, filters, card detail, per-format rules, collection, sharing, scan), `mtgFullImport.test.ts` (real file when `MTG_GZ` is set), end-to-end `mtg` (`window.__seedMtg(objects)` = the real importer without network).

## Not verified on a device

The real download (80 MB, time on a phone), Scryfall images, scanning real Magic cards.
