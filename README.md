<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="128" alt="CardManager logo: a fan of three cards on a violet disc">
</p>

<h1 align="center">CardManager</h1>

<p align="center">
  <b>Your trading card collection on your computer and phone: Yu-Gi-Oh!, Magic: The Gathering, Riftbound, Disney Lorcana and Pokemon.</b><br>
  Know where every card is stored, build decks that follow each game's rules, scan cards with your phone, see what your collection is worth and share it with friends. No account needed.
</p>

<p align="center">
  <a href="https://github.com/Vagharlix/CardManager/releases/latest"><img alt="Latest version" src="https://img.shields.io/github/v/release/Vagharlix/CardManager?label=version&color=7d8cf0"></a>
  <a href="https://github.com/Vagharlix/CardManager/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/Vagharlix/CardManager/total?label=downloads&color=7d8cf0"></a>
  <a href="#install-in-30-seconds"><img alt="Windows, macOS, Linux, Android" src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Android-222637"></a>
  <a href="#five-games-one-app"><img alt="5 games" src="https://img.shields.io/badge/games-5-7d8cf0"></a>
  <a href="#works-offline"><img alt="No account" src="https://img.shields.io/badge/account-none-222637"></a>
  <a href="https://github.com/Vagharlix/CardManager/actions/workflows/checks.yml"><img alt="Build" src="https://img.shields.io/github/actions/workflow/status/Vagharlix/CardManager/checks.yml?branch=dev&label=build"></a>
</p>

<p align="center">
  <a href="#install-in-30-seconds">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#first-steps">First steps</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="https://github.com/Vagharlix/CardManager/issues">Report a bug</a>
</p>

<p align="center">
  <img src="docs/assets/hero.jpg" width="900" alt="CardManager on desktop: the whole Yu-Gi-Oh! collection with its value, next to the list of binders and boxes">
</p>

## Install in 30 seconds

