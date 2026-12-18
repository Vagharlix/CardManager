# 0012: One card per printing, grouped by a logical card

Status: accepted (Nov 2026)

## Context

Magic, Riftbound, Lorcana and Pokémon have many printings of the same card, each with its own image, rarity and price.

## Decision

`cards.id` is the source's printing id; the logical card (`card_meta.root`) groups the printings for deck limits, collection grouping and share matching. Ids stay stable across updates because the collection, decks, storage and shares reference them.

## Consequences

- A source that changes its ids needs a migration of the references in `user.db`.
