# 0015: One SQLite connection per database

Status: accepted (v1.0.1, 30 Nov 2026)

## Context

Installing Lorcana and Pokémon failed with *database is locked* on a phone (see [the RCA](../history/DATABASE-LOCKED-RCA.md)).

## Decision

`db_single_connection` replaces the sql plugin's pool after its `load` with a pool of one connection.

## Options rejected

- **Serializing queries alone.** Not enough: the pool still opened a second connection between two queries.
- **Retrying on error.** It would hide writes made outside their transaction.

## Consequences

- Every query goes through `useDatabase()`; the `db-connection` end-to-end scenario guards it.
