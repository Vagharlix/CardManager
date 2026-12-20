// ============================================================
// GAME REGISTRY — Disney Lorcana (Ravensburger)
// États : l'échelle commune. Langues : celles où le jeu est imprimé
// (anglais, français, allemand, italien, japonais, chinois simplifié).
// ============================================================

import type { GameDefinition } from '~/services/game/types'
import { TCG_CONDITIONS, DEFAULT_CONDITION, DEFAULT_LANGUAGE, CARD_ASPECT_STANDARD } from '~/services/game/common'

export const lorcanaGame: GameDefinition = {
  id: 'lorcana',
  label: 'Disney Lorcana',
  shortLabel: 'LOR',
  // 63 × 88 mm ; les lieux sont imprimés en paysage
  cardAspect: CARD_ASPECT_STANDARD,
  cardDb: 'cards-lorcana',
  conditions: TCG_CONDITIONS,
  defaultCondition: DEFAULT_CONDITION,
  languages: [
    { id: 'en', label: 'English' },
    { id: 'fr', label: 'French' },
    { id: 'de', label: 'German' },
    { id: 'it', label: 'Italian' },
    { id: 'ja', label: 'Japanese' },
    { id: 'zh', label: 'Chinese (Simplified)' },
  ],
  defaultLanguage: DEFAULT_LANGUAGE,
  credits:
    'Card data and images from Lorcast. Disney Lorcana is a trademark of Disney and Ravensburger.',
}
