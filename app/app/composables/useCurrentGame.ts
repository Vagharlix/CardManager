import { allGames, cardAspectOf, gameDef, gameDefOrNull } from '~/services/game'
import '~/services/game/modules' // enregistre les modules de jeu

// ============================================================
// useCurrentGame — le jeu affiché (collection, recherche, decks, scan,
// partage, réglages par jeu). Choix de la session ; à défaut le jeu
// favori (réglage), à défaut le premier jeu proposé.
// Jeux proposés : ceux cochés dans Réglages → Games (tous par défaut) ; un
// jeu masqué garde ses données, il n'est simplement plus proposé.
// Changer de jeu remonte la page (clé de page d'app.vue).
// Avec un seul jeu proposé, rien de tout ça n'est visible.
// ============================================================

export const useCurrentGame = createGlobalState(() => {
  const { global } = useSettings()
  const chosen = ref<string | null>(null)

  // jeux proposés (réglage « Games shown » ; vide ou aucun connu = tous)
  const games = computed(() => {
    const all = allGames()
    const on = global.enabledGames
    const list = on.length ? all.filter((g) => on.includes(g.id)) : all
    return list.length ? list : all
  })
  const game = computed(() => {
    const id = chosen.value ?? global.favoriteGame
    return id && games.value.some((g) => g.id === id) ? id : games.value[0]!.id
  })
  const def = computed(() => gameDef(game.value))
  // proportions des cartes du jeu (largeur / hauteur) ; aussi posées en CSS
  // (--card-aspect, par app.vue) pour les cases au format carte
  const cardAspect = computed(() => cardAspectOf(game.value))
  const multiGame = computed(() => games.value.length > 1)

  // plusieurs jeux, sélecteur au lancement activé, pas de favori, rien choisi
  // (jamais en E2E : les parcours démarrent sur le premier jeu et changent de
  // jeu par le sélecteur)
  const askAtLaunch = computed(
    () =>
      import.meta.env.VITE_TEST_MODE !== 'true' &&
      multiGame.value &&
      global.showGamePicker &&
      !global.favoriteGame &&
      chosen.value === null
  )

  function setGame(id: string): void {
    if (gameDefOrNull(id)) chosen.value = id
  }

  return { game, def, cardAspect, games, multiGame, askAtLaunch, setGame }
})
