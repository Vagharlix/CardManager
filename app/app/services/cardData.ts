import { gameModuleOrNull, type CardDataReport, type CardEdition } from '~/services/game/modules'
import { getGameEditions, setGameEditions } from '~/services/settings'

// ============================================================
// Mise à jour de la base de cartes d'un jeu (routeur vers la source du
// module). La progression est commune : services/cardDataProgress.
// ============================================================

import { cardDataInstalled, syncFirstInstall, syncingGame } from './cardDataProgress'
import { runCardDataTask } from './cardDataQueue'

export {
  syncProgress,
  syncStatus,
  syncError,
  isSyncing,
  syncingGame,
  syncFirstInstall,
  cardDataInstalled,
} from './cardDataProgress'

export function hasCardData(game: string): boolean {
  return !!gameModuleOrNull(game)?.cardData
}

// une mise à jour à la fois (prix compris) : les demandes suivantes
// attendent leur tour (cf. cardDataQueue)
export function syncCardData(
  game: string,
  options: { force?: boolean; auto?: boolean } = {}
): Promise<CardDataReport | null> {
  const run = async () => {
    const source = gameModuleOrNull(game)?.cardData
    if (!source) return null
    const first = (await source.localVersion()) === null
    syncingGame.value = game
    syncFirstInstall.value = first
    try {
      const report = await source.sync(options)
      if (first && (await source.localVersion()) !== null) cardDataInstalled.value++
      return report
    } finally {
      syncingGame.value = null
      syncFirstInstall.value = false
    }
  }
  return runCardDataTask(run)
}

// éditions facultatives de la base d'un jeu (Pokémon : cartes asiatiques)
export function cardEditions(game: string): CardEdition[] {
  return gameModuleOrNull(game)?.cardData?.editions ?? []
}

// active / désactive une édition, puis met la base du jeu à jour (dans la
// file des mises à jour : téléchargement, ou retrait des cartes de l'édition)
export async function setEditionEnabled(
  game: string,
  edition: string,
  on: boolean
): Promise<CardDataReport | null> {
  const current = await getGameEditions(game)
  const next = on ? [...new Set([...current, edition])] : current.filter((e) => e !== edition)
  await setGameEditions(game, next)
  return syncCardData(game)
}

export async function localCardDataVersion(game: string): Promise<string | null> {
  return (await gameModuleOrNull(game)?.cardData?.localVersion()) ?? null
}
