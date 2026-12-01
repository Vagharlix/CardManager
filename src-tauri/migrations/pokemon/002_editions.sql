-- ============================================================
-- cards-pokemon.db — migration 002 : éditions et noms traduits
--
-- Deux catalogues TCGdex :
--  - international (en, fr, de, it, es, pt : mêmes extensions, mêmes
--    numéros) : les impressions de la 001, lang = 'en' ;
--  - asiatique (facultatif : réglage « Asian cards », ou cartes possédées) :
--    les extensions japonaises et celles qui en sont traduites (coréen,
--    chinois, thaï, indonésien), numérotées autrement. Une impression par id
--    TCGdex (« SV4a-030 »), préfixé (« asia-SV4a-030 » : TCGdex réutilise
--    parfois les ids internationaux, ex. « neo1-001 ») ; lang = langue
--    d'où viennent ses données (ja d'abord, puis zh-tw, th, id, zh-cn, ko).
-- pk_names : nom de chaque impression dans les autres langues (« Bulbizarre »,
-- « エモンガ »…) : recherche et scan.
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

ALTER TABLE pk_prints ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';
-- id TCGdex de l'impression (prix en REST : /v2/<lang>/cards/<id>)
ALTER TABLE pk_prints ADD COLUMN tcgdex_id TEXT;
-- code d'extension imprimé sur la carte (« SV4a », « M4 ») : impressions asiatiques
ALTER TABLE pk_prints ADD COLUMN set_code TEXT;

ALTER TABLE pk_sets ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';

CREATE TABLE IF NOT EXISTS pk_names (
  card_id TEXT NOT NULL,
  lang    TEXT NOT NULL,                   -- fr, de, it, es, pt ; ja, ko, zh-tw, zh-cn, th, id
  name    TEXT NOT NULL,
  PRIMARY KEY (card_id, lang)
);

CREATE INDEX IF NOT EXISTS idx_pk_prints_lang ON pk_prints(lang);
CREATE INDEX IF NOT EXISTS idx_pk_prints_code ON pk_prints(set_code, local_id);

CREATE VIRTUAL TABLE IF NOT EXISTS pk_names_fts USING fts5(
  name,
  content       = pk_names,
  content_rowid = rowid,
  tokenize      = 'unicode61 remove_diacritics 2'
);

-- impressions : code imprimé quand on le connaît (« SV4a 030/087 »)
DROP VIEW IF EXISTS printings;
CREATE VIEW printings AS
  SELECT card_id AS id, card_id, set_name,
         COALESCE(set_code, set_id) || ' ' || local_id || CASE
           WHEN set_official IS NULL THEN ''
           WHEN local_id GLOB '[0-9]*' AND length(local_id) > length(set_official)
             THEN '/' || substr('000000' || set_official, -length(local_id))
           ELSE '/' || set_official END AS set_code,
         rarity, NULL AS rarity_code
  FROM pk_prints;
