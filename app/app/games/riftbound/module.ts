import type { GameModule } from '~/services/game/modules'
import { riftboundGame } from '~/games/riftbound/definition'
import { riftboundDeckEngine } from '~/games/riftbound/deck'
import { riftboundSearchEngine } from '~/games/riftbound/search'
import { getRiftboundDetail } from '~/games/riftbound/card'
import { identifyRiftbound } from '~/games/riftbound/scan'
import {
  localRiftboundVersion,
  refreshRiftboundPrices,
  riftboundRulings,
  syncRiftbound,
} from '~/games/riftbound/sync'

// ============================================================
// MODULE Riftbound (Riot Games).
// Base de cartes : cards-riftbound.db (migrations/riftbound), mise à jour
// depuis RiftHunt (services/riftboundData) ; images : images.rifthunt.com,
// adresse fournie par carte (indices, card_sources.rs). Une carte = une
// impression ; deck : légende, champion choisi, runes, champs de bataille.
// ============================================================

export const riftboundModule: GameModule = {
  def: riftboundGame,
  deck: riftboundDeckEngine,
  search: riftboundSearchEngine,
  detail: getRiftboundDetail,
  scan: identifyRiftbound,
  // bas gauche : « SFD • 227/221 » (le même en chinois)
  scanZones: [{ x: 0, y: 0.86, w: 0.62, h: 0.14 }],
  cardData: { localVersion: localRiftboundVersion, sync: (o) => syncRiftbound(o) },
  // RiftHunt : TCGplayer ($) et Cardmarket (€), normal / foil, tout le
  // catalogue en un fichier, au plus une fois par jour
  prices: { currencies: ['eur', 'usd'], maxAgeDays: 1, refresh: () => refreshRiftboundPrices() },
  rulings: {
    credit: 'Riftbound FAQ (riftboundfaq.com), CC BY-SA 4.0',
    creditUrl: 'https://www.riftboundfaq.com',
    rulings: riftboundRulings,
  },
}
