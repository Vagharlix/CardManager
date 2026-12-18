# Sharing

Sharing shows another player my collection and what I offer for trade; they see it crossed with their own (*you have ×n* / *missing*). There is no server ([decision 0003](decisions/0003-serverless-sharing.md)).

## What the user sees

- **Show**: a display name (`#share-owner-input`, setting `share_owner_name`), an option *for trade only*, *Generate* (`#share-generate-btn`), then the code (`[data-share-code]`) and an animated QR code (`#share-qr[data-qr-frames]`), and *Copy the code*.
- **Receive**: paste a code (`#share-import-input`, `#share-import-btn`) or scan the animated QR (Android). The received collection (`#shared-view`, `.shared-card[data-shared-qty][data-mine]`) can be filtered to missing cards (`#shared-only-missing`), saved (one per game and player; a new share from the same player replaces it) and deleted (`#shared-delete-btn`).
- Face to face → animated QR; remotely → the code sent through any messenger and pasted on the other side. No online relay, local Wi-Fi or Bluetooth.

## Format

- `services/share/codec.ts`: `CMSHARE1:` + base32(deflateRaw(binary)). The binary holds the game, name and date, then for each card (sorted) the id delta, quantity and for-trade quantity as varints. Upper-case base32 fits the QR **alphanumeric** mode (the densest) and survives copy and paste (decoding ignores case and spaces). About 5.7 characters per card: 1,000 cards ≈ 5.7k characters.
- Numeric ids (Yu-Gi-Oh! passcodes) use `CMSHARE1`. Non-numeric ids (Magic uuids, text ids) use **`CMSHARE2:`**: sorted ids, common prefix + remainder in UTF-8 (~37 characters per Magic card). The encoder keeps v1 whenever every id is numeric.
- A code from a newer version, a damaged code or a refused id raises `ShareCodeError`. There is no limit on the number of cards.

## Animated QR

- `services/share/frames.ts` splits the code into frames `CMSQ:<batch>:<i>:<n>:<chunk>` (~700 characters, a sparse QR) shown in a loop at four frames per second. `FrameAssembler` puts them back together in any order; the batch is an FNV fingerprint so two shares never mix. The chunk is the code without `CMSHARE1:` (v1, compatible with earlier versions) or without `CMSHARE` (`2:…`). 1,000 Yu-Gi-Oh! cards ≈ 9 frames (~2 s), 5,000 ≈ 36 (~9 s); 1,000 Magic cards ≈ 40 frames. A complete code scanned directly is accepted too.
- **Scanner** (`QrScanner.vue`, Android only, detected by the user agent): `getUserMedia` rear camera in the WebView, `BarcodeDetector` when available, otherwise `jsQR`, about ten decodes a second. The permission goes through the official **barcode-scanner** plugin (mobile-only Rust dependency + `capabilities/mobile.json`): it declares `CAMERA` in the manifest and provides `requestPermissions()`; `wry` then grants `VIDEO_CAPTURE` to the WebView. Its `scan()` is **not** used (it stops at the first QR, unsuitable for an animated one).
- The Tauri CLI refuses a major or minor gap between a plugin's crate and npm package: `tauri-plugin-barcode-scanner = "~2.4"` (Cargo) and `@tauri-apps/plugin-barcode-scanner ~2.4.6` (npm) move together.

## Service

`services/share/index.ts`: `buildMyShare` / `shareCode` (for-trade option, remembered name), `resolveShare` (names, grouped artworks, matching by logical card), `saveShare` (replaces for the same player), `listSavedShares` / `loadSavedShare` / `deleteSavedShare`.

## Not verified on a device

Scanning the animated QR with a real phone camera.