| System | Download from the [latest release](https://github.com/Vagharlix/CardManager/releases/latest) |
| --- | --- |
| **Android** | `CardManager-vX.Y.Z-android-arm64.apk`, then open it (allow installing unknown apps if your phone asks) |
| **Windows** | `CardManager-vX.Y.Z-windows-x64-setup.exe` |
| **macOS** (Apple Silicon) | `CardManager-vX.Y.Z-macos-arm64.dmg` |
| **Linux** | `CardManager-vX.Y.Z-linux-x86_64` (a single file, for Arch, CachyOS…), or the `.deb`, `.rpm` or `.AppImage` |

To update, install the new version over the old one: your collection stays.

## Features

### Five games, one app

<p align="center">
  <img src="docs/assets/games-ygo.jpg" width="160" alt="Yu-Gi-Oh! cards in the search">
  <img src="docs/assets/games-mtg.jpg" width="160" alt="Magic: The Gathering cards in the search">
  <img src="docs/assets/games-riftbound.jpg" width="160" alt="Riftbound cards in the search">
  <img src="docs/assets/games-lorcana.jpg" width="160" alt="Disney Lorcana cards in the search">
  <img src="docs/assets/games-pokemon.jpg" width="160" alt="Pokemon cards in the search">
</p>

Yu-Gi-Oh!, Magic: The Gathering, Riftbound, Disney Lorcana and the Pokemon TCG. Each game has its own card database, search filters, deck rules and scanner; everything else works the same way for all of them. Pick the games you play in *Settings → Games*, the others stay out of the way.

Card data is downloaded once from free public sources and kept up to date in the background.

### Every card in its place

<p align="center">
  <img src="docs/assets/binder.jpg" width="760" alt="A binder page with nine Yu-Gi-Oh! cards in its pockets, next to the list of binders and boxes">
</p>

Binders with real pages and pockets, deck boxes and bulk boxes. Every copy knows where it is, and the *Unsorted* view lists what is left to put away.

- **Your whole collection** in one view, with search and sorting by name, quantity, value or date added.
- **Each copy**: condition, language, rarity, 1st edition, and how many you keep for trade.
- **Storage per game**: a box can hold one game, several, or any of them.

### Decks that follow the rules

<p align="center">
  <img src="docs/assets/deck.jpg" width="900" alt="A 40-card Yu-Gi-Oh! deck with a warning for a card forbidden in the TCG format">
</p>

Each game's deck rules are checked while you build: deck size and zones, copies per card, banlists and formats, Magic Commander and color identity, Riftbound legends and champions, the two inks of Disney Lorcana, ACE SPEC and Radiant cards in Pokemon. When the deck is ready, *Store* moves the copies you own into a deck box and tells you what is missing.

### Scan your cards

On Android, point the camera at a card: the set code or collector number is read on the phone, and the card is added with its exact printing, language, rarity and 1st edition. Works for the five games. Nothing is sent anywhere.

### Prices and collection value

<p align="center">
  <img src="docs/assets/mtg-card.jpg" width="900" alt="Black Lotus with its price and its printing, over a Magic collection showing its value">
</p>

Prices for every game from Cardmarket and TCGplayer, in euros or dollars, normal and foil, refreshed automatically. See what each card, each binder and the whole collection is worth.

### Share with friends

<p align="center">
  <img src="docs/assets/share.jpg" width="900" alt="The share screen with an animated QR code and the share code">
</p>

Show your collection and what you have for trade with an animated QR code, face to face, or a code sent by message. Your friend sees it next to their own collection: what they also have and what they are missing. No server involved.

### Made for phones too

<p align="center">
  <img src="docs/assets/phone-collection.jpg" width="250" alt="The collection on a phone">
  <img src="docs/assets/phone-card.jpg" width="250" alt="A card's details on a phone, with its copies and where they are stored">
  <img src="docs/assets/phone-deck.jpg" width="250" alt="A deck on a phone">
</p>

The same app on Android and on the desktop, with a layout for each screen size, from small phones to foldables and tablets.

### Sync and backups

- **Sync** your computer and your phone through your own Google Drive, in a hidden app folder only CardManager can see. Optional.
- **Backups**: save everything to a file and restore it, or export your collection as a CSV file for a spreadsheet.

### Works offline

Card databases are stored on your device and images are kept once viewed: the search, your collection and your decks work without internet. No account, no ads, no tracking. The internet is only used to download card data, images and prices, to check for app updates, and for the optional Google sync.

### Everything else

- Rulings for Magic and Riftbound cards.
- Add many cards at once from the search.
- Light and dark themes.
- *What's new* after each update, and *Check for updates* in *Settings → About*.

## First steps

1. **Pick your game** at the top of the screen. Its card database downloads in the background.
2. **Search** for a card and add it to your collection, or scan it on Android.
3. **Create your storage**: binders, deck boxes, bulk boxes. Put cards away from the *Unsorted* view.
4. **Build a deck** in *Decks*. Warnings show what breaks the rules of the chosen format.
5. **Share** your collection from the *Share* tab.

## FAQ

<details>
<summary><b>My phone blocks the installation</b></summary>

Android asks for permission the first time you install an app outside the Play Store. Allow it for the app you used to open the file (Files, Chrome…), then open the APK again.
</details>

<details>
<summary><b>Android says the app can't be updated</b></summary>

The installed app was signed with a different key (for example a test build). Save a backup in *Settings → Backup*, uninstall the old app, install the new one, then import the backup.
</details>

<details>
<summary><b>Windows says "Windows protected your PC"</b></summary>

The app is not signed with a paid certificate. Click *More info*, then *Run anyway*.
</details>

<details>
<summary><b>macOS will not open the app</b></summary>

The first time, right-click the app and choose *Open*. If macOS still refuses:

```bash
xattr -cr /Applications/CardManager.app
```
</details>

<details>
<summary><b>Which Linux file should I use?</b></summary>

- Arch, CachyOS, Manjaro…: the single file `CardManager-…-linux-x86_64` (it needs the `webkit2gtk-4.1` package). Make it executable, then run it:

  ```bash
  chmod +x CardManager-*-linux-x86_64
  ```
- Debian, Ubuntu, Mint…: the `.deb` (`sudo apt install ./CardManager-*.deb`).
- Fedora, openSUSE…: the `.rpm` (`sudo dnf install ./CardManager-*.rpm`).
- Otherwise: the `.AppImage` (`chmod +x`, then run it).

If the window stays blank, start it with `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
</details>

<details>
<summary><b>Where is my collection, and how do I move it to another device?</b></summary>

Everything is stored on your device. To use it on another one, either turn on the sync with the same Google account on both (*Settings → Sync*), or save a backup file in *Settings → Backup* and import it on the other device.
</details>

<details>
<summary><b>Where do the cards and prices come from?</b></summary>

From free public databases: YGOPRODeck (Yu-Gi-Oh!), Scryfall (Magic), RiftHunt (Riftbound), Lorcast (Disney Lorcana) and TCGdex (Pokemon). Prices are those of Cardmarket and TCGplayer, as provided by these sources.
</details>

<details>
<summary><b>What about iPhone?</b></summary>

Not planned.
</details>

## Report a bug or suggest an idea

Open an [issue](https://github.com/Vagharlix/CardManager/issues) with a screenshot and your version (shown in *Settings → About*).

## Documentation

- [Contributing](CONTRIBUTING.md): set up, build and test, pull requests, releases, app icon, README screenshots.

## Built with AI

CardManager was created with the help of AI.

I reviewed every plan and set the direction for how the program works.

The logo is AI-generated. If you are an artist and want to contribute to open source, feel free to make a real logo.

## License

The code is under the [MIT License](LICENSE). Card data, images and trademarks belong to their owners (see below).

## Credits

- Card data and images: **[YGOPRODeck](https://ygoprodeck.com)**, **[Scryfall](https://scryfall.com)**, **[RiftHunt](https://rifthunt.com)**, **[Lorcast](https://lorcast.com)**, **[TCGdex](https://tcgdex.dev)**.
- Riftbound rulings: the **[Riftbound FAQ](https://riftboundfaq.com)** (CC BY-SA 4.0).
- Prices: **Cardmarket** and **TCGplayer**, through these sources.
- Text recognition: **Google ML Kit**, on the device.
- Built with **[Tauri](https://tauri.app)** and **[Nuxt](https://nuxt.com)**.

---

<sub>For personal use. CardManager is an unofficial fan project, not affiliated with, sponsored or endorsed by Konami, Wizards of the Coast, Riot Games, Disney, Ravensburger, Nintendo, Creatures, GAME FREAK or The Pokemon Company. Yu-Gi-Oh! is a trademark of Konami. Magic: The Gathering is a trademark of Wizards of the Coast LLC. Riftbound is a trademark of Riot Games. Disney Lorcana is a trademark of Disney and Ravensburger. Pokemon is a trademark of Nintendo, Creatures and GAME FREAK. Card images belong to their owners.</sub>
