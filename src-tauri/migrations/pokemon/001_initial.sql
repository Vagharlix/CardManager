-- ============================================================
-- cards-pokemon.db — migration 001
-- Pokémon TCG (cartes physiques ; le jeu numérique TCG Pocket est écarté),
-- données de TCGdex (api.tcgdex.net : catalogue en GraphQL, prix carte par
-- carte en REST). Base de référence, lecture seule côté app.
--
-- Modèle (comme Magic) : une CARTE (cards.id) = une IMPRESSION (id TCGdex
-- « sv03.5-025 ») ; la carte logique (root) = empreinte de ce qui fait la
-- carte en jeu (nom, PV, types, talents, attaques, texte) : les rééditions
-- identiques la partagent. La règle des 4 copies porte sur le NOM (cf.
-- moteur de deck), pas sur la carte logique.
--
-- Contrat commun (cf. migrations/ygo/003) : cards, printings (vue),
-- printing_rarities, card_meta (table), card_legality (vue), card_prices.
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

CREATE TABLE IF NOT EXISTS sync_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
  -- 'db_version' (ISO), 'checked_at', 'full_at', 'sets_sig', 'prices_at'
);

CREATE TABLE IF NOT EXISTS cards (
  id                TEXT PRIMARY KEY,      -- id TCGdex de l'impression
  name              TEXT NOT NULL,         -- « Pikachu ex »
  image_url         TEXT,                  -- indice d'image (« en/sv/sv03.5/025 »)
  image_url_small   TEXT,
  image_url_cropped TEXT,
  legal_text        TEXT
);

-- extensions (sans celles de TCG Pocket)
CREATE TABLE IF NOT EXISTS pk_sets (
  id          TEXT PRIMARY KEY,            -- 'sv03.5'
  name        TEXT NOT NULL,               -- '151'
  serie       TEXT,                        -- 'sv'
  released_at TEXT,
  official    INTEGER,                     -- nombre imprimé (« /165 »)
  total       INTEGER
);

-- carte logique
CREATE TABLE IF NOT EXISTS pk_cards (
  root          TEXT PRIMARY KEY,          -- empreinte de la carte en jeu
  name          TEXT NOT NULL,
  default_print TEXT NOT NULL,
  category      TEXT NOT NULL,             -- Pokemon | Trainer | Energy
  stage         TEXT,                      -- Basic | Stage1 | Stage2 | VSTAR | VMAX…
  trainer_type  TEXT,                      -- Supporter | Item | Tool | Stadium…
  energy_type   TEXT,                      -- Normal (de base) | Special
  suffix        TEXT,                      -- ex | V | GX | EX…
  hp            INTEGER,
  types         TEXT NOT NULL DEFAULT '',  -- 'Lightning' | 'Fire,Water'
  retreat       INTEGER,
  evolve_from   TEXT,
  weaknesses    TEXT,                      -- 'Fighting ×2'
  resistances   TEXT,
  text          TEXT,                      -- talents, attaques, effet (lisibles)
  ace_spec      INTEGER NOT NULL DEFAULT 0,
  radiant       INTEGER NOT NULL DEFAULT 0,
  deck_limit    INTEGER                    -- -1 : énergie de base (illimitée)
);

CREATE TABLE IF NOT EXISTS pk_prints (
  card_id          TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
  root             TEXT NOT NULL,
  set_id           TEXT NOT NULL,
  set_name         TEXT NOT NULL,
  local_id         TEXT NOT NULL,          -- numéro dans l'extension : '025', 'TG01', 'SWSH259'
  set_official     INTEGER,                -- « /165 »
  rarity           TEXT,
  regulation_mark  TEXT,                   -- 'G', 'H'…
  illustrator      TEXT,
  released_at      TEXT,
  variants         TEXT,                   -- 'normal,reverse,holo,firstEdition'
  image_hint       TEXT
);

-- statuts par format, sur la carte logique : not_legal
-- (légale si une de ses impressions l'est : rééditions)
CREATE TABLE IF NOT EXISTS pk_legality (
  root   TEXT NOT NULL,
  format TEXT NOT NULL,                    -- standard | expanded
  status TEXT NOT NULL,
  PRIMARY KEY (root, format)
);

CREATE TABLE IF NOT EXISTS card_meta (
  card_id TEXT PRIMARY KEY,
  root    TEXT NOT NULL,
  type    TEXT                             -- « Pokemon Basic », « Trainer Supporter »…
);

CREATE TABLE IF NOT EXISTS card_hashes (
  card_id TEXT PRIMARY KEY,
  hash    TEXT NOT NULL
);

-- contrat : restrictions + 'deck_limit' (énergies de base : illimitées)
CREATE VIEW IF NOT EXISTS card_legality AS
  SELECT root AS card_id, format, status FROM pk_legality
  UNION ALL
  SELECT root, 'deck_limit', CAST(deck_limit AS TEXT) FROM pk_cards WHERE deck_limit IS NOT NULL;

CREATE TABLE IF NOT EXISTS printing_rarities (
  set_code    TEXT NOT NULL,
  rarity      TEXT NOT NULL,
  rarity_code TEXT,
  PRIMARY KEY (set_code, rarity)
);

-- contrat : impressions (id = carte), code affiché « sv03.5 025/165 »
-- (la taille prend la largeur du numéro, comme imprimé : « 078/078 »)
CREATE VIEW IF NOT EXISTS printings AS
  SELECT card_id AS id, card_id, set_name,
         set_id || ' ' || local_id || CASE
           WHEN set_official IS NULL THEN ''
           WHEN local_id GLOB '[0-9]*' AND length(local_id) > length(set_official)
             THEN '/' || substr('000000' || set_official, -length(local_id))
           ELSE '/' || set_official END AS set_code,
         rarity, NULL AS rarity_code
  FROM pk_prints;

-- contrat : prix (cf. services/prices.ts) — Cardmarket (€) et TCGplayer ($)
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

CREATE INDEX IF NOT EXISTS idx_pk_prints_root ON pk_prints(root);
CREATE INDEX IF NOT EXISTS idx_pk_prints_set ON pk_prints(set_id, local_id);
CREATE INDEX IF NOT EXISTS idx_pk_prints_number ON pk_prints(local_id, set_official);
CREATE INDEX IF NOT EXISTS idx_card_meta_root ON card_meta(root);
CREATE INDEX IF NOT EXISTS idx_pk_cards_name ON pk_cards(name);

CREATE VIRTUAL TABLE IF NOT EXISTS pk_cards_fts USING fts5(
  name,
  text,
  content       = pk_cards,
  content_rowid = rowid,
  tokenize      = 'unicode61 remove_diacritics 2'
);
