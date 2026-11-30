-- ============================================================
-- cards-ygo.db — migration 006
-- Date de 1re sortie de la carte (YGOPRODeck misc_info.tcg_date, à défaut
-- ocg_date) : tri « plus récentes » de la recherche, comme pour les autres
-- jeux. Remplie par la synchro (la date compte dans l'empreinte des cartes :
-- la 1re mise à jour après cette migration réécrit chaque carte une fois).
-- Pas de PRAGMA ici (règle §3.3 de CLAUDE.md).
-- ============================================================

ALTER TABLE ygo_details ADD COLUMN released_at TEXT;
