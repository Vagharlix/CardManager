# 0004: Device sync through Google Drive

Status: accepted (Nov 2026)

## Context

The owner uses the app on a PC and a phone and wants the same collection on both, without running a server.

## Decision

One file in the app's hidden Drive folder (`appDataFolder`), a three-way merge with a local base, conditional writes (ETag / `If-Match`) and a restore point before each merge. The model follows kechimochi (see [sync.md](../sync.md)).

## Options rejected

- **A project server.** It needs hosting.
- **Tombstones.** The merge base is enough to see deletions.

## Consequences

- A refused write is merged again, never overwritten.
- Adding a `user/` migration bumps `USER_SCHEMA_VERSION`; a device on an older version refuses to sync until it is updated.
