-- ============================================================
-- cards-ygo.db — migration 005
-- Prix des cartes (contrat commun à tous les jeux, cf. services/prices.ts) :
-- une ligne par carte (printing = '') ou par code d'impression, et par
-- devise. YGOPRODeck donne, par carte, le prix Cardmarket (EUR) et TCGplayer
-- (USD), et par impression un prix TCGplayer (USD).
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

CREATE TABLE IF NOT EXISTS card_prices (
  card_id    TEXT NOT NULL,
  printing   TEXT NOT NULL DEFAULT '',  -- code d'impression ; '' = la carte
  currency   TEXT NOT NULL,             -- 'eur' | 'usd'
  normal     REAL,                      -- prix courant (NULL = inconnu)
  foil       REAL,                      -- version brillante, si cotée à part
  source     TEXT NOT NULL,             -- 'cardmarket' | 'tcgplayer'
  updated_at TEXT NOT NULL,
  PRIMARY KEY (card_id, printing, currency)
);
