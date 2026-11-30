import { gameModuleOrNull, type CardRuling } from '~/services/game/modules'

// ============================================================
// CLARIFICATIONS DE RÈGLES (fiche carte) — routeur vers le module du jeu.
// Absent (jeu sans source de clarifications) = section masquée.
// ============================================================

export type { CardRuling } from '~/services/game/modules'

export function hasRulings(game: string): boolean {
  return !!gameModuleOrNull(game)?.rulings
}

export function rulingsCredit(game: string): string | null {
  return gameModuleOrNull(game)?.rulings?.credit ?? null
}

export async function cardRulings(game: string, cardId: string): Promise<CardRuling[]> {
  const src = gameModuleOrNull(game)?.rulings
  if (!src) return []
  try {
    return await src.rulings(cardId)
  } catch {
    return []
  }
}
