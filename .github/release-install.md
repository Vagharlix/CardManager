## Installation

Download the file for your system below.

**Coming from Card Manager?** The app is now called Pomegranate and your data is kept. On Android and with the Linux `.deb` / `.rpm`, Pomegranate replaces the old app when you install it. On Windows and macOS, remove the old card-manager app after installing Pomegranate (on Windows, leave "Delete the application data" unchecked: Pomegranate uses the same data).

**Android**: `Pomegranate-…-android-arm64.apk`. Allow installing apps from unknown sources. To update, install it over the previous version without uninstalling it (your data is kept).

**Linux**
- Arch, CachyOS, Manjaro…: `Pomegranate-…-linux-x86_64` (needs the `webkit2gtk-4.1` package), then `chmod +x` it and run it.
- Debian, Ubuntu, Mint…: the `.deb` (`sudo apt install ./file.deb`).
- Fedora, openSUSE…: the `.rpm` (`sudo dnf install ./file.rpm`).
- Otherwise: the `.AppImage` (`chmod +x`, then run it).
- Blank window at launch: `WEBKIT_DISABLE_DMABUF_RENDERER=1 ./Pomegranate-…-linux-x86_64`.

**Windows**: `Pomegranate-…-windows-x64-setup.exe` (or the `.msi`). If SmartScreen shows up: "More info" → "Run anyway".

**macOS (Apple Silicon)**: `Pomegranate-…-macos-arm64.dmg`. The app is not signed: the first time, right-click → Open.

Sync between devices: Settings → Sync, with the same Google account everywhere. Update all your devices: an older version refuses data from a newer one.
