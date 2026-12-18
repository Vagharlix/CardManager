# Card data updates

Each game has its own card database (`cards-<game>.db`), downloaded from the game's source and kept up to date by the app. This document is the contract shared by every game; each game's document gives its source and rhythm.

## What the user sees

- Everything happens **in the background, even the first install of a database, for every game** ([decision 0006](decisions/0006-background-card-data-updates.md)). There is no blocking screen.
- A shared badge `[data-card-update]` shows the game's name while it updates (`[data-first-install]` during an install). Cards stay readable during an update: it is one transaction and the previous database stays readable until the `COMMIT`.
- During a first install, search and the deck's search panel show `CardDataPending.vue` (`[data-card-data-pending]`, with progress) instead of "nothing found".
- On failure, a notification offers *Retry*; otherwise the next launch or Settings → *Check for updates* tries again.
- Settings → Card database shows the local version (YGOPRODeck number, or the date of the last update), *Check for updates*, *Download everything again* (`force`), and the report of the last update as a notification (`CardDataReport`: new / changed / removed), with progress in `[data-sync-status]`.

## How it works

- The router `syncCardData` (`services/cardData.ts`) sets `syncingGame` / `syncFirstInstall` and, after a successful install, increments `cardDataInstalled` (part of the page key in `app.vue`, so the page reads its cards again). The sources (`syncYgo`, `syncMtg`, `syncRiftbound`…) do not handle display.
- **One update at a time**: `syncCardData` queues requests, so switching game during an update still downloads the new game's database afterwards. Heavy writes (updates, full price refreshes) go through `cardDataQueue`, one at a time and never during an import of the same game.
- **Write only what changed**: each source computes a fingerprint (`utils/hash.ts`, cyrb53) of what it writes and compares it with `card_hashes`; only new or changed cards are written and missing ones are deleted. A database from before fingerprints is rewritten once.
- **One transaction per import or update**: data, logical cards, full-text index and `sync_meta` (version, dates) commit together; on error `ROLLBACK` keeps the previous database intact. Follow-up work (image hints sent to Rust, notifications) runs after the `COMMIT`.
- `CardDataSource.sync` returns a `CardDataReport { changed, removed }`.
- Optional editions (`GameModule.cardData.editions`, e.g. Pokémon's Asian catalogue) are settings of the game; hiding one keeps the cards that are in the collection.

## Respecting the sources

- Requests go through the Rust commands `card_data_get` / `card_data_post` with the project's User-Agent (no personal data); allowed hosts are listed in `card_sources::card_data_url_allowed` (exact URLs for POST).
- Pauses between pages, retries on 429 and 50x, and each source's own limits (at most one RiftHunt catalogue download a day).

## Rhythm per game

| Game | Check | Full catalogue |
|---|---|---|
| [Yu-Gi-Oh!](yu-gi-oh.md) | every launch (`checkDBVer`) | when the version changes, compared card by card |
| [Magic](magic.md) | after 7 days, incremental | every 90 days, on install, *Force* or `needs_full` |
| [Riftbound](riftbound.md) | at most every 24 h | when the sets change or every 30 days |
| [Lorcana](lorcana.md) | at most every 24 h | on a new set or every 7 days |
| [Pokémon](pokemon.md) | at most every 24 h | on a new or completed set or every 30 days |
