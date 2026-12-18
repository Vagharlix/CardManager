# Pokémon TCG

The fifth game (v1.0), with an optional Asian catalogue since v1.1. Data: TCGdex. Module: `services/game/modules/pokemon.ts`.

## Card database

`cards-pokemon.db`. **One card = one printing** (`cards.id` = TCGdex id *sv03.5-025*, dots included); `root` = the **fingerprint of the card in play** (name, category, HP, types, abilities, attacks, text: identical reprints share it). The four-copy rule is per **name**, not per logical card.

- `pk_sets` (sets without TCG Pocket: series, date, printed count, `lang`);
- `pk_cards` (category Pokemon / Trainer / Energy, stage, Trainer type, Energy type, suffix ex / V…, HP, types, retreat, evolution, weaknesses, resistances, readable abilities and attacks, `ace_spec`, `radiant`, `deck_limit` -1 for basic Energy);
- `pk_prints` (set, number *025*, printed size, rarity, regulation mark, illustrator, variants, `image_hint` *en/sv/sv03.5/025*, `lang`, `tcgdex_id`, `set_code`);
- `pk_legality` (standard / expanded: not_legal), `card_meta` (type *Pokemon Basic*…), view `printings` (*sv03.5 025/165*, or the printed code *M4 030/083* for Asian printings), `card_prices`, FTS `pk_cards_fts`;
- **migration `pokemon/002` (v1.1)**: two catalogues. `pk_prints.lang` ('en' = international, otherwise the Asian language the data comes from), `tcgdex_id` (REST prices `/v2/<lang>/cards/<id>`), `set_code` (printed code *M4*); Asian printings are **prefixed** `asia-` (*asia-M4-030*, sets *asia-M4*: TCGdex reuses international ids such as *neo1-001*), logical cards `pka_…` (never legal in Standard / Expanded, [decision 0014](decisions/0014-asian-pokemon-ids-prefixed.md)); `pk_names(card_id, lang, name)` = a printing's name in other languages (fr/de/it/es/pt for international cards, only when it differs from English; ja/zh-tw/th/id/zh-cn/ko for Asian ones) + FTS `pk_names_fts`. `sync_meta`: `sets_sig:asia`, `full_at:asia`, `names_sig:intl|asia`.

## Source

- **TCGdex** (`api.tcgdex.net`, free, no key). Catalogue through **GraphQL** (`POST /v2/graphql`, command `card_data_post`, exact URL allowed): `sets { id name releaseDate serie { id } cardCount { official total } }`, then `cards(filters: {category: …}, pagination: {page, itemsPerPage: 500})` (~50 pages, ~25 MB). GraphQL has no set filter (hence the full catalogue) and no prices (REST `/v2/en/cards/<id>`).
- TCGdex sometimes answers **503**: retries after 2, 4, 8, 16, 32 s; partial answers (*Cannot return null…*) are kept.
- **TCG Pocket** (series `tcgp`, sets A1…, P-A) is left out.
- Real catalogue (Nov 2026): 21,432 printings, 15,977 cards, ~18 s, 948 SQL queries; 2,146 cards legal in Standard; 1,622 without an image.
- **Pitfall**: a **required** field of TCGdex's GraphQL schema that is missing from the data turns the **whole** card into null. `rarity` is required, and half of the Traditional Chinese cards have none, so the Asian cards are read without `rarity` and the rarities in a second pass (`{ id rarity }`, pages of 3,000). `@locale(lang: …)` goes on the **field**, not on the query; the category filter stays in English.

## Updates

`pokemonData/sync.ts`: at launch at most every 24 h, the set list (signature: ids, total count, dates); the catalogue on install, *Force*, a new or completed set, or every `FULL_DAYS` = 30 days; incremental through fingerprints. Per catalogue (`updatePokemon(db, source, { asia })`, `writePokemon(…, { scope: 'intl' | 'asia' })`: deletions, sets, legalities and names limited to the catalogue). Translated names of international cards: `{ sets @locale(lang) { id cards { id name } } }`, one request per language (~850 KB); a database from before `002` read the catalogue again once (fingerprints changed).

