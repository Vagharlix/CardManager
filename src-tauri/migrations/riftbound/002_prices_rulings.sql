-- ============================================================
-- cards-riftbound.db — migration 002
-- Prix (contrat commun, cf. services/prices.ts) : par impression et par
-- devise (TCGplayer USD, Cardmarket EUR), normal / foil, depuis RiftHunt
-- /bulk/prices. Rulings : RiftHunt /bulk/rulings (Riftbound FAQ, CC BY-SA
-- 4.0), par carte logique.
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

CREATE TABLE IF NOT EXISTS card_prices (
  card_id    TEXT NOT NULL,
  printing   TEXT NOT NULL DEFAULT '',
  currency   TEXT NOT NULL,
  normal     REAL,
  foil       REAL,
  source     TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (card_id, printing, currency)
);

CREATE TABLE IF NOT EXISTS card_rulings (
  root       TEXT NOT NULL,              -- carte logique (oracle_id)
  position   INTEGER NOT NULL,
  published  TEXT,                       -- date de la clarification
  source     TEXT,                       -- 'wotc' | 'scryfall' | 'riftboundfaq'
  question   TEXT,                       -- NULL = clarification sans question
  text       TEXT NOT NULL,
  url        TEXT,                       -- page d'origine (attribution)
  PRIMARY KEY (root, position)
);
