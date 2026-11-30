import type { GameModule } from './index'
import { pokemonGame } from '~/services/game/pokemon'
import { pokemonDeckEngine } from '~/services/deck/pokemon'
import { pokemonSearchEngine } from '~/services/search/pokemon'
import { getPokemonDetail } from '~/services/card/pokemon'
import { identifyPokemon } from '~/services/scan/pokemon'
import { localPokemonVersion, refreshPokemonPrices, syncPokemon } from '~/services/pokemonData/sync'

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
  // bas gauche : « MEW EN 025/165 G »
  scanZones: [{ x: 0, y: 0.9, w: 0.5, h: 0.1 }],
  cardData: { localVersion: localPokemonVersion, sync: (o) => syncPokemon(o) },
  // TCGdex : Cardmarket (€) et TCGplayer ($), carte par carte (cartes
  // possédées chaque semaine, fiche ouverte à la demande)
  prices: { currencies: ['eur', 'usd'], maxAgeDays: 7, perCard: true, refresh: refreshPokemonPrices },
}