## Import

Logical card = fingerprint (`rootOf`); default printing = with an image, not promo, ordinary rarity, the most recent; logical-card legality = one legal printing is enough; basic Energy `deck_limit` -1; `ace_spec` (rarity *ACE SPEC Rare*), `radiant` (*Radiant …*). Readable abilities and attacks (costs *[Grass][Colorless]*).

## Asian catalogue

Optional edition `asia` (`GameModule.cardData.editions`, synced setting `pokemon.editions`; also wanted as soon as an Asian card is in the collection: `wantsAsianCards`). TCGdex GraphQL with `@locale(lang: "ja")`; the languages ja, zh-tw, th, id, zh-cn, ko are **merged by id** (`mapPokemonAsia`: data from the first language, an image from another when needed, the name in each). Real catalogue (Dec 2026): 18,206 printings (13,156 Japanese), ~42 s on a PC, 1,036 queries; 70 % without an image at TCGdex (the whole M4 set among them), 7,802 without a rarity. Edition disabled and no Asian card owned → `removeAsian`. Settings → Card database: `[data-card-edition=asia]`, `#card-edition-asia`.

## Prices

Cardmarket € (`trend`, `trend-holo`), TCGplayer $ (`normal`, or `holofoil` for a holo rare; foil = `reverse-holofoil`), REST card by card in the catalogue's language. A copy's foil box is **Reverse holo** (`foilLabel`).

## Images

`https://assets.tcgdex.net/<hint>/{low|high}.webp` (hint *en/sv/sv03.5/025*); ids with dots are accepted by `is_safe_name` (not leading, never `..`); two Unown (`exu-!`, `exu-%3F`) are refused (they have no image anyway).

## Search

Category, types (OR), stage, Trainer type, HP, retreat, regulation mark; `[data-pk-filters]`, `[data-pk-category]`, `[data-pk-type]`, `#pk-stage-filter`, `#pk-trainer-filter`, `#pk-regulation-filter`. Search by translated or Japanese name; filter `edition` (`#pk-edition-filter`, `[data-pk-edition=intl|asia]`, only when Asian cards are installed).

## Card detail

*Edition* (*Asian (Japanese)*), *Other names*; Asian sets shown with their printed code.

## Deck

`deck/pokemon.ts`: one zone of **exactly 60**, **four per name** (different cards with the same name included: `pokemonIssues` code `name`; the limit per logical card stays four), basic Energy unlimited, `ace-spec` (one), `radiant` (one), `basic` (at least one Basic Pokémon); formats standard (default), expanded, casual.

## Scan

`scan/pokemon.ts`: *025/165* (+ TG / GG / SV / RC) → printings with that number in a set of that printed size, international **and** Asian. Tie-break: printed set code read (*M4*, among known codes, `pkSetCodesIn`), the name read **in the printing's script** (CJK for an Asian printing, Latin for an international or Indonesian one, none for a Thai one), consistency with the script of the text; never a random add (*025/165* without a name or code: nothing). Language: the script, otherwise the language of the recognized name (zh-tw / zh-cn), otherwise the catalogue's. Name only: `pk_cards_fts` + `pk_names_fts` (start of the name for CJK). An Asian card read without the catalogue → `scanHint` → `ScanEditionHint.vue` → `setEditionEnabled` (`services/cardData.ts`). The printed set code (*MEW*) of recent international cards is not used: TCGdex only provides it through REST, set by set.

## Tests

`pokemon.test.ts`, `pokemonAsia.test.ts` (import, update per catalogue, scan of each language including the Emonga M4-030 from the bug report, search, card detail, prices), `pokemonLive.test.ts` (`PKM_LIVE=1`), end-to-end `pokemon` and `scan-languages` (`window.__seedPokemon`).

## Not verified on a device

Real reading by the Japanese, Korean and Chinese models, time per frame, the small bottom line.
