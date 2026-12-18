# 0007: Prices in the chosen currency, never converted

Status: accepted (v1.0.0, Nov 2026)

## Context

Sources quote prices in euros (Cardmarket) and dollars (TCGplayer), and not every source has both.

## Decision

The preferred currency when the game provides it, otherwise the game's own currency (Lorcana: USD only). No exchange rate.

## Options rejected

- **Converting with an exchange rate.** A converted price is not a market price, and it needs another data source.

## Consequences

- A Lorcana price always shows in dollars.
