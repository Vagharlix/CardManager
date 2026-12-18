# 0001: Every feature exists for every game, or for none

Status: accepted (Nov 2026)

## Context

CardManager started with Yu-Gi-Oh! and grew to Magic (chosen by the owner), Riftbound (requested by the owner), Lorcana and Pokémon (v1.0.0). Each game has its own data source, deck rules and printed card layout, but the owner wants the app to work the same way for all of them.

## Decision

Everything that is not a rule of one game is shared: collection, storage, decks, search, sharing, backups, device sync, prices, scan. What belongs to one game goes through its module (`GameModule`, see [architecture.md](../architecture.md#game-modules)). Nothing specific to Yu-Gi-Oh! lives outside its files, and `multiGame.test.ts` guards it. A game hidden in the settings keeps its data.

## Consequences

- A new game is a module plus its data source; the `add-game` skill holds the checklist.
- A fake game in the unit tests exercises every shared feature without Yu-Gi-Oh! data.
