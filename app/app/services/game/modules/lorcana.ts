import type { GameModule } from './index'
import { lorcanaGame } from '~/services/game/lorcana'
import { lorcanaDeckEngine } from '~/services/deck/lorcana'
import { lorcanaSearchEngine } from '~/services/search/lorcana'
import { getLorcanaDetail } from '~/services/card/lorcana'
import { identifyLorcana } from '~/services/scan/lorcana'
import { localLorcanaVersion, refreshLorcanaPrices, syncLorcana } from '~/services/lorcanaData/sync'

// ============================================================
// MODULE Disney Lorcana (Ravensburger).
// Base de cartes : cards-lorcana.db (migrations/lorcana), mise à jour
// depuis Lorcast (services/lorcanaData) ; images : cards.lorcast.io (AVIF)
// ou TCGplayer (JPEG, si l'AVIF n'est pas décodé), adresse par indice
// (card_sources.rs). Une carte = une impression ; carte logique = nom
// complet ; deck : 60 cartes, 4 par nom complet, 2 encres au plus.
// ============================================================

export const lorcanaModule: GameModule = {
  def: lorcanaGame,
  deck: lorcanaDeckEngine,
  search: lorcanaSearchEngine,
  detail: getLorcanaDetail,
  scan: identifyLorcana,
  // bas gauche : « 205/204 • EN • 1 » (« 206/204•JA•6 » en japonais)
  scanZones: [{ x: 0, y: 0.88, w: 0.65, h: 0.12 }],
  cardData: { localVersion: localLorcanaVersion, sync: (o) => syncLorcana(o) },
  // Lorcast : TCGplayer ($), normal / foil, avec le catalogue
  prices: { currencies: ['usd'], maxAgeDays: 7, refresh: () => refreshLorcanaPrices() },
}
