# 0010: Scan cards in every language of a game

Status: accepted (v1.1.0, Dec 2026)

## Context

A Japanese Emonga (M4-030) was not recognized. The owner asked that detection work for every language a game's cards are printed in.

## Decision

The ML Kit Latin, Japanese, Korean and Chinese models are bundled, and Pokémon gets an optional Asian catalogue (see [scan.md](../scan.md), [pokemon.md](../pokemon.md)).

## Options rejected

- **Translated Magic names (MTGJSON, 52 MB).** Set aside for now: old foreign Magic cards are recognized by their English name only.
- **Thai and Cyrillic.** ML Kit reads neither.

## Consequences

- The APK carries about 12 MB more of models.
