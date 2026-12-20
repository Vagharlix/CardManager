# Riftbound

The third game (Nov 2026), requested by the owner. Data: RiftHunt. Module: `games/riftbound/module.ts`.

## Card database

`cards-riftbound.db`. **One card = one printing** (`cards.id` = RiftHunt `printing_id` uuid); `root` = `oracle_id`. `cards.name` = the logical card's name (without *(Alternate Art)*), `cards.image_url` = an **image hint** (relative path sent to Rust).

- `rb_cards` (logical card: type, supertype Champion/Signature/Token/Basic, `domains` *Fury,Chaos*, energy, power, might, `tags`, `keywords`, text with `:rb_*:` symbols, `default_print`);
- `rb_prints` (set, printed number *001* / *299s* / *r01*, Riot id, rarity, variant, printed name);
- `rb_legality` (raw: banned / not_legal + `since`);
- `card_meta` (table, `type` = *Champion Unit*…), `card_hashes`;
- **view `card_legality`**: ban effective from its date (`since <= date('now')`), tokens `not_legal`, `deck_limit` 12 for runes and 1 for legends and battlefields;
- `printings` (view, *OGN #001*), FTS `rb_cards_fts` (name, text, tags), `card_prices`, `card_rulings`, `sync_meta` (`db_version` = RiftHunt `fetched`, `synced_at`, `checked_at`, `full_at`, `sets_sig`).

## Source

**RiftHunt** (api.rifthunt.com: free, no key, commercial use allowed, Riot "fan content"). It asks for a User-Agent naming the project (Rust command `card_data_get`, host allowed in `card_sources::card_data_url_allowed`) and **at most one catalogue download a day**. Riftcodex was set aside (~90 s per page of 100).

- `/bulk/cards` (one request, ~2 MB: supertype, Riot tags, set dates) + `/cards/search?q=set:<code>&unique=prints` per set (pages of 175, ~15 pages: printed number, keywords, legalities, images), joined on `printing_id`;
- `/sets` (set signature); `banned:any` + `banned:upcoming` (bans); `/bulk/prices` (daily); `/bulk/rulings` (the Riftbound FAQ, CC BY-SA 4.0, with the catalogue at most every seven days; references to the rules such as *[355.10]* removed).
- 429 / 50x → retry after 2, 4, 8, 16 s; 300 ms between pages.

## Import and updates

- `games/riftbound/import.ts` (pure): default printing = the `base` variant (RiftHunt marks one per card), otherwise not promo, not variant, the oldest; number from the Riot id when the API lacks it (`collectorFromRiotId`); image hint = `images.small` without the prefix `https://images.rifthunt.com/cards/small/front/` (`imageHint`, the same characters as `card_sources::is_safe_hint`).
- `sync.ts`: at launch at most every `AUTO_HOURS` = 24 h. `/sets` unchanged and catalogue read less than `FULL_DAYS` = 30 days ago → bans only (`writeBans`, keeps the tokens' `not_legal`); otherwise the full catalogue compared printing by printing (`printHash` = printing + logical card + default) → `writeRiftbound` writes only what is new or changed, deletes what disappeared, rewrites the logical cards touched and rebuilds the FTS. Real catalogue (Nov 2026): 1,732 printings, 1,112 cards, ~13 s (mostly the waits between pages), 41 SQL queries; second pass: 0 writes.

## Images

The URL cannot be derived from the id (set / number / name / `?v=`), so the app uses **hints**: after each update the front end sends `{ id: hint }` to Rust (`image_sources_set`, file `<app_data_dir>/image-sources/riftbound.json`, outside the image cache so clearing it keeps them; `image_sources_count` to send them again if missing). `card_sources::needs_hint` / `image_source(…, hint)` → `https://images.rifthunt.com/cards/{small|normal}/front/<hint>` (WebP 200 / 480 px), cache `card-images/riftbound/<size>/`. MIME type guessed from the bytes (`image_mime`: JPEG / PNG / WebP). An image whose `?v=` changes keeps the old cached copy (same id).

## Deck

`games/riftbound/deck.ts`, official rules 103: zones `legend` (1), `champion` (1, `pickable`: menu *Move to Chosen Champion*), `main` (39+: 40 with the champion), `runes` (12), `battlefields` (3), `side` (≤ 8). Automatic placement by `card_meta.type` (Legend / Rune / Battlefield). Limits: three per name (all zones), `deck_limit` (rune 12, legend / battlefield 1), banned → 0 (except in `casual`), token → 0 always. Formats standard (default), 2v2, casual.

Whole-deck rules through `DeckEngine.deckIssues` (async, reads the game's database; `getDeckState().issues`, alert `[data-deck-issues]` with `[data-deck-issue=<code>]`, offending cards framed `[data-warned]`): `legend`, `champion` (champion of another legend, or not a Champion unit), `main`, `runes`, `battlefields`, `side`, `zone` (card in the wrong zone), `signatures` (> 3), `signature-tag` (signature of another legend), `identity` (domains outside the legend's; multi-domain = all required; colourless everywhere). Battlefields are shown landscape.

## Search

`games/riftbound/search.ts`: one row per logical card, FTS on name (or text + tags), exact name then *Name, …* first; filters on domains (all required), colourless, types (OR), supertype, energy, power, set, legal in a format (`games/riftbound/SearchFilters.vue`, `[data-rb-filters]`, `[data-rb-domain]`, `[data-rb-type]`, `#rb-supertype-filter`, `#rb-set-filter`, `#rb-format-filter`).

## Card detail

`games/riftbound/card.ts`: every printing (`CardPrinting.cardId`), labelled *Origins · Alternate Art* / *· Metal*; title = printed name; text with readable symbols (`readableText`: `[2]`, `[Fury]`, `[Any rune]`, `[Might]`); badges *Banned in Standard / 2v2*, an announced ban (*from <date>*), token.

## Scan

`games/riftbound/scan.ts`: bottom of the card *UNL • 131/219* (*007a/298*, *299\*/298*, ★ read). The text is tiny, so reading is tolerant and leans on the database (`knownSets`: set codes and sizes taken from Riot ids, cached one minute): a `/` read as 1 / l / I / | is accepted **only** before a known size, `•` skipped, O/I/l/S/B → 0/1/1/5/8, size kept on three digits (*024*: Proving Grounds). The Riot id (`unl-131-219`) holds number **and** size, so the printing is found even without a readable set code; unreadable size → set code + number, accepted only when the name read looks right; several (Metal promos that share the id) → set code read, name read, not promo, default printing. Otherwise the name: top lines **and neighbouring lines joined** (`nameGuesses`: champions print *Jinx* / *REBEL* on two lines), the part before the comma tolerated (penalized). Chinese cards print the same bottom line; the language follows the script.

## Tests

`riftbound.test.ts` (scan with imperfect OCR and two-line names; import, tools, dated legalities, incremental, daily check / catalogue / force / 30 days, `syncRiftbound` + hints, search and filters, card detail, limits, legal deck and every rule, collection and sharing v2), `riftboundLive.test.ts` (real catalogue when `RB_LIVE=1`), `cardDisplay.test.ts` (shape per game, `fitStyle`, first install in the background), migration `user/011` (`decks.test.ts`), `window.__seedRiftbound(sample)` for the README screenshots, `card_sources.rs` (refused hints, MIME).

## Not verified on a device

The real first download, images, scanning real cards (bottom line assumed to be *OGN • 030/298*).
