# Prices

Card prices and the value of the collection, for every game. Prices are shown in the chosen currency and **never converted** ([decision 0007](decisions/0007-prices-never-converted.md)).

## What the user sees

- Settings → Prices: currency (`#settings-price-currency`, setting `price_currency`, synced), *Update prices now* (`#prices-update-btn`), last update (`[data-prices-updated]`).
- Card detail: `#card-detail-price[data-price][data-price-foil][data-price-currency]`, value of the copies `[data-copies-value]`, price per printing `[data-printing-price]`.
- Collection: each card's value (`collectionCard.vue`, `[data-card-value]`), the view's total (`[data-view-value]`), sort by value.

## How it works

- Every card database has `card_prices(card_id, printing, currency, normal, foil, source, updated_at)` (`printing` = '' for the card; Yu-Gi-Oh!: printing code or `code@rarity`) and `sync_meta.prices_at`.
- `services/prices.ts`, `GameModule.prices: { currencies, maxAgeDays, perCard?, refresh }`. Reading order: printing + rarity, printing, then card (`pickPrice` / `priceRowFor`); foil when quoted, otherwise normal. `displayCurrency`: the preference if the game provides it, otherwise the game's own (Lorcana: USD only).
- Values: `listCollectionCards` / `listUnrangedCards` / `listContainerCards` / `listBinderSlots` return `value` (`valuesByGroup`).
- `refreshPrices(game)` runs at launch (`app.vue`, after the card database): nothing when `prices_at` is newer than `maxAgeDays`. Full sources go through `cardDataQueue` (never during an import of the same game); per-card sources (`perCard`) stay **outside the queue** (short writes, least recently priced cards first). `refreshCardPrices` updates the open card when its price is missing or too old. `pricesVersion` tells screens to read their values again.
- Sources write rows through `services/priceRows.ts`, a leaf module (see the circular-import pitfall in [architecture.md](architecture.md#known-pitfalls)).

## Sources

| Game | Source | Rhythm |
|---|---|---|
| Yu-Gi-Oh! | YGOPRODeck: Cardmarket € and TCGplayer $ per card, TCGplayer per printing and `code@rarity`, from the full file | weekly (`refreshYgoPrices`) |
| Magic | Scryfall: every printing on a full import (`prices` in `SCRYFALL_KEYS`); owned cards in batches of 75 (`POST /cards/collection`) | with the catalogue, per batch |
| Riftbound | RiftHunt `/bulk/prices` | daily |
| Lorcana | Lorcast, with the catalogue | with the catalogue (USD only) |
| Pokémon | TCGdex REST card by card: Cardmarket € (`trend`, `trend-holo`), TCGplayer $ (`normal`, or `holofoil` for a holo rare; foil = `reverse-holofoil`) | at most `PRICE_BATCH` = 1,500 per pass |
