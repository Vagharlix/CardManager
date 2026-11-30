import type { Component } from 'vue'
import SearchFilters from '~/components/searchFilters.vue'
import MtgSearchFilters from '~/components/MtgSearchFilters.vue'
import RiftboundSearchFilters from '~/components/RiftboundSearchFilters.vue'
import LorcanaSearchFilters from '~/components/LorcanaSearchFilters.vue'
import PokemonSearchFilters from '~/components/PokemonSearchFilters.vue'

// ============================================================
// Morceaux d'interface propres à un jeu (le reste de l'interface est
// commun). Un jeu absent d'ici n'a simplement pas le panneau.
// ============================================================

// panneau de filtres de la recherche : v-model = filtres passés au moteur
// de recherche du jeu (SearchParams.filters)
const SEARCH_FILTERS: Record<string, Component> = {
  ygo: SearchFilters,
  mtg: MtgSearchFilters,
  riftbound: RiftboundSearchFilters,
  lorcana: LorcanaSearchFilters,
  pokemon: PokemonSearchFilters,
}

export function searchFilterPanel(game: string): Component | null {
  return SEARCH_FILTERS[game] ?? null
}
