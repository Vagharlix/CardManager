import { searchCards, type CardSearchResult } from '~/services/search'
import { deckSearchMeta, type SearchCardMeta } from '~/services/decks'

// recherche de cartes à ajouter à un deck. L'état vit dans la page : sur mobile,
// le panneau qui l'affiche est démonté à chaque fermeture.
export function useDeckCardSearch(game: string) {
  const query = ref('')
  const results = ref<CardSearchResult[]>([])
  const searching = ref(false)

  // ce qu'il faut savoir des résultats de recherche pour les ajouter sur place
  let searchMeta = new Map<string, SearchCardMeta>()

  watchDebounced(
    query,
    async () => {
      if (!query.value.trim()) {
        results.value = []
        return
      }
      searching.value = true
      try {
        results.value = await searchCards(game, { query: query.value, field: 'name', limit: 30 })
      } finally {
        searching.value = false
      }
      const ids = results.value.map((r) => r.id)
      deckSearchMeta(game, ids)
        .then((m) => (searchMeta = m))
        .catch(() => {})
    },
    { debounce: 300 }
  )

  // undefined tant que les informations du résultat ne sont pas lues
  const metaOf = (id: string): SearchCardMeta | undefined => searchMeta.get(id)

  return { query, results, searching, metaOf }
}
