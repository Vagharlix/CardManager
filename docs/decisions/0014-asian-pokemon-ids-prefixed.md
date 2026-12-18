# 0014: Asian Pokémon printings are prefixed asia-

Status: accepted (v1.1.0, Dec 2026)

## Context

TCGdex reuses international ids in its Asian catalogues (*neo1-001*).

## Decision

Asian printings get the prefix `asia-`, their logical cards `pka_…`, and they are never legal in Standard or Expanded.

## Consequences

- International and Asian printings coexist in one database without collisions.
