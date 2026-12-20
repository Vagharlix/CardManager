import type { GameModule } from '~/services/game/modules'
import { ygoGame } from '~/games/ygo/definition'
import { ygoDeckEngine } from '~/games/ygo/deck'
import { ygoSearchEngine } from '~/games/ygo/search'
import { getYgoDetail } from '~/games/ygo/card'
import { identifyYgo } from '~/games/ygo/scan'
import { localSyncVersion, refreshYgoPrices, syncYgo } from '~/games/ygo/sync'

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
