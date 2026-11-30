-- ============================================================
-- cards-lorcana.db — migration 001
-- Disney Lorcana (Ravensburger), données de Lorcast (api.lorcast.com :
-- liste des extensions + cartes de chaque extension). Base de référence,
-- lecture seule côté app.
--
-- Modèle (comme Magic et Riftbound) : une CARTE (cards.id) = une IMPRESSION
-- (id Lorcast « crd_… ») ; la carte logique (root) = le nom complet
-- normalisé (« ariel - on human legs ») : les rééditions, Enchanted, Epic,
-- Iconic et promos d'un même nom complet la partagent (règle de deck : 4
-- copies au plus d'un même nom complet).
--
-- Contrat commun (cf. migrations/ygo/003) : cards, printings (vue),
-- printing_rarities, card_meta (table), card_legality (vue), card_prices.
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

CREATE TABLE IF NOT EXISTS sync_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
  -- 'db_version' = date de la dernière lecture du catalogue (ISO)
  -- 'checked_at' = dernière vérification (ISO), 'full_at' = dernier catalogue
  -- 'sets_sig'   = signature de la liste des extensions, 'prices_at'
);

-- une ligne par impression (contrat) ; name = nom complet de la carte logique
CREATE TABLE IF NOT EXISTS cards (
  id                TEXT PRIMARY KEY,      -- id Lorcast de l'impression
  name              TEXT NOT NULL,         -- « Ariel - On Human Legs »
  image_url         TEXT,                  -- indice d'image (envoyé à Rust)
  image_url_small   TEXT,
  image_url_cropped TEXT,
  legal_text        TEXT
);

-- carte logique
CREATE TABLE IF NOT EXISTS lor_cards (
  root            TEXT PRIMARY KEY,        -- nom complet normalisé
  name            TEXT NOT NULL,           -- « Ariel »
  version         TEXT,                    -- « On Human Legs » (NULL : actions, objets)
  full_name       TEXT NOT NULL,           -- « Ariel - On Human Legs »
  default_print   TEXT NOT NULL,           -- impression montrée par la recherche
  type            TEXT NOT NULL,           -- Character | Action | Item | Location (+ « Song »)
  types           TEXT NOT NULL DEFAULT '',-- 'Action,Song'
  inks            TEXT NOT NULL DEFAULT '',-- 'Amber' | 'Amethyst,Sapphire'
  cost            INTEGER,
  inkable         INTEGER NOT NULL DEFAULT 0,
  strength        INTEGER,
  willpower       INTEGER,
  lore            INTEGER,
  move_cost       INTEGER,
  classifications TEXT NOT NULL DEFAULT '',-- 'Storyborn, Hero, Princess'
  keywords        TEXT NOT NULL DEFAULT '',-- 'Shift, Evasive'
  text            TEXT,                    -- règles, symboles {I} {S} {E} {L} {W}
  deck_limit      INTEGER                  -- 99, -1 (illimité), NULL = règle normale
);

CREATE TABLE IF NOT EXISTS lor_prints (
  card_id          TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
  root             TEXT NOT NULL,
  set_code         TEXT NOT NULL,          -- '1'…'14', 'P1', 'D23'…
  set_name         TEXT NOT NULL,
  collector_number TEXT NOT NULL,          -- '205', '25ja', '4a'
  rarity           TEXT,                   -- Common | Uncommon | Rare | Super Rare | Legendary | Epic | Enchanted | Iconic | Promo
  lang             TEXT,
  artist           TEXT,
  flavor           TEXT,
  tcgplayer_id     INTEGER,
  released_at      TEXT,
  layout           TEXT,                   -- normal | landscape (lieux)
  image_hint       TEXT                    -- « crd_….avif?1709690747 » (cards.lorcast.io)
);

-- restrictions par format, sur la carte logique : banned | not_legal
-- (Core : format tournant ; Infinity : toutes les extensions)
CREATE TABLE IF NOT EXISTS lor_legality (
  root   TEXT NOT NULL,
  format TEXT NOT NULL,                    -- core | infinity
  status TEXT NOT NULL,
  PRIMARY KEY (root, format)
);

-- contrat : carte → carte logique + type pour le moteur de deck
CREATE TABLE IF NOT EXISTS card_meta (
  card_id TEXT PRIMARY KEY,
  root    TEXT NOT NULL,
  type    TEXT
);

-- empreinte de chaque impression écrite (mise à jour incrémentale)
CREATE TABLE IF NOT EXISTS card_hashes (
  card_id TEXT PRIMARY KEY,
  hash    TEXT NOT NULL
);

-- contrat : restrictions + 'deck_limit' (copies max hors règle du format)
CREATE VIEW IF NOT EXISTS card_legality AS
  SELECT root AS card_id, format, status FROM lor_legality
  UNION ALL
  SELECT root, 'deck_limit', CAST(deck_limit AS TEXT) FROM lor_cards WHERE deck_limit IS NOT NULL;

-- contrat : une impression a une seule rareté → table vide
CREATE TABLE IF NOT EXISTS printing_rarities (
  set_code    TEXT NOT NULL,
  rarity      TEXT NOT NULL,
  rarity_code TEXT,
  PRIMARY KEY (set_code, rarity)
);

-- contrat : impressions (id = carte), code affiché « 1 #205 », « P1 #12 »
CREATE VIEW IF NOT EXISTS printings AS
  SELECT card_id AS id, card_id, set_name, set_code || ' #' || collector_number AS set_code,
         rarity, NULL AS rarity_code
  FROM lor_prints;

-- contrat : prix (cf. services/prices.ts) — Lorcast : TCGplayer en dollars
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

CREATE INDEX IF NOT EXISTS idx_lor_prints_root ON lor_prints(root);
CREATE INDEX IF NOT EXISTS idx_lor_prints_set ON lor_prints(set_code, collector_number);
CREATE INDEX IF NOT EXISTS idx_card_meta_root ON card_meta(root);
CREATE INDEX IF NOT EXISTS idx_lor_cards_name ON lor_cards(full_name);

-- recherche plein texte sur les cartes logiques (nom complet, texte,
-- classifications) ; reconstruite à la fin de chaque mise à jour
CREATE VIRTUAL TABLE IF NOT EXISTS lor_cards_fts USING fts5(
  full_name,
  text,
  classifications,
  content       = lor_cards,
  content_rowid = rowid,
  tokenize      = 'unicode61 remove_diacritics 2'
);
