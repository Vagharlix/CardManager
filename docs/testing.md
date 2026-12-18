# Tests

Commandes : [CLAUDE.md](../CLAUDE.md) (« Commandes »). Ce fichier dit ce que prouve chaque suite et comment écrire un test qui tient.

## Tests unitaires Vitest (`app/test/unit/`)

Node 22 ou plus (`node:sqlite`) ; l'avertissement « SQLite is an experimental feature » est normal.

- **Approche** : vrai SQLite en mémoire via `node:sqlite` (intégré à Node 22, pas de module natif), schéma = **les vraies migrations** `src-tauri/migrations/{user,ygo}` appliquées dans l'ordre → aucune dérive possible avec la prod. `useDatabase` est remplacé par `vi.mock('~/composables/useDatabase')` → **aucun refactor des services nécessaire**.
- `helpers/testDb.ts` : `TestDatabase` imite `select`/`execute` de plugin-sql (params `?`), active `foreign_keys`. `helpers/seed.ts` : builders (`card`, `owned`, `deck`, `deckCard`, `deckbox`, `binder`, `bulkBox`, `inDeckbox/inBinder/inBulk`, `softDelete*`, `linkDeck`) + lectures (`contentsOf`, `deckboxesOfDeck`, `capacityOf`).
- `helpers/testDb.ts` accepte `{ upTo: n }` + `applyMigration(n)` pour tester une migration sur des données existantes.
- `collection.test.ts` : vue complète (regroupement, recherche, filtre échange, tris, supprimées ignorées), `trade_qty` borné, migration 006, défauts par jeu à l'ajout, `removeCard` détache des conteneurs, compteurs de conteneurs, `updateCard` refuse une quantité < copies rangées, migration 004.
- `decks.test.ts` : placement auto (dont « XYZ Monster » → extra), limites alias/banlist par format, move, validation, possédées par carte logique, filtres de recherche.
- `containers.test.ts` : classeur multi-copies, classeur plein, capacité deckbox, non rangées, retrait, regroupement artworks, migration 005 (orphelines écartées, vue OK).
- `share.test.ts` : codec (aller-retour, fusion des piles, copier-coller abîmé, erreurs, version future, ids refusés, 650 cartes dans un QR), QR animé (5000 cartes en désordre + images d'un autre partage, **vraie chaîne qrcode → pixels → jsQR** sur 1000 cartes), service (construction, résolution croisée, enregistrement/remplacement/suppression).
- `scan.test.ts` : codes d'impression (variantes régionales, confusions OCR, faux positifs), extraction dans du bruit, similarité de noms, candidats « nom », stabilisation (confirmation, doublons, ré-ajout après retrait, enchaînement), identification sur base (code → carte + impression, code non anglais → impression EN, nom abîmé → artwork principal, nom proche distingué, rien → null).
- `settings.test.ts` : graines, types décodés, cache + invalidation, bornes (limite du cache), nom de partage, réglages par jeu (registre, isolation, jeu inconnu, ancienne clé globale ignorée).
- `search.test.ts` : FTS nom / effet, catégories, sous-types en OU insensibles à la casse, égalités, numériques (opérateur inconnu ignoré), flèches Link, combinaisons, pagination, cohérence search/count, options de filtres. Cartes complètes via `helpers/ygoCards.ts`.
- `cardDetail.test.ts` : stats, Link, impressions triées avec toutes leurs raretés (+ repli), artworks par alias, `printingRarities`.
- `userSync.test.ts` : deux bases « PC » / « téléphone » + transport mémoire, données créées par les vrais services : 1re synchro, union sans base, idempotence, ajouts parallèles, champs différents, même champ (le plus récent gagne), retrait vs modification, suppression propagée, conteneur supprimé ailleurs, sur-rangement, case de classeur disputée, réglages partagés ou non, course entre appareils (refusion), état plus récent refusé, état plus ancien accepté, sauvegarde avant fusion ; `USER_SCHEMA_VERSION` = nombre de migrations.
- `perf.test.ts` : **5 000 cartes** (rangements, classeur de 1 000 cases, deck) ; mesure **durée et nombre de requêtes** de chaque opération (`TestDatabase.queries` : dans l'appli, chaque requête = un aller-retour WebView → Rust). Seuils larges (requêtes max par opération, < 3 s) pour attraper une boucle « une requête par carte ». `npx vitest run test/unit/perf.test.ts --reporter=verbose` affiche le tableau. Mesures (nov. 2026) : collection complète 2 requêtes / ~40 ms, plan deck → deckbox 11 requêtes (était 67 : une boucle par carte, regroupée en 4 requêtes), synchro sans changement 1 vérification de version.
- `multiGame.test.ts` : faux jeu de bout en bout + garde anti-« ygo » en dur (cf. [architecture.md](architecture.md) « Modules de jeu »).
- `deckLink.test.ts` : 26 cas (plan + apply) : alias/boards fusionnés, déjà là, partiel, non rangées prioritaires, multi-sources ordonnées par nom, conteneur supprimé, isolation par jeu, purge (alt art conservée), capacité (NULL / purge déduite / dépassement + relève), relink unique, idempotence, pas de sur-assignation, entrées de collection soft-deleted.
- **Bug corrigé grâce à ces tests** : `removeCard` (soft delete) laisse les lignes d'assignation ; `deckLink` les comptait (alreadyHere/currentInBox/purge) et pouvait déplacer ces copies fantômes. Toutes les requêtes d'assignation joignent maintenant `collection ... AND c.deleted_at IS NULL`. Résolution alias/nom factorisée dans `rootsOf()`.
- Pour tester un autre service : même schéma `vi.hoisted` + `vi.mock` + `createTestDatabases()` / `createSeeder()` (cf. en-tête de `deckLink.test.ts`).

- **Scan multilingue et Pokémon asiatique** : `scanScripts.test.ts` (écritures, rotation, noms, langues), `pokemonAsia.test.ts` (import, mise à jour par catalogue, scan de chaque langue dont l'Emonga de Félix, recherche, fiche, prix), cas multilingues dans `scan.test.ts` / `mtg.test.ts` / `lorcana.test.ts` / `riftbound.test.ts`, `pokemonLive.test.ts` (vrai catalogue asiatique si `PKM_LIVE=1`), E2E `scan-languages`.
- **Mises à jour incrémentales** : `ygoSync.test.ts` (rien à écrire si rien n'a changé, prix ignorés, errata / banlist / nouvelle rareté, carte retirée partout, force, base sans empreintes, `syncYgo` avec `fetch` simulé) ; `mtgImport.test.ts` (**base incrémentale = import complet**, ligne pour ligne ; rien de neuf ; doublons ; bannissement par oracle_cards ; fenêtre ; URL ; migration 002 ; routage complet / incrémental).

## Mode test (`VITE_TEST_MODE`)

- `src-tauri/src/lib.rs` : `db_name()` gère le mode test (a corrigé au passage un bug prod : migrations enregistrées pour le mauvais nom de base en build test → table settings manquante).
- `src-tauri/build.rs` : rerun si `VITE_TEST_MODE` change.
- `app/app/plugins/test-reset.client.ts` (actif si `VITE_TEST_MODE==='true'`) :
  - `window.__resetTestDb()` — vide les tables user (sauf `_sqlx_migrations`).
  - `window.__seedRarities(setCode, raretés)` — remplit `printing_rarities` pour un code (la fixture n'en contient pas).
  - `window.__seedOwned(cardId, qty, game = 'ygo')` — INSERT direct d'une ligne `collection` pour un `card_id` exact ; lit `PRAGMA table_info(collection)` pour s'adapter aux colonnes (condition/language/printing_id/timestamps si présents ; NOT NULL sans défaut → valeur de secours).
  - `window.__seedPrices(game, lignes)` — écrit des prix (`writePrices`) comme une source, marque `prices_at` et incrémente `pricesVersion` (captures du README).
  - `window.__dbConnectionProbe(n)` — sonde « une connexion par base » (E2E `db-connection`, cf. [architecture.md](architecture.md) « Bases de données ») : `{ switches, error, left }`.
  - `window.__seedPokemon({ sets, cards, asia? })` — échantillon TCGdex ; `asia` = catalogue asiatique (échantillon par langue), absent = retiré.
- `app/app/app.vue` : `runSync()` retourne tôt si `VITE_TEST_MODE`.
- **Scan** : en `VITE_TEST_MODE`, la page expose `window.__scanFeed(lignes)` qui alimente la vraie chaîne (sans caméra ni ML Kit) → E2E `scan`. Accès : bouton central de la barre d'onglets (`[data-tab=scan]`, Android seulement) ou `#scan-open-btn` dans `/collection` (desktop), route `/scan`.

## E2E WebdriverIO (`e2e/specs/`)

Chaque parcours cible des `id`, des `data-*` et des rôles ARIA, jamais du texte d'interface.

1. `smoke` — header, nav.
2. `collection-add` — `/search` → Dark Magician → `#card-detail` → `#btn-quick-add` → `data-owned-count >= 1`.
3. `container-crud` — créer deckbox → vérifier → renommer → supprimer.
4. `container-assign` — ajouter carte → `/collection` → deckbox → « non rangées » (`__unranged__`) → `#btn-range-card` → picker → `#picker-confirm` → re-sélection → `data-content-card-id` → `[data-unassign]` → `#unassign-confirm`.
5. `binder-slots` — binder (pages=1) → slot `[data-slot-page=0][row=0][col=0]` → picker → `data-slot-filled`/`data-slot-card-id` → `[data-slot-clear]`.
6. `deck-crud` — les deux boutons (`#deck-create-btn` ET `#deck-create-empty`) ; `createDeckVia` fait `waitForPath(/^\/decks\/.+/)` PUIS `goTo('/decks')` PUIS `waitForPath('/decks')` (corrige une race router.push). Rename/delete via menu.
7. `deck-build` — `#deck-search-input` (watchDebounced 300 ms) → `.deck-search-result` → board Main `data-quantity=1` → menu `add`→2 → `remove`×2 → disparu.
8. `deck-range` — créer deck → ajouter 1er résultat → lire son `data-deck-card-id` → `__seedOwned(thatId)` → deckbox → ranger (combobox USelect) → `data-plan-total >= 1` → confirmer → carte physiquement dans la deckbox.
9. `deck-banlist` — alerte banlist via passage du format casual → tcg (`#deck-format-select`, `data-flagged` sur `.deck-board-card`, `data-banlist-alert`).
10. `settings-storage` — `/settings` → `[data-section=storage]` → `#image-cache-size[data-cache-bytes]` numérique → `#image-cache-clear` → `0` (vérifie que les commandes Rust sont enregistrées).
11. `collection-all` — `__seedOwned` → `/search` puis `/collection` (vue « toute ma collection » ; passer par une autre route car l'app démarre déjà sur `/collection`) → fiche → `[data-entry-edit]` → `#entry-trade-qty-input` → `#entry-save-btn` → badge `[data-trade-qty]` → `#collection-only-trade` → `#collection-search`.
12. `share` — `__seedOwned` → `/share` → `#share-owner-input` → `#share-generate-btn` → `[data-share-code]` (CMSHARE1) + `#share-qr[data-qr-frames]` → `[data-share-section=receive]` → `#share-import-input` → `#share-import-btn` → `#shared-view` `.shared-card[data-shared-qty/mine]` → `#shared-only-missing` → `#shared-delete-btn`.
13. `scan` — langue (`LOB-FR005` → fr), 1re édition lue + bascule, rareté à choisir quand le code en a plusieurs (`window.__seedRarities(code, [...])`, la fixture n'a pas de raretés) ; `/scan` → `window.__scanFeed` (lignes OCR simulées : `LOB-EN005`, `MP25-EN050`) ×2 → `[data-scan-count]` / `[data-scan-entry]` ; pas de doublon tant que la carte reste ; 2e exemplaire après 3 images vides ; `[data-scan-undo]` ; mode manuel `#scan-auto-add` + `#scan-add-btn`.
14. `mobile` — fenêtre 390×844 (`browser.setWindowSize` après `waitForApp`, qui attend l'en-tête du mode bureau) : barre d'onglets (`[data-tab]`, 4 hors Android, `data-active`), bascule `[data-mobile-segment]` + création d'un rangement depuis la liste mobile, `[data-mobile-back-all]`, fiche carte en panneau du bas + ajout rapide, deck : `[data-mobile-board]` (une zone à la fois) + `[data-mobile-deck-add]` → panneau de recherche, partage `[data-mobile-share-section]`, réglages empilés (`[data-section-body]` sur chaque section, pas de `[data-section]`).
15. `mtg` — `#game-picker` (`data-current-game`) → `window.__seedMtg(échantillon Scryfall)` → recherche (une ligne par carte, `[data-mtg-filters]`) → fiche `#card-printing-select` + ajout → collection → deck (zones main/side/commander, 6 Forest acceptées, 5e Lightning Bolt refusé) → retour YGO. En E2E, la fenêtre « Which game? » n'apparaît jamais (`useCurrentGame` en mode test).
16. `db-transaction` — requêtes simultanées puis export + réimport d'une sauvegarde (`window.__txProbe`) : la transaction doit tenir (échouait avant la sérialisation de `useDatabase`).
17. `container-games` — rangement créé dans YGO (jeu coché par défaut) + un sans jeu → bascule MTG : le premier masqué en « This game », visible avec badge en « All games », puis associé aussi à MTG via « Edit ».
18. `search-select` — `#search-select-btn` → cocher / décocher (pas de fiche ouverte) → `#search-add-selected` → 2 copies rangées dans une deckbox → `.card-thumb[data-owned]` + contenu de la deckbox.
19. `riftbound` — `#game-picker` → `window.__seedRiftbound(échantillon RiftHunt)` → recherche (`[data-rb-filters]`) → fiche `#card-printing-select` + ajout → deck : 6 zones `[data-board]`, légende placée seule, champion choisi par `[data-menu-action=move-to-champion]`, 12 runes acceptées (13e refusée), 1 champ de bataille, règles `[data-deck-issue]` (identity, main, battlefields) → retour YGO.
20. `lorcana` — `#game-picker` → `window.__seedLorcana(échantillon Lorcast)` → recherche (`[data-lor-filters]`, `[data-common-filters]`) → fiche : impression Enchanted + ajout, prix en dollars (`#card-detail-price[data-price-currency=usd]`) → deck : 4 par nom complet (5e refusée), règle `main`, 3e encre → `inks` + carte en cause `[data-warned]` → retour YGO.
21. `pokemon` — `#game-picker` → `window.__seedPokemon(échantillon TCGdex)` (TCG Pocket écarté) → recherche (`[data-pk-filters]`, rééditions identiques = une ligne) → fiche : autre impression + ajout → deck : 4 Pikachu ex (5e refusée), 10 Énergies de base, 2 ACE SPEC → `ace-spec` → retour YGO.
22. `about` — Réglages → About : `#about-version[data-version]` = version de `tauri.conf.json`, `#about-github[data-href]`, What's new (`#whats-new [data-changelog-section]`), licences (`[data-license-item]`, `[data-card-data-credits]`), confidentialité (`#privacy-policy`).
23. `db-connection` — `window.__dbConnectionProbe(3000)` : 3 000 écritures successives sur la base Lorcana pendant que trois autres bases travaillent restent sur la même connexion (table TEMP), puis une transaction de 1 000 écritures annulée ne laisse rien (sans `db_pool.rs` : « database is locked », l'erreur du téléphone en v1.0.0).
24. `scan-languages` — Pokémon : `__seedPokemon` sans Asie → `__scanFeed` (lignes japonaises de l'Emonga M4-030) → `[data-scan-edition-hint][data-edition=asia]` → `#scan-edition-dismiss` ; avec l'échantillon asiatique → `[data-scan-entry="asia-M4-030"][data-scan-language=ja]` → `[data-scan-language-select]` → ko.

**Leçon deck-range** (⚠️ réutilisable) : « Dark Magician » a plusieurs artworks ; l'ordre des résultats diffère entre `/search` et la sidebar du deck → la carte possédée ≠ la carte du deck → `owned=0`. Résolu en possédant **le `card_id` exact** de la carte du deck via `__seedOwned`. Tout test qui a besoin d'un état de collection précis doit faire pareil, ne pas dépendre de l'ordre de recherche.

### Conventions de sélecteurs (validées sous WebKit)

- **`UDropdownMenu` ET `USelect`** ciblés via le slot `#item` où on rend notre markup avec `:data-menu-action` / `:data-select-value`, + `:data-menu-trigger` / `id` sur le trigger. Le contenu **téléporté** (portal) est trouvable par `document.querySelector`.
- **`USelect` v4.8 = combobox Reka** (`<button role="combobox">` + `reka-select-content-*` téléporté), PAS un `<select>` natif : on ouvre (clic trigger) puis on clique l'option téléportée portant `data-select-value`.
- `id` sémantiques kebab-case + `data-*`. **Pas de data-testid.** Inspiration : github.com/Morgawr/kechimochi.

### Contournements WebKitWebDriver (tout via `browser.execute`)

`browser.keys` (touche Échap…) n'atteint pas la WebView : fermer un panneau par son bouton ✕.
`elementSendKeys` KO → `typeInto` (setter du prototype `HTMLInputElement` **ou** `HTMLTextAreaElement` selon l'élément, descend dans le wrapper Nuxt UI si besoin, + dispatch input/change). Actions API KO → pas de scroll/clic natif. Clics natifs interceptés → `click` dispatche une séquence pointer/mouse. `free(): corrupted unsorted chunks` à la fermeture = inoffensif. Éléments `opacity-0 group-hover` → le clic JS marche quand même.

## Fixture de cartes YGO

`e2e/fixtures/cards-ygo.test.db` (~244 Ko) : **54 cartes** (~20 noms classiques + artworks alt + alias), 663 printings, **1 Forbidden (Pot of Greed, passcode 55144522)**, FTS « Dark » = 20, zéro violation FK. Régénérable via `build-fixture.sh` (sélection par NOM, inclut alt arts + alias, lookups entières, rebuild FTS, check FK, aplatit le WAL). `.gitignore` a une exception `!e2e/fixtures/cards-ygo.test.db`.

## Outils hors suite

- **Mesure des performances** : `cd e2e && xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./perf/perf.spec.ts` (2000 cartes synthétiques ; cf. [architecture.md](architecture.md) « Performances »). Côté services : `cd app && npx vitest run test/unit/perf.test.ts --reporter=verbose`.
- **Captures mobiles** : `cd e2e && SCREENS_DIR=/tmp/out SCREEN_DARK=1 xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./screens/mobile.spec.ts` (390×844).
- **Captures multi-appareils** : `cd e2e && SCREENS_DIR=/tmp/out xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./screens/devices.spec.ts`.
- **Captures du README** : cf. [development.md](development.md) « README screenshots ».
- **Vrais catalogues** (réseau) : `MTG_GZ=… mtgFullImport`, `RB_LIVE=1 riftboundLive`, `LOR_LIVE=1 lorcanaLive`, `PKM_LIVE=1 pokemonLive` (commandes dans [CLAUDE.md](../CLAUDE.md)).
