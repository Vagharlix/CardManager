import type { GameModule } from '~/services/game/modules'
import { pokemonGame } from '~/games/pokemon/definition'
import { pokemonDeckEngine } from '~/games/pokemon/deck'
import { pokemonSearchEngine } from '~/games/pokemon/search'
import { getPokemonDetail } from '~/games/pokemon/card'
import { identifyPokemon, pokemonScanHint } from '~/games/pokemon/scan'
import { localPokemonVersion, refreshPokemonPrices, syncPokemon } from '~/games/pokemon/sync'
import { ASIA_EDITION } from '~/games/pokemon/import'

// ============================================================
// MODULE Pokémon TCG (cartes physiques ; TCG Pocket écarté).
// Base de cartes : cards-pokemon.db (migrations/pokemon), mise à jour depuis
// TCGdex (services/pokemonData) ; images : assets.tcgdex.net (WebP), adresse
// par indice (card_sources.rs). Une carte = une impression ; deck : 60
// cartes, 4 par nom, 1 ACE SPEC, 1 Radieux, au moins un Pokémon de base.
// ============================================================

export const pokemonModule: GameModule = {
  def: pokemonGame,
  deck: pokemonDeckEngine,
  search: pokemonSearchEngine,
  detail: getPokemonDetail,
  scan: identifyPokemon,
  // bas gauche : « G MEW EN 025/165 » (cartes récentes, japonaises
  // comprises : « J M4 030/083 C ») ; bas droite : anciennes cartes
  // (« 4/102 »). Larges et hautes : la carte n'occupe pas toujours tout le cadre
  scanZones: [
    { x: 0, y: 0.86, w: 0.62, h: 0.14 },
    { x: 0.38, y: 0.86, w: 0.62, h: 0.14 },
  ],
  // carte japonaise, coréenne, chinoise lue sans le catalogue asiatique
  scanHint: pokemonScanHint,
  cardData: {
    localVersion: localPokemonVersion,
    sync: (o) => syncPokemon(o),
    editions: [
      {
        id: ASIA_EDITION,
        label: 'Asian cards',
        description:
          'Japanese, Korean, Chinese, Thai and Indonesian cards: their own sets and numbers (about 27,000 cards from TCGdex, ~20 MB to download).',
      },
    ],
  },
  // TCGdex : Cardmarket (€) et TCGplayer ($), carte par carte (cartes
  // possédées chaque semaine, fiche ouverte à la demande)
  prices: { currencies: ['eur', 'usd'], maxAgeDays: 7, perCard: true, refresh: refreshPokemonPrices },
}
