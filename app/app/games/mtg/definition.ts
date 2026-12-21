// ============================================================
// GAME REGISTRY — Magic: The Gathering
// États : l'échelle commune. Langues : celles de l'impression papier
// (Scryfall), dont le russe et le chinois absents de YGO.
// ============================================================

import type { GameDefinition } from '~/services/game/types'
import {
  TCG_CONDITIONS,
  DEFAULT_CONDITION,
  TCG_LANGUAGES,
  DEFAULT_LANGUAGE,
  CARD_ASPECT_STANDARD,
} from '~/services/game/common'

export const mtgGame: GameDefinition = {
  id: 'mtg',
  label: 'Magic: The Gathering',
  shortLabel: 'MTG',
  cardAspect: CARD_ASPECT_STANDARD,
  cardDb: 'cards-mtg',
  conditions: TCG_CONDITIONS,
  defaultCondition: DEFAULT_CONDITION,
  languages: [
    ...TCG_LANGUAGES,
    { id: 'ru', label: 'Russian' },
    { id: 'zh', label: 'Chinese (Simplified)' },
    { id: 'zh-tw', label: 'Chinese (Traditional)' },
  ],
  defaultLanguage: DEFAULT_LANGUAGE,
  credits:
    'Card data, images and rulings from Scryfall. Magic: The Gathering is a trademark of Wizards of the Coast.',
}
