-- ============================================================
-- cards-mtg.db — migration 003
-- Prix (contrat commun, cf. services/prices.ts) : par impression (card_id =
-- uuid Scryfall) et par devise, normal / foil. Rulings : clarifications des
-- règles d'une carte logique (oracle_id), lues à la demande chez Scryfall et
-- gardées ici (fetched_at : date de lecture).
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

CREATE TABLE IF NOT EXISTS card_rulings_fetched (
  root       TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL
);
