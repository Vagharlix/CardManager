---
name: add-game
description: Ajouter un jeu de cartes à CardManager (source de données, base de cartes, module de jeu, images, recherche, deck, scan, tests, doc). À utiliser quand Félix demande de prendre en charge un nouveau TCG (One Piece, Digimon, Flesh and Blood…).
---

# Ajouter un jeu

Un jeu se branche par son **module** (`GameModule`) ; tout le reste de l'appli est générique. Modèles à suivre : Lorcana (catalogue REST par extension) et Pokémon (GraphQL, éditions facultatives). Lire d'abord `docs/architecture.md` (« Modules de jeu », « Bases de données », « Mises à jour des bases de cartes ») et une fiche de `docs/games/`.

## 0. Valider avec Félix (changement large)
- Source de données : gratuite, sans clé, usage permis, stable ; volume, limites de requêtes, User-Agent demandé, images (adresse déductible de l'id ou non), prix, langues des cartes.
- Ce qui est propre au jeu : formats et zones de deck, limites de copies, carte logique (qu'est-ce qu'une réédition ?), ce qui est imprimé en bas de carte pour le scan.
- Noter la décision et les sources écartées dans `docs/decisions.md`.

## 1. Tests d'abord
- Échantillon réel de la source dans `app/test/unit/fixtures/<source>-sample.json` (pièges choisis : variantes, promos, cartes sans image, langues).
- `app/test/unit/<jeu>.test.ts` : import, mise à jour incrémentale (2e passage = 0 écriture), recherche, fiche, limites et règles de deck, collection + partage v2, scan (lectures OCR imparfaites). `<jeu>Live.test.ts` derrière une variable `<JEU>_LIVE=1`.
- E2E `e2e/specs/<jeu>.spec.ts` avec un hook `window.__seed<Jeu>(échantillon)` (vrai importeur, sans réseau) ; sélecteurs `data-*` uniquement.

## 2. Implémenter (checklist de `services/game/modules/index.ts`)
1. **Définition** `services/game/<jeu>.ts` : vocabulaire, `cardDb`, états (sous-ensemble de NM/LP/MP/HP/DMG), langues, `cardAspect`, `shortLabel`, `foilLabel` si besoin ; zones de deck déclarées dans le type `Board` (`deck/types.ts`).
2. **Base de cartes** : `src-tauri/migrations/<jeu>/001_initial.sql` qui fournit le contrat commun (`cards`, `printings`, `printing_rarities`, `card_meta`, `card_legality`, `card_prices`, `sync_meta`, `card_hashes`, FTS) ; enregistrée dans `src-tauri/src/lib.rs`.
3. **Données** `services/<jeu>Data/import.ts` (pur : mapping, carte logique, impression par défaut, légalités, empreintes) + `sync.ts` (téléchargement, une transaction, incrémental, `sync_meta` dans la transaction) ; requêtes par `card_data_get` / `card_data_post`, hôtes ajoutés à `card_sources::card_data_url_allowed` (URL exacte dans `card_data_post_allowed` pour un POST).
4. **Module** `services/game/modules/<jeu>.ts` + une ligne dans `modules/index.ts` : `deck` (`deck/<jeu>.ts`, `deckIssues` pour les règles du deck entier), `search` (`search/<jeu>.ts`), `detail` (`card/<jeu>.ts`), `scan` + `scanZones` (`scan/<jeu>.ts`), `cardData`, `prices`, `rulings` si la source en a.
5. **Images** : une branche dans `src-tauri/src/card_sources.rs` (`image_source` ; adresse non déductible de l'id → `needs_hint` + indices par `image_sources_set`) ; test Rust des indices refusés.
6. **Filtres de recherche** (facultatif) : `components/<Jeu>SearchFilters.vue` branché dans `utils/gameUi.ts`.
7. **Crédits** : la source et la marque dans Réglages → About (`[data-card-data-credits]`).

## 3. Brancher les outils
- `app/test/unit/helpers/testDb.ts` (`createTestDatabases`), `e2e/wdio.conf.ts` (fichiers `cards-<jeu>.test.db` supprimés), listes de la garde de `multiGame.test.ts`.
- Mesurer l'import sur le vrai catalogue (durée, requêtes SQL, 2e passage) et le noter dans la PR et la fiche du jeu.

## 4. Documenter
- `docs/games/<jeu>.md` (base, source, import, recherche, deck, scan, tests, à valider sur appareil), lien dans `docs/architecture.md` et `CLAUDE.md` si une règle s'ajoute.
- `.github/release-notes.md` (Added), README seulement si Félix le demande.

## 5. Valider
- `typecheck`, `knip`, `test:unit`, test live, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --lib`, E2E du jeu puis suite complète.
- Captures de la recherche, de la fiche et du deck (deux thèmes, bureau et téléphone).
- Ce qui n'a pas tourné sur un vrai téléphone (téléchargement, images, scan) va dans `docs/roadmap.md` « À valider sur appareil ».
