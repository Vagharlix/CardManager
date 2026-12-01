import { gameModuleOrNull } from '~/services/game/modules'
import { gameDefOrNull } from '~/services/game'
import { guessLanguage } from './language'
import type { OcrLine } from './text'
import type { Identified, ScanZone } from './types'

// ============================================================
// SCAN — identification d'une carte à partir du texte OCR.
// Routeur : chaque jeu fournit (ou non) son moteur dans son module
// (services/game/modules). YGO : services/scan/ygo.ts.
// ============================================================

export {
  ScanStabilizer,
  extractPasscodes,
  extractSetCodes,
  nameSimilarity,
  parseSetCode,
  regionLanguage,
  detectFirstEdition,
} from './text'
export type { OcrLine, SetCodeRef } from './text'
export { NAME_THRESHOLD, type Identified, type ScanZone } from './types'

export function canScan(game: string): boolean {
  return !!gameModuleOrNull(game)?.scan
}

// zones de la carte à relire de près pour trouver l'impression (aucune = rien)
export function scanZones(game: string): ScanZone[] {
  return gameModuleOrNull(game)?.scanZones ?? []
}

// rien de reconnu : édition du jeu à installer pour reconnaître cette carte
// (Pokémon : cartes asiatiques), avec son libellé
export async function scanEditionHint(
  game: string,
  lines: OcrLine[]
): Promise<{ edition: string; label: string; description: string } | null> {
  const mod = gameModuleOrNull(game)
  const hint = mod?.scanHint ? await mod.scanHint(lines).catch(() => null) : null
  const def = hint && mod?.cardData?.editions?.find((e) => e.id === hint.edition)
  return def ? { edition: def.id, label: def.label, description: def.description } : null
}

// lignes d'une 2e lecture (zone agrandie) ajoutées sous celles de la carte
// entière : elles ne passent jamais pour le nom (lu en haut de la carte)
export function withZoneLines(lines: OcrLine[], zoneLines: OcrLine[]): OcrLine[] {
  const bottom = Math.max(0, ...lines.map((l) => (l.y ?? 0) + (l.h ?? 0)))
  return [...lines, ...zoneLines.map((l) => ({ ...l, y: bottom + 1 + (l.y ?? 0) }))]
}

export { guessLanguage } from './language'

// identification par le moteur du jeu ; langue non lue sur la carte (pas de
// code de langue imprimé, ou illisible) : devinée d'après le texte, parmi
// les langues du jeu
export async function identifyCard(game: string, lines: OcrLine[]): Promise<Identified | null> {
  const scan = gameModuleOrNull(game)?.scan
  if (!scan) return null
  const found = await scan(lines)
  if (!found || found.language) return found
  const languages = gameDefOrNull(game)?.languages.map((l) => l.id)
  const text = lines.map((l) => l.text).join(' ')
  return { ...found, language: guessLanguage(text, languages) }
}
