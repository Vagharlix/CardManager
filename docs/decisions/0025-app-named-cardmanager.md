# 0025: The app is named CardManager everywhere

Status: accepted (20 Dec 2026)

## Decision

The app's one name is *CardManager*: the name under the icon, the window, the Windows and macOS installers, the release titles and file names (`CardManager-vX.Y.Z-…`), About and the README. `productName` is `CardManager`.

What identifies the installation stays: the identifier `com.card-manager.app` (data folder, Android package), the executable `card-manager` (`mainBinaryName`), the `.deb` and `.rpm` package name (`card-manager`, derived from `productName`), the backup and sync formats.

The Windows installers take over the previous installation:

- MSI: `upgradeCode` is pinned to the code the old `productName` produced, so a new `.msi` upgrades the old one.
- NSIS: `src-tauri/windows/installer-hooks.nsh` silently uninstalls the old `card-manager` entry before installing. The silent uninstall keeps the data.

## Options rejected

- **Card Manager**, with a space: it differed from the repository and the header.
- **Keeping `card-manager` under the icon**: three names for one app.

## Consequences

- On macOS, the new `CardManager.app` sits next to an old `card-manager.app`, which the owner deletes by hand once.
