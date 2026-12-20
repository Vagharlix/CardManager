// ============================================================
// GAME REGISTRY — Yu-Gi-Oh!
// Inherits the common TCG vocabulary as-is. If a future game
// needs a different condition/language scale, it defines its own
// arrays here instead of importing the common ones.
// ============================================================

import type { GameDefinition } from '~/services/game/types'
import { TCG_CONDITIONS, DEFAULT_CONDITION, TCG_LANGUAGES, DEFAULT_LANGUAGE } from '~/services/game/common'

export const ygoGame: GameDefinition = {
  id: 'ygo',
  label: 'Yu-Gi-Oh!',
  // 59 × 86 mm (plus étroites que le format 63 × 88 de Magic)
  cardAspect: 59 / 86,
  shortLabel: 'YGO',
  cardDb: 'cards-ygo',
  conditions: TCG_CONDITIONS,
  defaultCondition: DEFAULT_CONDITION,
  // OCG : japonais, coréen, chinois simplifié (SC) et traditionnel (TC)
  languages: [
    ...TCG_LANGUAGES,
    { id: 'zh', label: 'Chinese (Simplified)' },
    { id: 'zh-tw', label: 'Chinese (Traditional)' },
  ],
  defaultLanguage: DEFAULT_LANGUAGE,
  credits:
    'Card data and images from YGOPRODeck. Yu-Gi-Oh! is a trademark of Konami.',
  firstEdition: true,
}
