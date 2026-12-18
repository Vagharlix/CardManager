# Backups

A backup is a JSON file of the user's data, independent of Google. The same restore point protects a backup import and a sync merge.

## What the user sees

Settings → Backup: *Export* (`#backup-export`), *Import* (`#backup-import`, confirmed by `#backup-import-confirm`), *Export CSV* (`#backup-csv`), *Restore* (`#backup-restore`, `[data-restore-point]`).

- Importing **replaces** the local data; the state before the import is kept and *Restore* returns to it while keeping the current one, so it can be redone.
- After an import or a restore, `useDeviceSync().dataChanged()` remounts the page.

## Format

- `services/backup.ts`, `exportBackup()`: the device-sync snapshot (the same tables as `SYNC_TABLES`, without `sync_state`) plus `kind: 'card-manager-backup'` and the schema version. It contains the collection, storage, decks, received collections and the synced settings.
- `importBackup(text)` runs `repairTables`, keeps the current state in `sync_state.backup`, then applies the snapshot in one transaction. A file from a newer app raises `BackupError('NEWER')`; an invalid file is refused. There is no size limit.
- `restoreLastBackup()` swaps the current state with `sync_state.backup` (the same restore point the sync takes before each merge).
- `exportCollectionCsv()`: one row per copy, names read from each game's card database; `csvCell` escapes `"`, `,`, `;` and new lines.

## Files

- Official plugins `dialog` (~2.6) and `fs` (~2.5), chosen to stay on Tauri 2.11 ([decision 0016](decisions/0016-stay-on-tauri-2-11.md)). Capabilities `dialog:allow-save/open`, `fs:allow-write/read-text-file` (the path chosen in the dialog is allowed automatically).
- On Android the dialog returns a `content://` URI; this is **not verified on a device**.
