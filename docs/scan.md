# Scan

The scan adds cards to the collection by pointing the phone's camera at them. It runs on Android, offline, with ML Kit text recognition ([decision 0010](decisions/0010-scan-every-card-language.md) for languages).

## What the user sees

- Access: the middle button of the tab bar (`[data-tab=scan]`, Android only) or `#scan-open-btn` in `/collection` (desktop), route `/scan`.
- Each recognized card is added with the game's defaults and listed in the session (`components/ScanSessionItem.vue`, `[data-scan-entry]`, `[data-scan-count]`), with undo (`[data-scan-undo]`).
- In the session list the user can pick the rarity when the printing has several (`[data-scan-rarity-select]`), toggle 1st edition (`[data-scan-first-edition-toggle]`) and change the language (`[data-scan-language-select]`). The language saved is the one read, otherwise the game's default (`[data-scan-language]`).
- Manual mode: `#scan-auto-add` off → `#scan-add-btn`.
- A card from an edition that is not installed (an Asian Pokémon card without the Asian catalogue) shows `ScanEditionHint.vue` (`[data-scan-edition-hint][data-edition]`) with *Download* (`#scan-edition-download`) or dismiss (`#scan-edition-dismiss`).
- **Diagnostics** (bug button at the top of the scan screen): `#scan-debug` shows whether the camera is on, frames analysed, OCR time, image size, zoom, text read and the result.

## Pipeline

1. Rear camera in the WebView (`useRearCamera`, requested in 4K, same permission as the QR scanner).
2. Every ~250 ms, a JPEG (`toBlob`) of the aiming frame plus a 15 % margin (`frameCrop()` reverses `object-cover`), at 1600 px.
3. `invoke('plugin:card-scanner|recognize', { image, script })` → text lines and positions (ML Kit).
4. `identifyCard(game, lines)` (the game's engine, `canScan(game)`).
5. `ScanStabilizer`: a card is added after two identical frames, and again only after it left the frame for three frames (to scan several copies in a row).
6. `addCard` with the game's defaults; rarity and 1st edition are then set through `updateCard`.

## Reading the small print

When the whole card does not give the printing, the game's **zone** where the number is printed (`GameModule.scanZones`, fractions of the card: Riftbound and Magic bottom left, Yu-Gi-Oh! under the artwork on the right and the passcode bottom left, Pokémon bottom left and bottom right) is cropped (`frameCrop(zone)`, 6 % margin, zones wider and taller than the printed line since the card does not always fill the frame), **enlarged** to 1600 px (`grab(…, upscale)`), turned grey with stretched contrast (`utils/imageEnhance.ts`, `enhanceForOcr`, tested), read again, and its lines are appended below the card's (`withZoneLines`: never taken for the name). One zone per frame, in turn when there are several. This came from a bug report where the line *SFD • 227/221* was never read on a 719 px frame.

## Scripts and languages

- The `card-scanner` plugin bundles the ML Kit **Latin, Japanese, Korean and Chinese** models (`com.google.mlkit:text-recognition-{japanese,korean,chinese}:16.0.1`, ~4 MB each; the last three also read Latin). `services/scan/scripts.ts`: a game's scripts are Latin plus those of its languages (`scriptsFor`); `ScriptRotation` keeps a script while it recognizes and rotates after two failed frames; enlarged zones are always read in Latin. ML Kit reads **neither Thai nor Cyrillic**: those cards are recognized only by what they print in Latin.
- Names in every script: `normalizeName` (NFKD, Latin accents removed, NFC, `\p{L}\p{N}`), `nameCandidates` (CJK lines from two characters). Engines with English names only (Yu-Gi-Oh!, Magic, Lorcana, Riftbound) use `latinNameCandidates`, so a Japanese name never passes for a misread English one.
- `guessLanguage` (`services/scan/language.ts`): kana → ja, hangul → ko, ideographs → `chineseVariant` zh / zh-tw from characters that differ (对/對, 伤/傷…), Indonesian by common words. `identifyCard` uses it when the game's engine reads no language, among the game's languages, only when the text clearly leans one way.
- **1st edition**: `detectFirstEdition` (*1st Edition*, *1re Édition*, *1. Auflage*, *1a Edizione*, *1ª Edición*, *1ª Edição*, OCR confusions l/I/1) → `Identified.firstEdition`. The mark is small: a card seen with it on one of the last four frames keeps it.
- **Rarity**: on add, `printingRarities(printingId)`; one → saved; several → chosen in the session list.

Each game's identification (printed codes, numbers, names) is in its document.

## Plugin

`src-tauri/plugins/card-scanner`: a minimal Rust crate (registers `app.cardmanager.cardscanner.CardScannerPlugin`) and Kotlin with **ML Kit text-recognition 16.0.1 bundled** (offline). An **Android-only** dependency (`[target.'cfg(target_os = "android")'.dependencies]`, `#[cfg(target_os = "android")]` in `lib.rs`), capability `capabilities/android.json`. Commands not defined in Rust are routed to Kotlin by Tauri.

## Testing

In test mode the page exposes `window.__scanFeed(lines, zoneLines?)`, which feeds the real pipeline without camera or ML Kit (end-to-end scenarios `scan` and `scan-languages`). See [app/test/README.md](../app/test/README.md) and [e2e/README.md](../e2e/README.md).

## Not verified on a device

Real reading by the Japanese, Korean and Chinese models, time per frame, the small bottom line, 1st edition and the zone crop; real Magic, Riftbound (bottom line assumed to be *OGN • 030/298*), Lorcana and Pokémon cards.
