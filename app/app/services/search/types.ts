// ============================================================
// SEARCH TYPES
// Common types shared across all game search engines.
// New games implement CardSearchEngine and return CardSearchResult.
// ============================================================

// What every search returns, regardless of game.
// The UI only ever deals with this shape.
export interface CardSearchResult {
  game: string // 'ygo' | 'mtg' | ...
  id: string // passcode (ygo), scryfall uuid (mtg)...
  name: string
  imageUrl: string // small image URL (for the cache / display)
}

// Where the text query searches. Exclusive for now.
// 'both' can be added later without breaking callers.
export type SearchField = 'name' | 'effect'

// Numeric filter with an operator, EDOPro-style (>=2500 etc.)
export interface NumericFilter {
  op: '=' | '<' | '>' | '<=' | '>='
  value: number
}

// Filtres communs à tous les jeux (panneau commun de la recherche) ; chaque
// moteur les applique à son schéma.
export interface CommonFilters {
  set?: string // code d'extension (SearchOptions.sets)
  rarity?: string // rareté d'une impression (SearchOptions.rarities)
  format?: string // légale dans ce format (formats du moteur de deck)
}

// tri : pertinence (avec un texte, sinon le nom), nom, plus récentes /
// plus anciennes (date de 1re sortie de la carte)
export type SearchSort = 'relevance' | 'name' | 'newest' | 'oldest'

// Game-agnostic search params passed to the router.
// `filters` is loosely typed here; each engine casts to its own shape.
export interface SearchParams {
  query?: string
  field?: SearchField // default 'name'
  filters?: Record<string, unknown>
  common?: CommonFilters
  sort?: SearchSort // default 'relevance'
  limit?: number // default 48
  offset?: number // default 0
}

// valeurs proposées par le panneau commun
export interface SearchOptions {
  sets: { code: string; name: string }[] // les plus récentes d'abord
  rarities: string[]
  formats: { id: string; label: string }[]
}

// ── YGO-specific filters ──────────────────────────────────────
export interface YgoFilters {
  category?: 'Monster' | 'Spell' | 'Trap'
  monsterTypes?: string[] // ['Synchro', 'Tuner'...] → combined as LIKE
  spellTrapTypes?: string[] // ['Quick-Play', 'Continuous'...]
  attribute?: string
  race?: string
  archetype?: string
  level?: NumericFilter
  atk?: NumericFilter
  def?: NumericFilter
  scale?: NumericFilter
  linkRating?: NumericFilter
  linkMarkers?: string[]
  banlist?: string // 'Forbidden' | 'Limited' | 'Semi-Limited'
}

// The contract every game engine implements.
// One result per logical card (alternate artworks / reprints grouped),
// shown with its default printing — or, with a set / rarity filter, a
// printing from that set / of that rarity.
export interface CardSearchEngine {
  search(params: SearchParams): Promise<CardSearchResult[]>
  count(params: SearchParams): Promise<number>
  options(): Promise<SearchOptions>
}
