import type { DeckEngine } from '~/services/deck/types'
import type { CardSearchEngine } from '~/services/search/types'
import type { CardDetail } from '~/services/card/detail'
import type { Identified, ScanZone } from '~/services/scan/types'
import type { OcrLine } from '~/services/scan/text'
import { registerGame, unregisterGame, type GameDefinition } from '~/services/game'
import type { Currency } from '~/utils/currency'
import { ygoModule } from '~/games/ygo/module'
import { mtgModule } from '~/games/mtg/module'
import { riftboundModule } from '~/games/riftbound/module'
import { lorcanaModule } from '~/games/lorcana/module'
import { pokemonModule } from '~/games/pokemon/module'

// ============================================================
// MODULES DE JEU — point d'entrée unique de chaque jeu.
// Un module rassemble tout ce qui est propre à un jeu ; le reste de
// l'appli (collection, rangements, decks, partage, sauvegarde, synchro)
// est générique et passe par ici ou par le contrat commun de la base
// de cartes (services/card/meta.ts).
//
// Ajouter un jeu :
//   1. sa définition (services/game/<jeu>.ts : vocabulaire, base de cartes ;
//      états = sous-ensemble de NM/LP/MP/HP/DMG, zones de deck parmi
//      main/side/extra/commander/maybe/legend/champion/runes/battlefields…,
//      cf. Board ; user.db accepte tout nom court depuis la migration 011)
//   2. sa base de cartes : migrations src-tauri/migrations/<jeu>/ qui
//      fournissent le contrat commun (cf. migrations/ygo/003), enregistrées
//      dans src-tauri/src/lib.rs
//   3. son module (services/game/modules/<jeu>.ts) + une ligne ci-dessous
//   4. ses images : une branche dans src-tauri/src/card_sources.rs
//      (image_source ; adresse non déductible de l'id : needs_hint + indices
//      envoyés par image_sources_set, cf. riftboundData/sync.ts)
//   5. facultatif : son panneau de filtres de recherche (utils/gameUi.ts)
// ============================================================

// source des données de référence (téléchargement de la base de cartes)
export interface CardDataSource {
  // version locale (null = jamais synchronisée)
  localVersion(): Promise<string | null>
  // met la base à jour (force : retélécharge et réécrit tout ;
  // auto : lancement de l'appli, la source peut espacer ses vérifications) ;
  // progression dans services/cardDataProgress. Mise à jour incrémentale :
  // seules les cartes nouvelles / modifiées sont écrites (null = rien fait,
  // une mise à jour était déjà en cours)
  sync(options?: { force?: boolean; auto?: boolean }): Promise<CardDataReport | null>
  // éditions facultatives (Pokémon : cartes asiatiques), activées dans les
  // réglages du jeu (settings : '<jeu>.editions') ou proposées par le scan
  editions?: CardEdition[]
}

export interface CardEdition {
  id: string // 'asia'
  label: string // « Asian cards »
  description: string // ce qu'elle contient, taille approximative
}

// proposition du scan : une carte d'une édition non installée a été lue
export interface ScanHint {
  edition: string
}

// bilan d'une mise à jour (affiché dans les réglages)
export interface CardDataReport {
  changed: number // cartes / impressions ajoutées ou modifiées
  removed: number // retirées de la source
}

// prix des cartes (table card_prices de la base du jeu, cf. services/prices)
export interface PriceSource {
  // devises fournies (la devise choisie par l'utilisateur sinon la 1re)
  currencies: Currency[]
  // âge des prix au-delà duquel ils sont relus au lancement (jours)
  maxAgeDays: number
  // sait relire le prix d'une carte seule (fiche ouverte)
  perCard?: boolean
  // met les prix à jour : owned = cartes possédées (une source qui chiffre
  // carte par carte ne lit que celles-ci), cardIds = ces cartes seulement
  // (perCard). Renvoie le nombre de prix écrits.
  refresh(opts: { owned?: string[]; cardIds?: string[] }): Promise<number>
}

// clarifications de règles d'une carte (fiche)
export interface CardRuling {
  question: string | null
  text: string
  published: string | null // date ISO (AAAA-MM-JJ)
  source: string | null
  url: string | null
}

export interface RulingsSource {
  // nom affiché de la source et licence (attribution)
  credit: string
  creditUrl?: string
  // clarifications de la carte logique de cardId (peut les télécharger)
  rulings(cardId: string): Promise<CardRuling[]>
}

export interface GameModule {
  def: GameDefinition
  deck: DeckEngine
  search: CardSearchEngine
  detail(cardId: string): Promise<CardDetail | null>
  // identification OCR (absent = pas de scan pour ce jeu)
  scan?: (lines: OcrLine[]) => Promise<Identified | null>
  // zones relues de près (agrandies) quand le scan n'a pas trouvé l'impression
  scanZones?: ScanZone[]
  // rien de reconnu : une édition non installée en serait-elle la cause ?
  scanHint?: (lines: OcrLine[]) => Promise<ScanHint | null>
  // absent = base de cartes fournie autrement (tests)
  cardData?: CardDataSource
  // absent = pas de prix pour ce jeu
  prices?: PriceSource
  // absent = pas de clarifications de règles pour ce jeu
  rulings?: RulingsSource
}

const MODULES = new Map<string, GameModule>()

// enregistre un jeu (définition + module) ; utilisé ici pour les jeux de
// l'appli, et par les tests pour un faux jeu
export function registerGameModule(mod: GameModule): void {
  registerGame(mod.def)
  MODULES.set(mod.def.id, mod)
}

// retire un jeu enregistré (tests)
export function unregisterGameModule(id: string): void {
  MODULES.delete(id)
  unregisterGame(id)
}

export function gameModule(game: string): GameModule {
  const mod = MODULES.get(game)
  if (!mod) throw new Error(`No module for game "${game}"`)
  return mod
}

export function gameModuleOrNull(game: string): GameModule | null {
  return MODULES.get(game) ?? null
}

registerGameModule(ygoModule)
registerGameModule(mtgModule)
registerGameModule(riftboundModule)
registerGameModule(lorcanaModule)
registerGameModule(pokemonModule)
