# Yu-Gi-Oh!

The app's first game. Data: YGOPRODeck. Module: `games/ygo/module.ts`.

## Card database

`cards-ygo.db`, schema from migration `ygo/001`: `cards` + `ygo_details` + `printings` + lookups (`card_types`, `card_attributes`, `card_races`) + `sync_meta` + FTS5 (`cards_fts`, `content=cards`, sync triggers).

- `ygo_details.alias` → the main passcode of a card with several artworks.
- `ygo_details.banlist_tcg/ocg/md` ∈ {`Forbidden`, `Limited`, `Semi-Limited`, NULL}.
- `printings.id` = printing code. When a code exists in several rarities, `printings` keeps one (the last written); **every** rarity is in `printing_rarities(set_code, rarity, rarity_code)` (migration `ygo/002`; empty on a database synced before it, so the next update downloads the full file **once**). Read through `printingRarities()` / `CardPrinting.rarities` (`services/card/detail.ts`), falling back to `printings.rarity`.
- `ygo/003` adds the shared views (`card_meta`, `card_legality`), `ygo/004` the fingerprints (`card_hashes`), `ygo/005` the prices, `ygo/006` `ygo_details.released_at` (`misc_info.tcg_date`, otherwise `ocg_date`) for the date sort. The date is part of the fingerprint, so the first update after `006` rewrote every card once.

## Updates

`games/ygo/sync.ts`: every launch, `checkDBVer` (one small request). When the version changed, the full file (~3.5 MB compressed, 14,855 cards, 47,137 printings; YGOPRODeck has no "modified since", its dates are release dates) is **compared card by card**: `cardHash` (cyrb53 of everything written, **except prices**) against `card_hashes` → `planYgoUpdate` → `writeYgoUpdate` writes only new or changed cards (cards, details, printings, rarities) and deletes missing ones (FTS through triggers). `force` rewrites everything. Prices are refreshed weekly (`refreshYgoPrices`, see [prices](prices.md)).

## Search

`games/ygo/search.ts`: one row per logical card (`alias IS NULL`), FTS on name or effect text. Filters (`YgoFilters`, `games/ygo/SearchFilters.vue`): category (Monster / Spell / Trap), monster and Spell/Trap types (OR, case-insensitive), attribute, race, archetype, level, ATK, DEF, Pendulum scale and Link rating with comparison operators (an unknown operator is ignored), Link arrows, banlist status.

## Deck

`games/ygo/deck.ts`: zones Main (40–60), Extra (0–15), Side (0–15); formats TCG, OCG, Casual (no banlist). Limits: three copies, `ygo_details.banlist_tcg/ocg` (Forbidden 0, Limited 1, Semi-Limited 2), per logical card (artworks through `alias`). YGOPRODeck types have varying case (*XYZ Monster*): always compare in lower case (Extra placement, filters).

## Scan

- **Identification** (`games/ygo/scan.ts`): 1) the **printing code**, extracted by a tolerant pattern (regions EN/FR/F/…/none; OCR confusions O→0, I/L→1, S→5, B→8 in digits) and looked up in `printings` without the region (the `-EN` printing preferred) → card **and** printing; 2) otherwise the **name** (top lines, mostly letters) → FTS, then Levenshtein similarity ≥ 0.8, brought back to the main artwork (alias). Asian printing codes (JP / KR / SC / TC / AE) and the passcode (identical in OCG) are read too.
- **Language**: the printing code's region gives the card's language (`regionLanguage` in `services/scan/text.ts`: EN/E/AE/none → en, FR/F/FC → fr, DE/G → de, IT/I → it, SP/S → es, PT/P → pt, JP → ja, KR → ko, SC → zh, TC → zh-tw; otherwise null). `Identified.language` is passed to `addCard`. Passcode and name are the same in every language, so they give no language.

## Tests

`search.test.ts`, `cardDetail.test.ts`, `decks.test.ts`, `scan.test.ts`, `ygoSync.test.ts`; the end-to-end fixture `e2e/fixtures/cards-ygo.test.db` (see [e2e/README.md](../e2e/README.md)).
