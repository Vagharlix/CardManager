// ============================================================
// GAME REGISTRY — Pokémon TCG (cartes physiques)
// États : l'échelle commune. Langues : celles où le jeu est imprimé.
// ============================================================

import type { GameDefinition } from '~/services/game/types'
import {
  TCG_CONDITIONS,
  DEFAULT_CONDITION,
  TCG_LANGUAGES,
  DEFAULT_LANGUAGE,
  CARD_ASPECT_STANDARD,
} from '~/services/game/common'

export const pokemonGame: GameDefinition = {
  id: 'pokemon',
  label: 'Pokémon TCG',
  shortLabel: 'PKM',
  cardAspect: CARD_ASPECT_STANDARD,
  cardDb: 'cards-pokemon',
  conditions: TCG_CONDITIONS,
  defaultCondition: DEFAULT_CONDITION,
  languages: [
    ...TCG_LANGUAGES,
    { id: 'zh', label: 'Chinese (Simplified)' },
    { id: 'zh-tw', label: 'Chinese (Traditional)' },
    { id: 'id', label: 'Indonesian' },
    { id: 'th', label: 'Thai' },
  ],
  defaultLanguage: DEFAULT_LANGUAGE,
  credits:
    'Card data and images from TCGdex. Pokémon is a trademark of Nintendo, Creatures and GAME FREAK.',
  // la case « foil » d'un exemplaire = version reverse (holo inversée)
  foilLabel: 'Reverse holo',
}
