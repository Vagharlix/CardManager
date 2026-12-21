# Disney Lorcana

The fourth game (v1.0). Data: Lorcast. Module: `games/lorcana/module.ts`.

## Card database

`cards-lorcana.db`. **One card = one printing** (`cards.id` = Lorcast id *crd_…*); `root` = the **normalized full name** (*ariel - on human legs*: reprints, Enchanted, Epic, Iconic and promos share it).

- `lor_cards` (logical card: name, version, `full_name`, type *Action · Song*, `types`, `inks` *Amethyst,Sapphire*, cost, inkable, strength, willpower, lore, move cost, classifications, keywords, text with `{I}` `{E}`… symbols, `deck_limit` 99 / -1);
- `lor_prints` (set *1*…*14* / *P1*…, number *205* / *25ja*, rarity *Super Rare*…, TCGplayer id, `layout` landscape for locations, `image_hint`);
- `lor_legality` (core / infinity: banned / not_legal), `card_meta`, `card_hashes`, view `card_legality` (+ `deck_limit`), view `printings` (*1 #205*), `card_prices`, FTS `lor_cards_fts` (full name, text, classifications), `sync_meta` (`db_version`, `checked_at`, `full_at`, `sets_sig`, `prices_at`).

## Source and updates

- **Lorcast** (`api.lorcast.com/v0`, free, no key, 50–100 ms between requests): `/sets` + `/sets/<code>/cards` (~30 requests, ~5 MB). Real catalogue (Nov 2026): 3,519 printings, 2,741 cards, ~7 s; second pass: 0 writes.
- `games/lorcana/sync.ts`: at launch at most every 24 h, `/sets` (signature); the catalogue on install, *Force*, a new set, or every `FULL_DAYS` = 7 days (legalities, prices); incremental through fingerprints; prices rewritten with the catalogue (USD only). `refreshLorcanaPrices`: *Update prices now*.
- `games/lorcana/import.ts`: logical card = normalized full name (typographic dashes and apostrophes unified); default printing = main set, not Enchanted / Epic / Iconic / promo, the oldest; logical-card legality: banned if one printing is, legal if one is (reprints), Infinity missing = legal; `deck_limit` from the text (*up to 99 copies* → 99, *any number of cards named* → -1); rarities *Super_rare* → *Super Rare*.

## Images

Lorcast AVIF (hint `l/<file>.avif?<v>`) or TCGplayer JPEG (`t/<id>`) when the engine cannot decode AVIF (`utils/avif.ts`, detected at run time; WebKitGTK without libavif); the ~4 cards without a Lorcast image use TCGplayer.

## Search

Inks = cards **playable with these inks** (their inks ⊂ the chosen ones), types (Song included), inkable, classification, cost / strength / willpower / lore; `[data-lor-filters]`, `[data-lor-ink]`, `[data-lor-type]`, `#lor-inkable-filter`, `#lor-classification-filter`.

## Card detail

Full name, printings (Enchanted… named), readable symbols (`{I}` → [Ink], `{E}` → [Exert]…), Core / Infinity, locations in landscape (`layout` landscape).

## Deck

`games/lorcana/deck.ts`: one zone (60+), four per full name (all printings), `deck_limit`, **at most two inks** (`lorcanaIssues`, code `inks`: the two most present inks are kept, ties in alphabetical order); formats core (default), infinity, casual.

## Scan

`games/lorcana/scan.ts`: *205/204 • EN • 1* (also *JA-1*, ZH) → exact printing and language (EN / FR / DE / IT / JA / ZH); otherwise name + version on two lines.

## Tests

`lorcana.test.ts`, `lorcanaLive.test.ts` (`LOR_LIVE=1`); `window.__seedLorcana` feeds the README screenshots.

## Not verified on a device

The real download, AVIF / TCGplayer images on a phone, scanning real cards.
