import type { GameModule } from './index'
import { mtgGame } from '~/services/game/mtg'
import { mtgDeckEngine } from '~/services/deck/mtg'
import { mtgSearchEngine } from '~/services/search/mtg'
import { getMtgDetail } from '~/services/card/mtg'
import { identifyMtg } from '~/services/scan/mtg'
import { localMtgVersion, refreshMtgPrices, syncMtg } from '~/services/mtgData/sync'
import { mtgRulings } from '~/services/mtgData/rulings'

// ============================================================
// MODULE Magic: The Gathering.
// Base de cartes : cards-mtg.db (migrations/mtg), importée depuis le
// fichier « default_cards » de Scryfall (services/mtgData) ; images :
// cards.scryfall.io (card_sources.rs). Une carte = une impression.
// ============================================================

export const mtgModule: GameModule = {
  def: mtgGame,
  deck: mtgDeckEngine,
  search: mtgSearchEngine,
  detail: getMtgDetail,
  scan: identifyMtg,
  // bas gauche : « 0280 U » / « BLB • EN » (toutes les langues : « BLB • JA »)
  scanZones: [{ x: 0, y: 0.86, w: 0.62, h: 0.14 }],
  cardData: { localVersion: localMtgVersion, sync: syncMtg },
  // Scryfall : TCGplayer ($) et Cardmarket (€), normal / foil, par impression
  prices: { currencies: ['eur', 'usd'], maxAgeDays: 7, perCard: true, refresh: refreshMtgPrices },
  rulings: { credit: 'Scryfall', creditUrl: 'https://scryfall.com', rulings: (id) => mtgRulings(id) },
}
