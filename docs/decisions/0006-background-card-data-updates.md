# 0006: Card databases update in the background, even on first install

Status: accepted (Nov 2026)

## Context

The first install of a game used to show a blocking screen while its catalogue downloaded.

## Decision

Everything happens in the background for every game, the first install included. Only what changed is written (fingerprints). Cards stay readable during an update, which is one transaction (see [card-data-updates.md](../card-data-updates.md)).

## Consequences

- Search and the deck's search show a pending state with progress during a first install.
- Heavy writes go through `cardDataQueue`, one at a time.
