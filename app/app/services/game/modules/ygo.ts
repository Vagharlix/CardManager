import type { GameModule } from './index'
import { ygoGame } from '~/services/game/ygo'
import { ygoDeckEngine } from '~/services/deck/ygo'
import { ygoSearchEngine } from '~/services/search/ygo'
import { getYgoDetail } from '~/services/card/ygo'
import { identifyYgo } from '~/services/scan/ygo'
import { localSyncVersion, refreshYgoPrices, syncYgo } from '~/services/sync'

// ============================================================
// MODULE Yu-Gi-Oh! — tout ce qui est propre à YGO, en un seul endroit.
// Base de cartes : cards-ygo.db (migrations/ygo), synchronisée depuis
// YGOPRODeck ; images : images.ygoprodeck.com (image_cache.rs).
// ============================================================

export const ygoModule: GameModule = {
  def: ygoGame,
  deck: ygoDeckEngine,
  search: ygoSearchEngine,
  detail: getYgoDetail,
  scan: identifyYgo,
  // sous l'illustration, à droite : « LOB-EN005 » ; bas gauche : le passcode
  // (8 chiffres, le même dans toutes les langues, cartes OCG comprises)
  scanZones: [
    { x: 0.45, y: 0.66, w: 0.55, h: 0.12 },
    { x: 0, y: 0.9, w: 0.5, h: 0.1 },
  ],
  cardData: { localVersion: localSyncVersion, sync: syncYgo },
  // YGOPRODeck : Cardmarket (€) et TCGplayer ($), dans le fichier complet
  prices: { currencies: ['eur', 'usd'], maxAgeDays: 7, refresh: () => refreshYgoPrices() },
}
