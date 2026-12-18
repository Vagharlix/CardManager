# Device sync

Device sync keeps the collection, storage, decks and shared settings the same on a computer and a phone, through one file in the hidden app folder of the user's Google Drive ([decision 0004](decisions/0004-device-sync-through-google-drive.md)). The model follows kechimochi (github.com/Morgawr/kechimochi, `src-tauri/src/sync_*.rs`): one published state in `appDataFolder` (scope `drive.appdata`), conditional writes (ETag), a three-way merge with a local base, and a restore point before each merge. A desktop OAuth client (loopback 127.0.0.1 + PKCE) and an Android client (Identity `AuthorizationClient`, package + signing-key SHA-1) of the same Google Cloud project see the same `appDataFolder`.

## What the user sees

- Settings → *Synchronisation* (first section): `#gsync-connect`, `#gsync-now`, `#gsync-disconnect`, `[data-gsync-email]`, `[data-gsync-last]`.
- A sync runs at launch (`app.vue`, `useDeviceSync().run(silent)`, not in test mode) and quietly when the user returns to the app (`watchForeground()`, `visibilitychange`, at most every 2 minutes, 1.5 s after the return). When the local data changed, `epoch` is incremented and `NuxtPage :page-key` remounts the page.
- Disconnecting forgets the account **and** the base: a new connection starts from a union, so nothing is deleted.
- An unexpected error shows its raw message (`syncErrorMessage`); `google_request` returns the whole chain of causes on a network error.

## Merge

`services/userSync/`:

- `tables.ts`: `SYNC_TABLES` (parents before children, key, timestamp column, filter, `replaceOnUpdate` for secondary unique keys, foreign keys). Synced settings (`SYNCED_SETTING`): share name, favourite game, *Which game?* window, price currency, enabled games, each game's add defaults (condition, language) and editions; not the image cache limit nor `last_seen_version`, which belong to the device. **`USER_SCHEMA_VERSION` = the number of `user/` migrations** (a test checks it).
- `merge.ts` (pure): `mergeTables(base | null, local, remote)`, row then column. Changed on one side → taken; missing on one side and present in the base → deleted; true conflict → most recent timestamp, otherwise the remote; an edit beats a deletion; no base (first sync) → union. `repairTables` restores the rules: foreign keys, storage of a removed card, one card per binder slot (the published one wins), one received collection per player, stored copies ≤ quantity, `trade_qty` ≤ quantity.
- `snapshot.ts`: `takeSnapshot` / `applySnapshot` (one transaction; columns unknown locally are ignored; columns missing from an older snapshot are unchanged).
- `index.ts`: `syncNow(transport)`: snapshot + base + published state → merge → restore point (`sync_state.backup`) → apply → conditional publish (refused = merge again, four attempts) → new base. `SyncTransport { pull, push(snapshot, expectedVersion), version? }`; `MemoryTransport` for tests. A state published by a newer app → `SyncError('REMOTE_NEWER')`.
- No tombstones: the merge base is enough to see deletions (main tables have `deleted_at`, links are deleted outright).
- **Nothing to do**: when the published version equals `sync_state.base_version` and nothing changed locally since the base, the sync stops at once (no download, no rewrite of the base). `push` returns `{ ok, version }`: on Drive, the version comes from the `PUT …?fields=etag` response (the one actually written, never a concurrent one); after a creation the version is unknown (`null`) and read at the next sync. `useDatabase` counts writes to `user.db` (`utils/userWrites`); the sync writes through `uncounted(db)`.

## Google account

`services/userSync/google.ts`:

- **Desktop**: installed-app flow: `oauth_loopback_start` (free port on 127.0.0.1) → browser (opener plugin) on accounts.google.com with PKCE S256 + `state` → `oauth_loopback_wait` reads `?code` → token exchange (`oauth2.googleapis.com/token`, desktop client id and secret). The refresh token is kept in `sync_state.google_account` and renewed automatically; `invalid_grant` → account forgotten (`NOT_CONNECTED`).
- **Android**: local plugin `google-auth` (Play Services `AuthorizationClient`, scopes `drive.appdata` + `userinfo.email`), recognized by the package `com.card_manager.app` + the release key's SHA-1; the token is asked again without a screen (`allowInteraction: false`).
- Every request goes through the Rust command `google_request` (no CORS; anything other than `https://oauth2.googleapis.com/` or `https://www.googleapis.com/` is refused) and the shared HTTP client (`src-tauri/src/http.rs`), which keeps connections open (six requests: 1.0 s → 0.3 s measured from a server, far more on a phone).

## Drive transport

`services/userSync/drive.ts`: one file `card-manager-sync.json` in `appDataFolder`. Read: ETag through **API v2** (`/drive/v2/files/{id}?fields=etag`; v3 has no ETag) before and after the download. Write: `PUT /upload/drive/v2/files/{id}` + `If-Match` → **412** when another device wrote first → merge again. Creation: if two devices create at the same time, the most recent deletes its own. Version = `fileId|etag`. `cloud.ts`: `syncWithGoogle()` + `lastSync()` (`sync_state.last_sync`).

## Builds and secrets

- The desktop build needs `VITE_GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_SECRET` (desktop client; GitHub secrets `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`) at `nuxt generate`. `release.yml` passes them ([decision 0005](decisions/0005-google-desktop-secret-in-builds.md)): the secret is readable in the public executable, which Google accepts for an installed app. On abuse: regenerate it in Google Cloud, then update the GitHub secret.
- Without them (local development, end-to-end tests) the desktop shows *Not available in this version*; Android works anyway (identified by package + SHA-1). The `GOOGLE_ANDROID_CLIENT_ID` secret is unused.
- Google Cloud project `card-manager-513909`, consent screen in testing mode (test users).

## Not verified on a device

Google sign-in and a round trip through Drive between a computer and a phone.
