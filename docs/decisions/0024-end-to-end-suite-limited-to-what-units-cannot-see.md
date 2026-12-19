# 0024: An end-to-end suite limited to what the unit tests cannot see

Status: accepted (Dec 2026)

## Context

The suite had 24 scenarios. Eleven of them repeated what the unit suites already prove on the real migrations: storage and deck creation, renaming and deletion, banlists per format, the collection view and its filters, storage per game, multi-select, each game's deck rules, the version and licences in About, and the scan's language guessing. Each one costs CI time on the real app and can fail for reasons unrelated to the rule it repeats.

## Decision

The end-to-end suite proves what a unit test cannot: the app starting, the Rust commands, the database connections and transactions in the WebView, and one path per main screen wired end to end (search and card detail, storage, binder, deck, deck to deck box, sharing, scan, phone layout, game switch). Thirteen scenarios remain. A game's rules, a filter, a sort or a service's edge case belongs in the unit suites. A new game adds no scenario: `mtg` proves the game switch for every game.

Removed: `container-crud`, `deck-crud`, `deck-banlist`, `collection-all`, `container-games`, `search-select`, `riftbound`, `lorcana`, `pokemon`, `about`, `scan-languages`. Trimmed: the deck limits in `mtg` and the language case in `scan` (`mtg.test.ts`, `scan.test.ts`).

## Options rejected

- **Keep one scenario per game.** The game modules share every screen; the rules they add are covered per game in the unit suites.
- **Keep the suite and only run it nightly.** Pull requests would merge without the checks that do need the real app.

## Consequences

The test hooks `__seedRiftbound`, `__seedLorcana` and `__seedPokemon` stay: the README screenshots use them.
