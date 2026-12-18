# RCA: "database is locked" while installing a game (v1.0.0 → v1.0.1)

## Symptom

On a phone, installing Lorcana and Pokémon stopped halfway with *database is locked* (SQLite code 5), every time; *Retry* did not help. On a PC, only when other databases were busy at the same time.

An earlier bug of the same family (Nov 2026): device sync failed on the second device, the one that merges the other's data.

## Cause

tauri-plugin-sql opens up to ten sqlx connections per database and lends them in turn.

1. **Concurrent queries**: the statements of one transaction (`BEGIN` … `COMMIT`) landed on different connections. Fixed first by serializing queries per database in `useDatabase` (`serialized()`, one at a time).
2. **Successive queries**: serializing was not enough. sqlx returns a connection to the pool in a task spawned **after** the response (with a ping); a query arriving before that finds the queue empty and the pool opens another connection. Once there are two, queries alternate: an import's `BEGIN` on one, half of the `INSERT`s on the other, outside the transaction, waiting for the write lock → *database is locked* after the 5 s `busy_timeout`.

Probe: 0 connection switches over 3,000 queries at rest, about one in three with activity on three other databases. The slower phone fell into the window on every install.

## Fix (v1.0.1, 30 Nov 2026)

`src-tauri/src/db_pool.rs`: `useDatabase` calls `db_single_connection` right after each `Database.load` (migrations done) → a sqlx pool of **one** connection with the same options (foreign keys, 5 s busy timeout) and **without** `max_lifetime` or `idle_timeout` (sqlx otherwise closed a connection returned to the pool after 30 minutes, even in the middle of a transaction).

Verified on a PC with the real catalogues while other databases were busy: Lorcana 3,519 printings (~22 s), Pokémon 21,432 (~61 s), no error.

## Why the tests missed it

Unit tests use a single `node:sqlite` connection: the pool does not exist there. Only the end-to-end suite, on the real app, can reproduce it.

## Guards

- End-to-end `db-transaction`: concurrent queries, then a backup export and re-import (`window.__txProbe`).
- End-to-end `db-connection`: `window.__dbConnectionProbe(3000)`; 3,000 writes on the Lorcana database while three other databases work stay on the same connection (TEMP table), then a cancelled transaction of 1,000 writes leaves nothing.
- `cargo test --lib db_pool`: the default pool switches connections, the one-connection pool never does.
- Rule ([AGENTS.md](../../AGENTS.md#transaction-boundaries)): never `Database.load` outside `useDatabase()`.
