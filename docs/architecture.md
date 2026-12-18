# Architecture

Référence technique de CardManager. Les règles de travail sont dans [CLAUDE.md](../CLAUDE.md), les règles et sources de chaque jeu dans [games/](games/), les tests dans [testing.md](testing.md), les choix arrêtés par Félix dans [decisions.md](decisions.md), la suite dans [roadmap.md](roadmap.md).

Principe directeur : tout ce qui n'est pas une règle propre à un jeu est **commun** (une fonction existe pour tous les jeux ou pour aucun) ; ce qui est propre à un jeu passe par son module (`GameModule`).

## Pile

- **Stack** : Tauri v2 (Rust) + Nuxt 4 SPA (`app/`) + Nuxt UI v4 (4.8.1, embarque Reka UI) + Tailwind v4 + SQLite (`tauri-plugin-sql`) + VueUse. `withGlobalTauri: true`.
- **OS de dev** : CachyOS (Arch). Bases dans `~/.config/com.card-manager.app/`.

## Carte du dépôt

```
CardManager/                  # dépôt Vagharlix/CardManager (anciennement card-manager)
├── package.json              # racine (name: "card-manager") : @tauri-apps/cli, concurrently,
│                             #   wait-on ; scripts dev/build/tauri ; pnpm-lock.yaml ici
├── CLAUDE.md                 # règles de travail (lu par Claude Code)
├── docs/                     # architecture, jeux, tests, décisions, feuille de route, historique
├── .claude/                  # settings.json, hooks/session-start.sh (sessions cloud : install deps app/), skills/ (release, add-game)
├── src-tauri/
│   ├── src/lib.rs            # db_name() (test/dev/prod) + enregistrement migrations + commandes
│   ├── src/image_cache.rs    # protocole cardimg (images servies depuis le cache disque, téléchargées au besoin) + commandes taille / vider / élaguer
│   ├── src/card_sources.rs   # (std seul, testé) URL des images par jeu (indices : Riftbound, Lorcana, Pokémon) + URL autorisées (GET par préfixe, POST exactes)
│   ├── src/card_data.rs      # téléchargement en flux des données en masse (Magic : JSONL gzip) : jsonl_open/next/close, card_data_get, card_data_post (prix Magic par lots, GraphQL TCGdex)
│   ├── src/cache_store.rs    # logique disque du cache (std seul, testée par rustc --test)
│   ├── src/db_pool.rs        # UNE connexion SQLite par base : remplace le pool du plugin sql après son load (commande db_single_connection, cf. « Bases de données »)
│   ├── plugins/card-scanner/ # plugin LOCAL Android : OCR ML Kit (commande `recognize`), Kotlin dans android/
│   ├── plugins/safe-area/    # plugin LOCAL Android : marges système → variables CSS --safe-* (commande `insets`)
│   ├── plugins/google-auth/  # plugin LOCAL Android : connexion Google native (Identity AuthorizationClient), commandes `authorize`, `clear_token`
│   ├── src/google.rs         # commandes google_request (HTTPS vers *.googleapis.com seulement) + oauth_loopback_start/wait
│   ├── src/oauth_loopback.rs # retour OAuth desktop sur 127.0.0.1 (std seul, testé par rustc --test)
│   ├── capabilities/         # default.json, mobile.json (barcode-scanner), android.json (card-scanner, safe-area, google-auth)
│   ├── build.rs              # rerun-if-env-changed=VITE_TEST_MODE
│   └── migrations/
│       ├── user/001_initial.sql, 002_settings.sql, 003_collection_printing.sql,
│       │        004_detach_deleted_collection.sql, 005_binder_slots_multi_copy.sql,
│       │        006_collection_trade_qty.sql, 007_shared_collections.sql,
│       │        008_collection_rarity_edition.sql, 009_sync_state.sql, 010_container_games.sql,
│       │        011_deck_boards.sql
│       ├── ygo/001_initial.sql, 002_printing_rarities.sql, 003_card_contract.sql (vues communes), 004_card_hashes.sql,
│       │       005_card_prices.sql (prix), 006_release_dates.sql (ygo_details.released_at)
│       ├── mtg/001_initial.sql   # Magic (Scryfall) : une carte = une impression ; 002_incremental.sql (promo / variation, needs_full) ; 003_prices_rulings.sql
│       ├── riftbound/001_initial.sql  # Riftbound (RiftHunt) : une carte = une impression ; card_legality = vue datée ; 002_prices_rulings.sql
│       ├── lorcana/001_initial.sql    # Lorcana (Lorcast) : une carte = une impression, carte logique = nom complet ; prix compris
│       └── pokemon/001_initial.sql    # Pokémon (TCGdex) : une carte = une impression, carte logique = empreinte de la carte en jeu ; pk_sets ; prix compris ; 002_editions.sql (catalogue asiatique, pk_names)
├── app/                      # racine de config Nuxt (package.json "app", scripts generate/dev/build/typecheck/knip)
│   ├── knip.jsonc            # code inutilisé : points d'entrée et dépendances que knip ne voit pas
│   ├── pnpm-lock.yaml
│   ├── vitest.config.ts      # alias ~ -> app/app, env node, include test/unit/**
│   ├── test/unit/            # tests Vitest (HORS de app/app, donc pas vus par Nuxt)
│   │   ├── deckLink, collection, decks, containers, share, scan, settings,
│   │   │   search, cardDetail, userSync, drive, backup, perf, multiGame,
│   │   │   mtgImport, mtg, mtgFullImport, riftbound, riftboundLive, prices, lorcana, lorcanaLive,
│   │   │   pokemon, pokemonAsia, pokemonLive, scanScripts (.test.ts)
│   │   ├── fixtures/fake-game/   # schéma de la base de cartes du FAUX JEU
│   │   ├── fixtures/scryfall-sample.jsonl  # 36 vraies impressions Scryfall (pièges choisis), aussi utilisé par l'E2E
│   │   ├── fixtures/rifthunt-sample.json   # 59 vraies impressions Riftbound (bulk + objets carte), aussi utilisé par l'E2E
│   │   ├── fixtures/lorcast-sample.json    # 37 vraies impressions Lorcana (+ toutes les extensions), aussi utilisé par l'E2E
│   │   ├── fixtures/tcgdex-sample.json     # 24 vraies cartes Pokémon (+ toutes les extensions, dont TCG Pocket), aussi utilisé par l'E2E
│   │   ├── fixtures/tcgdex-asia-sample.json # 19 vraies cartes asiatiques (ja, zh-tw, th, id, zh-cn, ko ; Emonga M4-030) + noms fr / de, aussi utilisé par l'E2E
│   │   └── helpers/testDb.ts, seed.ts, ygoCards.ts, fakeGame.ts
│   └── app/                  # ⚠️ DOUBLE app/ : LE CODE SOURCE RÉEL est ici
│       ├── pages/            # decks/[id].vue, decks/index.vue, collection.vue, index.vue,
│       │                     #   search.vue, settings.vue  (PAS de containers.vue)
│       ├── components/
│       ├── composables/useDatabase.ts   # ⚠️ ici (pas services/), parfois importé ~/services/useDatabase
│       ├── composables/useSettings.ts   # store réactif global des settings
│       ├── services/deckLink.ts
│       ├── services/settings.ts, services/game/ (définitions par jeu : types/common/ygo/index)
│       ├── services/game/modules/      # MODULES DE JEU : point d'entrée unique de chaque jeu (index = registre, ygo.ts)
│       ├── services/card/meta.ts       # contrat commun des bases de cartes (root, nom, type, légalité, raretés)
│       ├── services/{card,scan,search}/ygo.ts, services/deck/ygo.ts, services/sync.ts  # tout ce qui est YGO
│       ├── services/{card,scan,search,deck,game}/mtg.ts, services/mtgData/ (import.ts pur, sync.ts)  # tout ce qui est Magic
│       ├── components/MtgSearchFilters.vue  # filtres de recherche Magic (searchFilters.vue = YGO)
│       ├── services/{card,scan,search,deck,game}/riftbound.ts, services/riftboundData/ (import.ts pur, sync.ts)  # tout ce qui est Riftbound
│       ├── components/RiftboundSearchFilters.vue  # filtres de recherche Riftbound
│       ├── services/{card,scan,search,deck,game}/lorcana.ts, services/lorcanaData/ (import.ts pur, sync.ts), components/LorcanaSearchFilters.vue
│       ├── services/{card,scan,search,deck,game}/pokemon.ts, services/pokemonData/ (import.ts pur, sync.ts), components/PokemonSearchFilters.vue
│       ├── components/CommonSearchFilters.vue  # panneau commun de la recherche (tri, extension, rareté, format), tous les jeux
│       ├── services/search/common.ts   # requête FTS sûre (ftsMatch), tri commun (orderClause)
│       ├── services/prices.ts          # prix (lecture, valeur, mise à jour) ; priceRows.ts (lignes écrites par les sources, module feuille) ; utils/currency.ts
│       ├── services/rulings.ts         # clarifications de règles (routeur : Magic services/mtgData/rulings.ts, Riftbound)
│       ├── services/cardDataQueue.ts   # file des écritures lourdes dans les bases de cartes (mises à jour, prix)
│       ├── services/scan/language.ts   # langue devinée d'après le texte (scan : écritures, mots courants, chinois simplifié / traditionnel)
│       ├── services/scan/scripts.ts    # écritures lues par l'OCR (latin, japonais, coréen, chinois) : par jeu, rotation d'une image à l'autre
│       ├── components/ScanEditionHint.vue # scan : « édition non téléchargée » (Pokémon asiatique) + bouton Download
│       ├── utils/avif.ts               # le moteur décode-t-il l'AVIF ? (images Lorcana)
│       ├── services/appInfo.ts         # version, journal de la version (.github/release-notes.md), mises à jour (releases GitHub), « What's new »
│       ├── utils/changelog.ts          # lecture du journal (sections ### Added / Changed / Fixed, puces) ; components/ChangelogView.vue
│       ├── components/AboutPanel.vue, WhatsNewModal.vue, WhatsNewOnUpdate.vue  # Réglages → About ; fenêtre au 1er lancement d'une version
│       ├── data/licenses.json          # licences des dépendances (généré par scripts/licenses.mjs)
│       ├── utils/hash.ts               # empreinte cyrb53 (mises à jour incrémentales des bases de cartes)
│       ├── services/cardData.ts        # mise à jour de la base de cartes d'un jeu (routeur) + cardDataProgress.ts
│       ├── composables/useCurrentGame.ts, components/GamePicker.vue, GameLaunchModal.vue, utils/gameUi.ts
│       ├── services/imageCache.ts      # wrappers des commandes Rust du cache d'images (taille, vider, élaguer)
│       ├── composables/useCardImage.ts # adresse cardimg:// d'une image de carte (cardImageUrl)
│       ├── components/virtualGrid.vue  # grille/liste virtualisée (@tanstack/vue-virtual) des grandes listes
│       ├── components/collectionCard.vue # carte de la page Collection (props simples : re-rendu ciblé)
│       ├── utils/userWrites.ts         # compteur d'écritures user.db (raccourci de la synchro au retour dans l'appli)
│       ├── services/share/             # partage : codec.ts (format CMSHARE1), frames.ts (QR animé), index.ts (service)
│       ├── pages/share.vue + components/QrScanner.vue   # écran de partage + scanner caméra continu (mobile)
│       ├── services/backup.ts          # sauvegarde fichier : export/import JSON, export CSV, restauration
│       ├── services/userSync/          # synchro ENTRE APPAREILS (≠ services/sync.ts = base de cartes) : tables, snapshot, merge, index, google, drive, cloud
│       ├── composables/useDeviceSync.ts # état global de la synchro (run au lancement, epoch → remontage de page)
│       ├── services/scan/              # OCR : text.ts (codes d'impression, noms, stabilisation), index.ts (identification)
│       ├── pages/scan.vue              # scan de cartes en session (Android)
│       ├── composables/useRearCamera.ts, utils/platform.ts (isAndroid)
│       ├── utils/db-names.ts
│       ├── plugins/test-reset.client.ts # helpers de test (VITE_TEST_MODE)
│       └── app.vue
├── e2e/                      # runner WebdriverIO — utilise npm (package-lock.json), pas pnpm
│   ├── wdio.conf.ts
│   ├── specs/*.spec.ts
│   ├── specs/helpers.ts
│   ├── perf/perf.spec.ts     # OUTIL de mesure (2000 cartes), hors suite : --spec ./perf/perf.spec.ts
│   ├── screens/              # OUTILS de captures (README, mobile, appareils), hors suite
│   └── fixtures/             # cards-ygo.test.db (committée), build-fixture.sh, passcodes.txt
├── scripts/android-keystore.sh   # génère la clé de signature APK + affiche les secrets GitHub (cf. « Versions publiées »)
├── scripts/licenses.mjs      # liste des licences des dépendances → app/app/data/licenses.json (Réglages → About)
├── scripts/readme-prices.py  # vrais prix du jour pour les captures du README
└── .github/                  # workflows/ (checks, e2e, release), dependabot.yml, PULL_REQUEST_TEMPLATE.md,
                              #   ISSUE_TEMPLATE/, release-notes.md (notes de la prochaine version), release-install.md
```

**Pièges de structure :**
- **Double `app/`** : le code vit dans `app/app/`. Ne pas se tromper de niveau.
- **Nommage INCOHÉRENT des composants** (vérifié, respecter le casing réel pour `git add`) :
  - Conteneurs/cartes = **camelCase** : `cardDetail.vue`, `cardThumb.vue`, `artThumb.vue`, `containerTree.vue`, `containerCreateModal.vue`, `containerPicker.vue`, `containerEditModal.vue`, `binderView.vue`, `unrangedCardPicker.vue`.
  - Decks = **PascalCase** : `DeckCard.vue`, `DeckBoard.vue`, `DeckboxRangeModal.vue`.
- **Trois `package.json`** (racine / `app/` / `e2e/`), trois installs distincts.
- La gestion des conteneurs (ContainerTree, BinderView, deckbox/binder/bulk + « non rangées ») vit **dans `collection.vue`**, route `/collection` — il n'y a pas de page dédiée. Vue par défaut : **« Toute ma collection »** (`ALL_ID = '__all__'`, à côté de `UNRANGED_ID` dans `utils/container.ts`). L'accueil `/` redirige vers `/collection`.

## Bases de données

Deux sortes de bases, nom suffixé selon le mode.

- **Une base de cartes par jeu** (`GameDefinition.cardDb`, ex. `cards-ygo`), ouverte par `useDatabase().cards(game)` — seul point d'accès. **Contrat commun** (ce que lisent les couches génériques, via `services/card/meta.ts`) : `cards(id, name, image_url*, legal_text)`, `printings`, `printing_rarities`, et deux vues que chaque jeu définit sur son schéma : `card_meta(card_id, root, type)` (une ligne par carte ; `root` = carte logique, les artworks la partagent ; `type` = indication pour le moteur de deck) et `card_legality(card_id, format, status)` (pas de ligne = aucune restriction). YGO : migration `ygo/003`.
- **Contrat commun ajouté (v1.0)** : `card_prices(card_id, printing, currency, normal, foil, source, updated_at)` dans **chaque** base de cartes (`printing` = '' pour la carte ; YGO : code d'impression, ou « code@rareté ») et `sync_meta.prices_at` ; `card_rulings(root, position, published, source, question, text, url)` pour Magic (+ `card_rulings_fetched`) et Riftbound.
- **`user.db`** — collection, containers, decks, settings. Migrations `user/001` (collection, containers, decks, deck_cards, deckbox_cards, deckbox_decks, binder_slots, bulk_box_contents, *_details, vue `card_locations`), `002` (settings k/v + seed), `003` (`printing_id` sur collection), `004` (nettoyage des assignations d'entrées soft-deleted), `005` (`binder_slots` reconstruite sans `UNIQUE(collection_id)` : plusieurs cases par pile ; vue `card_locations` recréée), `006` (`collection.trade_qty` : copies proposées à l'échange, 0..quantity borné par l'app), `007` (`shared_collections` : collections reçues, une par (jeu, propriétaire), code stocké tel quel), `008` (`collection.rarity` TEXT NULL = non précisée, `collection.first_edition` 0/1), `009` (`sync_state` k/v : `device_id`, `base` = instantané de la dernière synchro, `backup` = état local avant la dernière fusion ; jamais synchronisée), `010` (`containers.games` : jeux d'un rangement, « ygo,mtg », NULL = tous les jeux ; les rangements existants prennent les jeux de leurs cartes), `011` (`deck_cards` reconstruite : `board` accepte tout nom de zone court, `CHECK(length(board) BETWEEN 1 AND 32)`, pour les zones Riftbound ; vue `card_locations` recréée).

Le schéma propre à chaque jeu (tables, vues, `sync_meta`) est décrit dans sa fiche : [Yu-Gi-Oh!](games/ygo.md), [Magic](games/mtg.md), [Riftbound](games/riftbound.md), [Lorcana](games/lorcana.md), [Pokémon](games/pokemon.md).

**Choix du nom** (`app/app/utils/db-names.ts`, `dbName(base)`) : `.test.db` si `VITE_TEST_MODE==='true'`, `.dev.db` si `import.meta.env.DEV`, sinon `.db`. Exporte `DB_NAMES = {user, ygo}`.

**Côté Rust** (`src-tauri/src/lib.rs`, `db_name()`) : `option_env!("VITE_TEST_MODE")==Some("true")` → `.test.db` ; `cfg!(debug_assertions)` → `.dev.db` ; sinon `.db`.

**`useDatabase.ts`** : cache les connexions via une promesse partagée (une seule init concurrente) ; applique `PRAGMA foreign_keys = ON` par connexion (best-effort) ; `resetDatabaseInstance()` existe. **Requêtes sérialisées par base** (`serialized()`, une à la fois) : tauri-plugin-sql ouvre jusqu'à 10 connexions dès que des requêtes partent en même temps et les prête à tour de rôle (file FIFO de sqlx) → les commandes d'une transaction (`BEGIN`…`COMMIT` : synchro, sauvegarde, imports de cartes) tombaient sur des connexions différentes. Bug réel (nov. 2026) : synchro qui échouait sur le 2e appareil (celui qui intègre les données de l'autre). E2E `db-transaction` le reproduit.

**Une seule connexion par base** (v1.0.1, `src-tauri/src/db_pool.rs`) : sérialiser ne suffisait pas. sqlx rend une connexion au pool dans une tâche lancée après la réponse (avec un « ping ») ; une requête arrivée avant trouve la file vide et le pool en ouvre une autre. Dès qu'il y en a deux, les requêtes alternent : le `BEGIN` d'un import sur l'une, la moitié des `INSERT` sur l'autre, hors transaction, qui bloquent sur le verrou d'écriture → « database is locked » (code 5) au bout de 5 s. Bug réel (v1.0.0) : installation de Lorcana / Pokémon sur téléphone à chaque fois ; sur PC seulement quand d'autres bases travaillent en même temps (sonde : 0 changement de connexion sur 3 000 requêtes au repos, ~1 sur 3 avec de l'activité sur trois autres bases). Remède : `useDatabase` appelle `db_single_connection` juste après chaque `Database.load` (migrations faites) → pool sqlx d'**une** connexion, mêmes options de connexion (foreign_keys, busy_timeout 5 s), **sans** `max_lifetime` ni `idle_timeout` (sqlx fermait sinon au bout de 30 min une connexion rendue au pool, même au milieu d'une transaction). Tests : E2E `db-connection` (`window.__dbConnectionProbe` : table TEMP = même connexion, transaction de 1 000 écritures sous charge), `cargo test --lib db_pool` (pool par défaut qui change de connexion, pool d'une connexion qui n'en change jamais).

**Procédure de reset dev** (si checksum cassé) : fermer l'app → `rm user.dev.db*` (et/ou `cards-ygo.dev.db*`) → `pnpm dev` recrée à neuf → re-sync des cartes dans l'app si la base ygo a été supprimée → **régénérer la fixture** (`./e2e/fixtures/build-fixture.sh`).

## Modules de jeu

- **Module de jeu** (`services/game/modules/`) : `GameModule { def, deck, search, detail, scan?, cardData? }` ; `registerGameModule` (aussi pour les tests), `gameModule(game)`. Les routeurs (`deckEngine`, `searchCards`, `getCardDetail`, `canScan`/`identifyCard`, `syncCardData`) passent par lui. Checklist « ajouter un jeu » en tête de `modules/index.ts` (définition, migrations + `lib.rs`, module, une branche dans `image_cache.rs`, panneau de filtres facultatif dans `utils/gameUi.ts`).
- **Contraintes de user.db** à respecter par un jeu : états = sous-ensemble de NM/LP/MP/HP/DMG (CHECK de `collection.condition`, libellés libres), zones de deck : tout nom court (migration user 011), à déclarer dans le type `Board` (`deck/types.ts`). Règles qui portent sur le deck entier : `DeckEngine.deckIssues` (facultatif). Images non déductibles de l'id : indices (`card_sources::needs_hint`, `image_sources_set`).
- **Jeu courant** : `useCurrentGame()` (choix de session, sinon jeu favori, sinon le 1er). Les pages lisent `const GAME = useCurrentGame().game.value` ; changer de jeu **remonte la page** (clé de page d'`app.vue`) et relance la mise à jour de sa base de cartes. `GamePicker` (en-tête desktop, titre de Collection mobile, `#game-picker`) et `GameLaunchModal` (`[data-game-choice]`, `#game-launch-remember`) n'apparaissent qu'avec plusieurs jeux.
- **Format des cartes** : `GameDefinition.cardAspect` (largeur / hauteur ; défaut `CARD_ASPECT_STANDARD` = 63/88, YGO 59/86) → `cardAspectOf(game)`, `useCurrentGame().cardAspect`, variable CSS `--card-aspect` posée par `app.vue` ; utilitaires Tailwind `aspect-card` / `aspect-card-landscape` (`main.css`). **Jamais de proportion en dur** (`aspect-[0.686]` a disparu) ; `VirtualGrid` estime ses lignes avec le format du jeu ; cadre de scan idem.
- **Cartes imprimées en paysage** (champs de bataille Riftbound, comme RiftHunt / les images de Riot en 1039×744) : dans une case portrait (grilles, classeurs, recherche du deck), l'image est **tournée d'un quart de tour** pour la remplir (`composables/useCardFit.ts`, `fitStyle` pur et testé : orientation de l'image comparée à celle de sa case au chargement, rien à savoir d'avance ; `ArtThumb :rotate="false"` pour un recadrage voulu, ex. couverture de deck ; `img-class`). Fiche : `CardDetail.landscape` → cadre paysage (`[data-landscape]`). Deck : `BoardDef.landscape` → cases paysage, moins de colonnes (zone Battlefields).
- **Génériques** : collection, rangements, decks (zones et limites lues dans le moteur ; `getDeckContents` / `validateDeck` / `planDeckToDeckbox` déduisent le jeu du deck), partage, sauvegarde (CSV : noms par jeu), fiche carte (`CardDetail.facts` / `badges` fournis par le module), images (protocole `cardimg://<jeu>/<taille>/<id>`, `cardImageUrl` / `useCardImage`, ids filtrés par `cache_store::parse_image_path` / `is_safe_name`, YGO garde son dossier de cache historique).
- **Partage v2** : `CMSHARE2:` pour les ids non numériques (ids triés, préfixe commun + reste en UTF-8) ; l'encodeur garde v1 dès que tous les ids sont numériques. QR animé : morceaux = code sans `CMSHARE1:` (v1, compatible avec les versions précédentes) ou sans `CMSHARE` (« 2:… »).
- **Faux jeu de test** (`helpers/fakeGame.ts` + `fixtures/fake-game/001_cards.sql`, ids texte, variantes sans alias, interdictions par format, héros en zone commander) : `multiGame.test.ts` le fait traverser collection, rangements, decks, rangement deck → deckbox, recherche, fiche, raretés, partage v2 + QR animé, CSV, synchro entre appareils. **Garde** dans le même fichier : aucun `'ygo'` / `ygo_details` / `ygoprodeck` hors des fichiers propres à YGO (liste `YGO_FILES`).

## Mises à jour des bases de cartes

- **Principe** : n'écrire que ce qui a changé ; **tout se fait en arrière-plan, même la 1re installation d'une base, pour tous les jeux** (décision de Félix, nov. 2026 : plus d'écran bloquant). Pastille commune `[data-card-update]` (`[data-first-install]` pendant une installation ; nom du jeu affiché) ; cartes consultables pendant une mise à jour (une transaction, l'ancienne base reste lisible). Le routeur `syncCardData` (`services/cardData.ts`) pose `syncingGame` / `syncFirstInstall` et, à la fin d'une installation réussie, incrémente `cardDataInstalled` (dans la clé de page d'`app.vue` → la page relit ses cartes). Pendant l'installation, la recherche et le panneau de recherche du deck affichent `CardDataPending.vue` (`[data-card-data-pending]`, progression) au lieu de « rien trouvé ». Échec → notification avec « Retry » (sinon au prochain lancement ou Réglages → Check for updates). Les sources (`syncYgo`, `syncMtg`, `syncRiftbound`) ne gèrent plus l'affichage. Une mise à jour à la fois : `syncCardData` met les demandes en file (changer de jeu pendant une mise à jour télécharge quand même la base du nouveau jeu ensuite). `CardDataSource.sync` renvoie un `CardDataReport { changed, removed }`.
- Sources et rythme de chaque jeu : voir sa fiche dans [games/](games/).

## Fonctions communes

- **Prix** (`services/prices.ts`, `GameModule.prices : { currencies, maxAgeDays, perCard?, refresh }`) : table `card_prices` dans chaque base. Lecture : impression + rareté, impression, puis carte (`pickPrice` / `priceRowFor`), foil s'il est coté sinon normal, **devise choisie jamais convertie** (`displayCurrency` : la préférence si le jeu la fournit, sinon la sienne — Lorcana : USD seulement). Sources : YGOPRODeck (Cardmarket € / TCGplayer $ par carte, TCGplayer par impression et « code@rareté », avec le fichier complet ; `refreshYgoPrices` chaque semaine), Scryfall (toutes les impressions à l'import complet, `prices` dans `SCRYFALL_KEYS` ; cartes possédées par lots de 75 en POST `/cards/collection`), RiftHunt (`/bulk/prices`, chaque jour), Lorcast (avec le catalogue), TCGdex (REST carte par carte, au plus `PRICE_BATCH` = 1500 par passage). `refreshPrices(game)` au lancement (`app.vue`, après la base de cartes) : rien si `prices_at` est plus récent que `maxAgeDays` ; sources complètes dans la file `cardDataQueue` (jamais pendant un import du même jeu), sources carte par carte (`perCard`) **hors de la file** (écritures courtes, cartes les plus anciennement chiffrées d'abord). `refreshCardPrices` : fiche ouverte (perCard), prix manquant ou trop vieux. `pricesVersion` : les écrans relisent leurs valeurs.
- **Valeur** : `listCollectionCards` / `listUnrangedCards` / `listContainerCards` / `listBinderSlots` renvoient `value` (`valuesByGroup`) ; tri `value` ; `collectionCard.vue` `[data-card-value]` ; titre de la vue `[data-view-value]` ; fiche `#card-detail-price[data-price][data-price-foil][data-price-currency]`, `[data-copies-value]`, `[data-printing-price]`. Réglages → Prices : `#settings-price-currency` (réglage `price_currency`, synchronisé), `#prices-update-btn`, `[data-prices-updated]`.
- **Recherche commune** : `SearchParams.common { set, rarity, format }` + `sort` (`relevance` | `name` | `newest` | `oldest`) ; `CardSearchEngine.options()` (extensions récentes d'abord, raretés dans l'ordre du jeu, formats du moteur de deck sauf casual) ; `CommonSearchFilters.vue` (`[data-common-filters]`, `#search-sort`, `#search-set-filter` (USelectMenu virtualisé), `#search-rarity-filter`, `#search-format-filter`). Avec un filtre d'extension / rareté, l'impression correspondante est montrée. **YGO : une ligne par carte logique** (`alias IS NULL`). Requête FTS sûre partagée (`ftsMatch` : mots entre guillemets) ; nom exact en tête partout.
- **Règles de deck communes** : taille de chaque zone (`boardSizeIssues`, code = id de la zone) pour tous les jeux, sauf si le moteur a déjà signalé cette zone ; `DeckEngine.boardSize(board, format)` (null = le moteur vérifie lui-même). **Magic Commander** (`deck/mtg.ts`, `mtgIssues`) : 1–2 commandants (`canBeCommander`, `pairOk` : Partner, Partner with, Friends forever, Background, Doctor's companion), 100 cartes, **identité de couleur** (`identity`, cartes en cause encadrées), zone Commander vide hors Commander (`zone`).
- **Clarifications de règles** (`GameModule.rulings`, `services/rulings.ts`) : Magic (Scryfall `/cards/<id>/rulings` à la demande, gardées 30 j, hors ligne = ce qu'on a), Riftbound (RiftHunt `/bulk/rulings` = Riftbound FAQ, CC BY-SA 4.0, avec le catalogue au plus tous les 7 j ; renvois aux règles « [355.10] » retirés). Fiche : `#card-rulings[data-rulings-count]`, `#card-rulings-toggle`, `[data-ruling]`.
- **Langue au scan** : `identifyCard` devine la langue d'après le texte (`guessLanguage` : mots courants, écritures ja / ko / zh) quand le moteur du jeu n'en lit pas, parmi les langues du jeu, seulement si le texte penche nettement.
- **Jeux proposés** : réglage `enabled_games` (synchronisé ; vide = tous) → `useCurrentGame().games` (sélecteur, fenêtre « Which game? », favori) ; Réglages → Games `[data-enabled-game]` (au moins un). Un jeu masqué garde ses données.
- `GameDefinition.foilLabel` (Pokémon « Reverse holo ») : libellé de la case foil.
- **Réglages → About** (`AboutPanel.vue`, section `about`) : icône de l'appli, version (`#about-version[data-version][data-channel]` : « Stable 1.0.0 (30/11/2026 08:45) » ; version lue dans `src-tauri/tauri.conf.json` à la construction, date = `__BUILD_TIME__` défini dans `nuxt.config`), **Check for updates** (`#about-check-updates` : dernière release GitHub par l'API publique, pré-versions comprises si la version installée en est une ; plus récente → fenêtre avec ses notes + « Download » vers la page de la release ; sinon « No new updates available »), **What's new** (`#about-whats-new`), **Open source licenses** (`#about-licenses`, `[data-license-item]`, `[data-card-data-credits]` : sources des données et marques), **Privacy policy** (`#about-privacy`), lien GitHub seul (`#about-github[data-href]`). Pas de site, pas de Discord, pas de « coming soon », pas de « help translate » (choix de Félix).
- **« What's new » au 1er lancement d'une nouvelle version** (`WhatsNewOnUpdate.vue` dans `app.vue`, `shouldShowWhatsNew`) : version vue gardée dans le réglage `last_seen_version` (propre à l'appareil : ni synchronisé ni sauvegardé) ; pas à la 1re installation ; une installation sans version vue mais avec des données = mise à jour depuis une version d'avant cet écran → affichée ; attend la fermeture de « Which game? » ; jamais en E2E. Contenu = `.github/release-notes.md` embarqué à la construction (`?raw`), rendu par `ChangelogView` (`#whats-new`, `[data-changelog][data-changelog-version]`, `[data-changelog-section=added|changed|fixed]`, `[data-changelog-item]`), sans HTML brut ; liens http(s) ouverts dans le navigateur (`utils/external.ts`, plugin opener).
- **Licences** : `node scripts/licenses.mjs` après l'ajout d'une dépendance (npm `dependencies` d'`app/package.json` + crates de `src-tauri/Cargo.toml`, hors plugins locaux) ; `about.test.ts` échoue si une dépendance manque.
- **Imports circulaires** : `services/prices` → `game/modules` → modules → importeurs. Les importeurs purs importent `services/priceRows` (feuille), les réglages `utils/currency` (feuille) ; jamais d'utilisation **au chargement** d'une valeur importée d'un module du cycle (bug réel : `new Set(LOR_INKS)` vide au chargement, cf. [CLAUDE.md](../CLAUDE.md)).

## Réglages

- `services/game/` : registre par jeu (`GameDefinition` : conditions, langues, défauts). Les couches génériques interrogent le registre, jamais de valeurs YGO en dur.
- `services/settings.ts` (DB + cache) + `composables/useSettings.ts` (store réactif `createGlobalState`, écriture directe, `ensureLoaded()` au boot).
- Défauts d'ajout en collection résolus par jeu (`services/collection.ts`) ; `settings.vue` branchée ; `cardDetail.vue` consomme le registre.
- **Stockage** : taille du cache affichée, vidage, limite appliquée (LRU par mtime : un fichier relu est « touché ») à l'enregistrement et au lancement, au plus une fois par jour (`app.vue` → `pruneImageCache`, `localStorage.imageCachePrunedAt`). Une image supprimée du disque est retéléchargée à sa prochaine demande (protocole `cardimg`, cf. « Performances »).
- **Synchronisation** : version locale affichée (numéro YGOPRODeck, ou date de la dernière mise à jour pour Magic), « Check for updates » et « Download everything again » (`force`), bilan en notification (`CardDataReport` : nouvelles / modifiées / retirées), progression `[data-sync-status]`.
- **Partage** (nom affiché, même réglage que la page Partage) et **Apparence** (thème système / clair / sombre, `useColorMode`) : sections ajoutées avec la refonte mobile (plus de bouton de thème dans l'en-tête sur mobile).
- `favoriteGame` / `showGamePicker` sont consommés par `useCurrentGame` (jeu ouvert au lancement, fenêtre « Which game? ») ; invisibles tant qu'il n'y a qu'un jeu.

## Collection

- **Toute ma collection** : `listCollectionCards(game, { search, onlyTrade, sort })` (`services/collection.ts`) — une ligne par carte logique (artworks regroupés, vignette = artwork le plus possédé), quantités possédée / à l'échange / non rangée ; tri nom / quantité / ajout récent. Barre de filtres dans `collection.vue` (recherche debounced 250 ms).
- **Retirer, modifier** : `removeCard` détache l'entrée de ses rangements (deckbox, classeur, boîte) avant le soft delete ; `updateCard` refuse une quantité inférieure aux copies rangées (`QUANTITY_BELOW_ASSIGNED`, notification dédiée dans `cardDetail.vue`). Les requêtes d'assignation joignent `collection … AND c.deleted_at IS NULL`.
- **À l'échange** : `trade_qty` par pile, édité dans la fiche carte (`#entry-trade-qty-input`), borné à la quantité (à l'ajout, à la modification, et quand la quantité baisse). Prérequis du partage. La vente n'est pas modélisée : à ajouter le jour où on en a besoin.

## Rangements par jeu

- Un rangement est associé à **aucun, un ou plusieurs jeux** (`containers.games`, `encodeGames` / `decodeGames`, `containerInGame` dans `services/containers.ts`) ; aucun = proposé partout. À la création, le jeu affiché est coché par défaut (`containerGameSelect.vue`, `[data-container-game-option]`, `[data-selected]`), modifiable dans « Edit » (`#container-edit-save`).
- Liste (`containerTree.vue`) : « This game » / « All games » (`[data-storage-filter=game|all]`, mémorisé en `localStorage.storageShowAllGames`) ; en « All games », ceux du jeu affiché d'abord, puis par jeu, badge `[data-container-games]` (« YGO · MTG »). Les choix de rangement (`listContainers(game)` / `listContainersWithCapacity(game)` : fiche carte, sélection, deck → deckbox, ajout groupé) ne proposent que ceux du jeu. Les cartes déjà rangées ne bougent pas.
- Tests : `containers.test.ts` (encodage, filtres, migration 010), `userSync.test.ts` (synchro des jeux), E2E `container-games`.

## Recherche : sélection multiple

- `#search-select-btn` (`[data-active]`) : un clic coche au lieu d'ouvrir la fiche (`CardGrid` `selectable` / `selectedIds`, `.card-thumb[data-selected]`) ; sélection gardée entre pages et recherches ; barre `#search-selection-bar[data-selected-count]`, `#search-clear-selection`, `#search-add-selected`.
- Ajout groupé : `#search-batch-qty` (copies de chaque carte), `#search-batch-storage` (rangement du jeu, facultatif), `#search-batch-confirm` → `addCard` (défauts du jeu) puis `assignCardToContainer`. `.card-thumb[data-owned]` = carte possédée. E2E `search-select`.

## Partage de collection (sans serveur)

- **But** : montrer à un autre joueur ma collection et ce que je propose à l'échange ; il la voit croisée avec la sienne (« tu l'as ×n » / « manquante »).
- **Format** (`services/share/codec.ts`) : `CMSHARE1:` + base32( deflateRaw( binaire ) ). Binaire = jeu, nom, date, puis par carte (triée) écart d'id + quantité + quantité à l'échange, en varints. Base32 majuscule → jeu **alphanumérique QR** (mode le plus dense) et robuste au copier-coller (décodage insensible à la casse et aux espaces). Ids numériques canoniques (passcodes YGO) ; ids non numériques (uuid Magic, ids texte) → `CMSHARE2:` (cf. « Modules de jeu », « Partage v2 »). ~5,7 car./carte : 1000 cartes ≈ 5,7 k car.
- **QR animé** (`frames.ts`) : le code est découpé en images `CMSQ:<lot>:<i>:<n>:<morceau>` (~700 car., QR peu dense) affichées en boucle à 4 images/s ; `FrameAssembler` les réassemble dans n'importe quel ordre (lot = empreinte FNV pour ne pas mélanger deux partages). 1000 cartes ≈ 9 images (~2 s), 5000 ≈ 36 (~9 s). Un code complet scanné directement est accepté aussi.
- **Transports** : face à face → QR animé ; à distance → « Copier le code » envoyé par messagerie et collé côté récepteur (`#share-import-input`). Pas de relais en ligne, pas de Wi-Fi local, pas de Bluetooth (écartés : hébergement refusé / réseau commun rarement dispo / plugin natif intestable).
- **Scanner** (`QrScanner.vue`, Android seulement — détecté par l'user agent) : `getUserMedia` caméra arrière dans la WebView, `BarcodeDetector` si dispo sinon `jsQR`, ~10 décodages/s. La permission passe par le plugin officiel **barcode-scanner** (dépendance Rust mobile-only + capability `capabilities/mobile.json`) : il déclare `CAMERA` dans le manifeste et sert à `requestPermissions()` ; `wry` accorde ensuite `VIDEO_CAPTURE` à la WebView. Sa fonction `scan()` n'est **pas** utilisée (s'arrête au premier QR, inadapté au QR animé). **Non testable ici** : à valider sur téléphone.
- **Service** (`share/index.ts`) : `buildMyShare` / `shareCode` (option « à l'échange uniquement », nom mémorisé dans le setting `share_owner_name`), `resolveShare` (noms, artworks regroupés, croisement par carte logique), `saveShare` (remplace pour le même joueur), `listSavedShares` / `loadSavedShare` / `deleteSavedShare`.
- **Versions plugin** : le CLI Tauri refuse un écart majeur/mineur entre crate et paquet npm d'un même plugin → `tauri-plugin-barcode-scanner = "~2.4"` (Cargo) et `@tauri-apps/plugin-barcode-scanner ~2.4.6` (npm), à monter ensemble.

## Scan de cartes (OCR, Android)

- **Chaîne** : caméra arrière dans la WebView (`useRearCamera`, même permission que le scan QR) → image JPEG base64 toutes les ~250 ms → `invoke('plugin:card-scanner|recognize', { image })` → lignes de texte + positions (ML Kit) → `identifyCard(game, lignes)` → `ScanStabilizer` (2 images identiques de suite) → `addCard` avec les défauts du jeu → liste de session avec annulation (`removeCard`).
- **Plugin local** `src-tauri/plugins/card-scanner` : crate Rust minimale (enregistre `app.cardmanager.cardscanner.CardScannerPlugin`), Kotlin avec **ML Kit text-recognition 16.0.1 embarqué** (hors ligne, ~11 Mo de modèle dans l'APK). Dépendance de l'app **Android seulement** (`[target.'cfg(target_os = "android")'.dependencies]`, `#[cfg(target_os = "android")]` dans `lib.rs`), capability `capabilities/android.json`. Les commandes non définies en Rust sont routées vers le Kotlin par Tauri. Le build Android local a vérifié que le Kotlin compile et que la classe + le modèle sont dans l'APK ; **comportement réel à valider sur téléphone**.
- **1re édition** : `detectFirstEdition` (« 1st Edition », « 1re Édition », « 1. Auflage », « 1a Edizione », « 1ª Edición », « 1ª Edição », confusions OCR l/I/1) → `Identified.firstEdition`. La mention est petite : une carte vue avec elle sur une des 4 dernières images la garde. Modifiable d'un geste dans la liste de session.
- **Rareté** : à l'ajout, `printingRarities(printingId)` ; une seule → enregistrée ; plusieurs → choix dans la liste de session (`USelect` « Rareté ? »). Le choix et la 1re édition passent par `updateCard`. Ligne de session = `components/ScanSessionItem.vue` (`[data-scan-rarity]`, `[data-scan-first-edition]`, `[data-scan-rarity-select]`, `[data-scan-first-edition-toggle]`).
- **Recadrage** : l'OCR ne reçoit que la zone du cadre de visée + 15 % de marge (`frameCrop()` refait le calcul inverse d'`object-cover`), en 1600 px : texte plus grand, image plus légère.
- **Relecture de près** (nov. 2026, retour de Félix : la ligne « SFD • 227/221 » n'était jamais lue, image de 719 px) : caméra demandée en 4K (`useRearCamera`, `width 3840 / height 2160` idéals) ; et quand la carte entière ne donne pas l'impression, la **zone du jeu** où est imprimé le numéro (`GameModule.scanZones`, fractions de la carte : Riftbound et Magic bas gauche, YGO sous l'illustration à droite) est recadrée (`frameCrop(zone)`, marge 6 %), **agrandie** jusqu'à 1600 px (`grab(…, upscale)`), passée en gris + contraste étiré (`utils/imageEnhance.ts`, `enhanceForOcr`, testé), relue par ML Kit, puis ses lignes sont ajoutées sous celles de la carte (`withZoneLines` : jamais prises pour le nom). Une zone par image (alternance s'il y en a plusieurs). Diagnostic : « zoom <taille> » + lignes lues. Hook de test : `window.__scanFeed(lignes, lignesDeZone?)` (E2E `scan`, dernier cas).
- **Stabilisation** : une carte n'est ajoutée qu'après 2 images identiques, et ne l'est à nouveau qu'après avoir quitté l'image 3 images (pour scanner plusieurs exemplaires à la suite). Mode manuel : `#scan-auto-add` désactivé → bouton `#scan-add-btn`.
- **Diagnostic** (bouton insecte en haut de l'écran de scan) : `#scan-debug` affiche caméra active, nombre d'images analysées, durée OCR, taille d'image, texte lu et résultat — pour comprendre un échec sur téléphone.
- **OCR multi-écritures** : le plugin `card-scanner` embarque les modèles ML Kit **latin, japonais, coréen, chinois** (`com.google.mlkit:text-recognition-{japanese,korean,chinese}:16.0.1`, ~4 Mo chacun ; les trois derniers lisent aussi le latin). `recognize(image, script)`. Le front (`services/scan/scripts.ts`) : écritures d'un jeu = latin + celles de ses langues (`scriptsFor`), `ScriptRotation` (même écriture tant qu'elle reconnaît, à tour de rôle après 2 images ratées) ; zones agrandies toujours en latin. ML Kit ne lit **ni le thaï ni le cyrillique** : ces cartes ne sont reconnues que par ce qu'elles impriment en latin.
- **Noms dans toutes les écritures** (`normalizeName` : NFKD, accents latins retirés, NFC, `\p{L}\p{N}` ; `nameCandidates` : lignes CJK dès 2 caractères) ; les moteurs aux noms anglais seulement (YGO, Magic, Lorcana, Riftbound) utilisent `latinNameCandidates` (un nom japonais ne passe jamais pour un nom anglais mal lu).
- **Langue** : `guessLanguage` (kana → ja, hangul → ko, idéogrammes → `chineseVariant` zh / zh-tw d'après les caractères qui diffèrent (对/對, 伤/傷…), indonésien par mots courants). YGO : régions SC → zh, TC → zh-tw, langues zh / zh-tw ajoutées ; Pokémon : zh-tw ajouté. **Langue modifiable dans la liste du scan** (`ScanSessionItem`, `[data-scan-language-select]`) ; la langue enregistrée est celle lue, sinon la langue par défaut du jeu.
- **Zones agrandies** plus larges et hautes (la carte n'occupe pas toujours tout le cadre : capture de Félix) ; Pokémon bas gauche + bas droite (anciennes cartes) ; YGO : + passcode (bas gauche).
- **Par jeu** : YGO (code d'impression JP / KR / SC / TC / AE + passcode, identiques en OCG), Magic (« BLB • JA », KO, RU, CS, CT…), Lorcana (« 205/204•JA•1 », « JA-1 », ZH), Riftbound (même ligne en chinois, langue d'après l'écriture) : la ligne du bas, en latin, suffit. Pokémon : cf. ci-dessous. **Limite connue** : Magic d'avant 2014 sans ligne « BLB • FR » en langue étrangère → nom anglais seulement (les noms traduits = MTGJSON, 52 Mo : écarté pour l'instant).
- **Accès** : bouton central de la barre d'onglets (`[data-tab=scan]`, Android seulement) ou `#scan-open-btn` dans `/collection` (bureau), route `/scan`.
- Identification propre à chaque jeu : voir sa fiche dans [games/](games/). Hook de test : [testing.md](testing.md).

## Synchro entre appareils (PC ↔ téléphone)

- **Modèle repris de kechimochi** (github.com/Morgawr/kechimochi, `src-tauri/src/sync_*.rs`) : un état publié unique dans le dossier caché Drive (`appDataFolder`, scope `drive.appdata`), écriture conditionnelle (ETag), fusion à trois avec une base locale, sauvegarde avant fusion. Chez eux, un client OAuth « bureau » (loopback 127.0.0.1 + PKCE) et un client « Android » (Identity `AuthorizationClient`, paquet + SHA-1 de la clé de signature) du même projet Google Cloud voient le même `appDataFolder`.
- **`services/userSync/`** :
  - `tables.ts` : `SYNC_TABLES` (ordre parents → enfants, clé, colonne d'horodatage, filtre, `replaceOnUpdate` pour les unicités secondaires, clés étrangères). Réglages synchronisés : nom de partage, jeu favori, défauts d'ajout par jeu ; pas la limite du cache. **`USER_SCHEMA_VERSION` = nombre de migrations user/** (un test le vérifie : à incrémenter avec chaque migration).
  - `merge.ts` (pur) : `mergeTables(base|null, local, remote)` ligne puis colonne ; changé d'un seul côté → repris ; absent d'un côté et présent dans la base → supprimé ; vrai conflit → horodatage le plus récent, sinon le distant ; modification > suppression ; sans base (1re synchro) → union. `repairTables` rétablit les règles : clés étrangères, rangements d'une carte retirée, une carte par case de classeur (la publiée gagne), une collection reçue par joueur, copies rangées ≤ quantité, `trade_qty` ≤ quantité.
  - `snapshot.ts` : `takeSnapshot` / `applySnapshot` (une transaction ; colonnes inconnues localement ignorées ; colonnes absentes d'un instantané plus ancien = inchangées).
  - `index.ts` : `syncNow(transport)` : instantané + base + état publié → fusion → sauvegarde → application → publication conditionnelle (refusée = on refusionne, 4 essais) → nouvelle base. `SyncTransport { pull, push(snapshot, expectedVersion) }` ; `MemoryTransport` pour les tests. État publié d'une appli plus récente → `SyncError('REMOTE_NEWER')`.
- **Pas de tombstones** : la base de la fusion à trois suffit à détecter les suppressions (les tables principales ont déjà `deleted_at`, les liaisons sont supprimées en dur).
- **Compte Google** (`google.ts`) :
  - **PC** : flux « appli installée » : `oauth_loopback_start` (port libre sur 127.0.0.1) → navigateur (`plugin-opener`) sur accounts.google.com avec PKCE S256 + `state` → `oauth_loopback_wait` lit `?code` → échange contre jetons (`oauth2.googleapis.com/token`, client_id + client_secret du client « bureau »). Jeton de renouvellement dans `sync_state.google_account` ; renouvelé automatiquement ; `invalid_grant` → compte oublié (NOT_CONNECTED).
  - **Android** : plugin local `google-auth` (Play Services `AuthorizationClient`, scopes `drive.appdata` + `userinfo.email`) ; reconnu par paquet `com.card_manager.app` + SHA-1 de la clé de release ; jeton redemandé sans écran (`allowInteraction:false`).
  - Toutes les requêtes passent par la commande Rust `google_request` (pas de CORS ; refuse tout ce qui n'est pas `https://oauth2.googleapis.com/` ou `https://www.googleapis.com/`). Un **client HTTP partagé** (`src-tauri/src/http.rs`, aussi pour les images) garde les connexions ouvertes : un client par requête refaisait DNS + TLS à chaque fois (6 requêtes : 1,0 s → 0,3 s mesuré depuis un serveur, bien plus sur téléphone). Erreur réseau : `google_request` renvoie toute la chaîne des causes ; `syncErrorMessage` affiche l'erreur brute quand ce n'est pas une erreur prévue.
- **Transport Drive** (`drive.ts`) : un fichier `card-manager-sync.json` dans `appDataFolder`. Lecture : ETag via **API v2** (`/drive/v2/files/{id}?fields=etag`, v3 n'a plus d'ETag) avant/après téléchargement. Écriture : `PUT /upload/drive/v2/files/{id}` + `If-Match` → **412** si un autre appareil a écrit → refusion. Création : si deux appareils créent en même temps, le plus récent supprime le sien. Version = `fileId|etag`.
- **Synchro sans changement** : `SyncTransport.version()` (facultatif) ; si la version publiée = `sync_state.base_version` et que rien n'a changé localement depuis la base → arrêt immédiat (pas de téléchargement, pas de réécriture de la base). `push` renvoie `{ ok, version }` : sur Drive, la version vient de la réponse du `PUT …?fields=etag` (celle réellement écrite, jamais celle d'une écriture concurrente) ; après une création, version inconnue (`null`) → lue à la synchro suivante. La base n'est réécrite que si elle a changé.
- **`cloud.ts`** : `syncWithGoogle()` + `lastSync()` (`sync_state.last_sync`). **`useDeviceSync`** : `run(silent)` (au lancement dans `app.vue`, hors mode test) ; `epoch` incrémenté si la base locale a changé → `NuxtPage :page-key` remonte la page.
- **Écran** : Réglages → « Synchronisation » (1re section) : `#gsync-connect`, `#gsync-now`, `#gsync-disconnect`, `[data-gsync-email]`, `[data-gsync-last]`. Déconnexion = oubli du compte **et** de la base (une reconnexion repart d'une union : rien n'est supprimé).
- **Build** : le PC a besoin de `VITE_GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_SECRET` (client « bureau », secrets GitHub `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`) au `nuxt generate`. `release.yml` les passe (décision de Félix, 9 nov. 2026) : le secret est donc lisible dans l'AppImage publique, ce que Google admet pour une appli installée (il ne donne accès à aucune donnée sans la connexion de l'utilisateur). En cas d'abus : régénérer le secret dans Google Cloud puis mettre à jour le secret GitHub. Sans eux (dev local, E2E) : « Non disponible dans cette version » sur PC ; Android fonctionne quand même (pas d'identifiant nécessaire). Le secret `GOOGLE_ANDROID_CLIENT_ID` n'est pas utilisé (Android identifie l'appli par paquet + SHA-1). Projet Google Cloud `card-manager-513909`, écran de consentement en mode test (utilisateurs test).
- **Tests** : `drive.test.ts` (faux Google : liste appDataFolder, ETag v2, If-Match/412, création multipart et création simultanée, 401, deux appareils via Drive, PKCE RFC 7636, renouvellement / `invalid_grant` / déconnexion) ; `oauth_loopback.rs` (4 tests rustc).

## Sauvegarde (fichier, indépendante de Google)

- **`services/backup.ts`** : `exportBackup()` = instantané de la synchro (mêmes tables, sans `sync_state`) + `kind: 'card-manager-backup'` ; `importBackup(text)` **remplace** les données locales (après `repairTables`) et garde l'état d'avant dans `sync_state.backup` ; `restoreLastBackup()` revient à cet état en gardant l'actuel (on peut refaire) — même point de restauration que celui pris avant chaque fusion de synchro ; `exportCollectionCsv()` : une ligne par exemplaire (nom lu dans la base de cartes du jeu), `csvCell` échappe `" , ; \n`. Fichier plus récent que l'appli → `BackupError('NEWER')`.
- **Fichiers** : plugins officiels `dialog` (~2.6) + `fs` (~2.5) — versions choisies pour **rester sur Tauri 2.11** (dialog 2.7+ / fs 2.6+ imposent Tauri 2.12, et le CLI exige crate et npm alignés). Capabilities `dialog:allow-save/open`, `fs:allow-write/read-text-file` (le chemin choisi dans la boîte de dialogue est autorisé automatiquement). Sur Android, la boîte de dialogue renvoie une URI `content://` : **à valider sur téléphone**.
- **Écran** : Réglages → Backup : `#backup-export`, `#backup-import` (+ `#backup-import-confirm`), `#backup-csv`, `#backup-restore` (`[data-restore-point]`).
- **Synchro au premier plan** : `useDeviceSync().watchForeground()` (enregistré dans `app.vue`) relance une synchro discrète au retour sur l'appli (`visibilitychange`), au plus toutes les 2 min ; `dataChanged()` remonte la page après un import / une restauration.
- **Tests** : `backup.test.ts` (aller-retour entre deux appareils, annulation dans les deux sens, rien à restaurer, fichier invalide / plus récent, `sync_state` exclu, CSV et échappement, noms de fichiers).

## Interface mobile

Maquettes : https://claude.ai/artifact/B4fH5zWqaexGgwwz4XYwNr

- **Principe** : desktop inchangé ; tout ce qui est mobile passe par `useResponsive().isMobile` (`v-if` exclusifs → jamais deux fois le même `id`). L'E2E tourne en 1000×700 → il ne voit que le desktop.
- **Coque** (`layouts/default.vue`) : pas d'en-tête global ; `MobileTabBar.vue` en bas (Collection · Recherche · **Scan** au centre, Android seulement · Decks · Partage ; `[data-tab]`). Réglages = icône `#mobile-settings-btn` en haut de Collection. `definePageMeta({ fullscreen: true })` (scan) masque onglets et marge du haut.
- **Marges système** : `viewport-fit=cover` (`nuxt.config`) + variables `--safe-top/bottom/left/right` (`main.css`, `env()` par défaut). Sur Android (bord à bord, SDK 35+), le plugin `safe-area` pousse les vraies valeurs ; `plugins/safe-area.client.ts` les redemande au démarrage.
- **`AppPage`** : props `title`/`subtitle` (grand titre mobile), slots `#leading`/`#actions` ; la sidebar devient un `UDrawer` (panneau du bas) ouvert par un bouton du titre ; `:mobile-sidebar="false"` = la page affiche elle-même ce contenu ; `:sidebar-button="false"` + `v-model:sidebar-open` = la page ouvre le panneau (deck : « Ajouter des cartes »).
- **Pages** : Collection = bascule Cartes / Rangements (`[data-mobile-segment]`, `ContainerTree` a une variante mobile en grandes lignes + bouton « Nouveau » flottant) + filtres en puces ; fiche carte = `UDrawer` ; deck = onglets Main/Extra/Side (`[data-mobile-board]`) ; partage = bascule Montrer / Recevoir (`[data-mobile-share-section]`) avec les collections reçues sous « Recevoir » ; réglages = toutes les sections empilées en cartes ; notifications en haut (`UApp :toaster`).
- **Captures** : `cd e2e && SCREENS_DIR=/tmp/out SCREEN_DARK=1 xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./screens/mobile.spec.ts` (390×844, pas un test).
- **Panneaux du bas** (`UDrawer` de la fiche carte et de la sidebar d'`AppPage`) : `handle-only` (on ne fait glisser que la poignée : le contenu défile sans fermer le panneau), bouton ✕ dans l'en-tête (`#card-detail-close`, `[data-drawer-close]`), hauteur max sous la caméra (`100dvh - --safe-top`), marges latérales `--safe-left/right`, image de la fiche à taille fixe (`aspect-[0.686]`, pas de saut au chargement).
- **Bouclier anti clic fantôme** (`composables/useClickShield.ts` + `plugins/click-shield.client.ts`) : un toucher sur le fond grisé ferme le panneau au `pointerdown`, et le `click` du relâchement tombait sur la carte dessous (le panneau se rouvrait : le « glitch » de fermeture). Le clic suivant est avalé **seulement** si un panneau était affiché (`[data-vaul-drawer][data-state=open]`) quand le doigt s'est posé et que le doigt est encore posé à la fermeture ; ✕ / Retour ne bloquent rien. Piège : la librairie signale encore des « touchers extérieurs » juste après une fermeture → sans le test « panneau affiché », le toucher suivant était avalé.
- Deck mobile : ajouter une carte depuis le panneau de recherche n'ouvre plus la fiche par-dessus (l'aperçu ne sert qu'au PC) ; onglets de zone `[data-mobile-board][data-board-count]`.
- **Tous appareils** :
  - `useResponsive().isMobile` = largeur < 768 px **ou** téléphone en paysage (hauteur < 520 px et pointeur grossier). Variantes Tailwind (`main.css`) : `touch:` (`hover: none`, les boutons `opacity-0 group-hover:` sont visibles au doigt) et `short:` (hauteur < 520 px : barre d'onglets réduite, sans libellés).
  - Barre d'onglets : `composables/useMobileTabs.ts` (onglets + bouton Scan surélevé) ; `RAISED_TAB_OVERLAP` = marge du bas de la page quand le bouton Scan dépasse (la pagination de la recherche, centrée sur mobile, n'est plus dessous).
  - Caméra incrustée / encoches : la coque bureau applique aussi les quatre `--safe-*` (tablette, paysage).
  - Pliables / doubles écrans : `composables/useViewportSegments.ts` (+ `utils/segments.ts` pur, testé) lit `window.viewport.segments` (ou `getWindowSegments`) ; deux colonnes → la sidebar d'`AppPage` occupe l'écran de gauche et le contenu commence après la charnière (`[data-dual-screen]`), l'en-tête se cale de même (`GamePicker compact` : `GameDefinition.shortLabel`, ex. « MTG »). Écrans pliés étroits (280 px) : titres réduits.
  - Indicateurs de test (mode test seulement, `utils/platform.ts` `testFlag`) : `localStorage.__forceAndroid` / `__forceTouch` = `'1'`, `window.__testSegments` = faux segments.
  - **Captures multi-appareils** : `cd e2e && SCREENS_DIR=/tmp/out xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./screens/devices.spec.ts` (Galaxy A52s portrait/paysage avec fausse caméra incrustée, Galaxy Fold plié / déplié, Surface Duo étalé avec charnière, tablette).

## Performances

- **Mesure** : `cd e2e && xvfb-run -a npx wdio run ./wdio.conf.ts --spec ./perf/perf.spec.ts` → tableau (durée jusqu'à l'affichage, pire image, appels JS → Rust). 2000 cartes synthétiques, vignettes en cache (liens durs). Sous xvfb, rendu logiciel : durées pessimistes, comparer avant / après sur la même machine.
- **Images** : protocole Rust `cardimg` (`image_cache::serve`, `register_asynchronous_uri_scheme_protocol`) : `<img src="cardimg://localhost/ygo%2Fsmall%2F<id>">` (`http://cardimg.localhost/…` sur Android / Windows, `convertFileSrc(…, 'cardimg')`). Lu dans le cache ou téléchargé (6 en parallèle au plus, sémaphore tokio ; `cache_store::write_atomic` = fichier temporaire + renommage). Plus d'appel JS → Rust par vignette (avant : 1958 appels pour ouvrir 2000 cartes), le navigateur ne charge que les images visibles. `cache_card_image` et le protocole `asset` ont été retirés.
- **Grilles** : `VirtualGrid` (collection grille + liste, collection reçue du Partage, choix d'une carte non rangée) ne dessine que les lignes visibles (+3) ; colonnes par largeur de fenêtre (`columns: { base: 3, sm: 4, md: 5, lg: 6, xl: 8 }`), hauteur des lignes mesurée. Sa `:key` = ce qui est affiché (rangement + filtres) : changer de vue repart du haut, un rechargement garde la position.
- **Re-rendus** : dans une grande liste, un composant par carte avec des **props simples** (`collectionCard.vue`), jamais un objet construit dans le template (`:card="{…}"` = objet neuf à chaque rendu = toutes les vignettes redessinées) ; objets construits une fois (`thumbCards` dans `share.vue`). Listes en `shallowRef`. Pas de `v-memo` dans un slot appelé par élément (cache partagé).
- **Fiche carte** : exemplaires lus une fois (le watcher d'`activeArtId` les relisait en double), quantité = somme des exemplaires, rangements lus à l'ouverture du choix de rangement seulement ; vignette affichée tout de suite, grande image par-dessus une fois chargée (`bigLoaded`).
- **Icônes** : Lucide embarquées (`@iconify-json/lucide`, `icon.clientBundle` dans `nuxt.config.ts` : scan des `.vue` **et** `.ts` + icônes propres à Nuxt UI, liste `NUXT_UI_ICONS`) ; avant, chaque icône venait d'`api.iconify.design` à sa 1re apparition. Nouvelle icône Nuxt UI hors liste → elle repasserait par le réseau (l'outil de mesure compte `NET iconify`).
- **Decks** : `getDeckState` (contenu + limites par carte logique + validation, une lecture) ; la page applique chaque action à l'écran d'abord (`bump`, validation par `validateContents`), écrit ensuite dans l'ordre des clics (`persist`), relit quand plus rien n'est en cours ; copie de trop refusée sur place (`limitCheck` partagé avec `addCardToDeck`, `deckSearchMeta` pour les résultats). `DeckCard.root` = carte logique.
- **Synchro au retour dans l'appli** : `useDatabase` compte les `execute` sur user.db (`utils/userWrites`) ; la synchro écrit via `uncounted(db)`. Rien écrit depuis la dernière synchro réussie de la session + version publiée inchangée → une vérification de version, aucune relecture (avant : 17 requêtes). Synchro et élagage du cache démarrent 1,5 s après l'ouverture / le retour (`FOREGROUND_DELAY_MS`).
- **Mobile** : barre d'onglets sans `backdrop-blur` ; scan : JPEG encodé par `toBlob` (hors du fil principal) au lieu de `toDataURL`, même image.
- **Linux / DMABUF** : `WEBKIT_DISABLE_DMABUF_RENDERER=1` n'est plus posé que dans l'AppImage (`APPIMAGE` défini) : Félix constate nettement plus de fluidité avec DMABUF sur CachyOS (vrai GPU). Sans GPU (xvfb) c'est l'inverse (2,5× plus lent) : `wdio.conf.ts` le désactive pour l'E2E. Fenêtre vide : `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- **Chiffres** (2000 cartes, xvfb, avant → après) : collection affichée avec ses images ~4 s → 0,2 s ; défilement moy. 50 ms/image (35-50 % > 50 ms) → 28 ms (1/120) ; fiche 1,2-1,6 s → 0,19 s ; entrer en sélection 0,45-0,6 s → 0,04 s ; cocher 0,1-0,5 s → 0,02 s ; ajout au deck 0,08-0,18 s (18-20 requêtes avant affichage) → 0,02-0,05 s (affiché avant écriture).

## Icône et README

- **Icône** : celle de Card Studio à peine modifiée et passée en violet (même direction artistique, choix de Félix, 30 nov. 2026) : tuile `#2a1a5c`, disque `#9a78f0`, carte blanche inclinée (fenêtre d'illustration couleur du disque, deux lignes `#d4c5f9`), plus deux cartes claires `#e6defb` en éventail derrière (= collection). Teintes claires = disque mêlé de blanc (57 % pour les lignes, 75,5 % pour les cartes de derrière), comme chez Card Studio. Sources dans `src-tauri/icons/source/` : `icon.svg` (bureau : tuile pleine aux coins arrondis, comme Card Studio), `android-fg.svg` / `android-bg.svg` (icône adaptative : la toile fait 108 dp dont 72 visibles ; dessin à l'échelle 0,7833 = 2/3 × 1,175, le zoom avec lequel Card Studio s'affiche sur le téléphone de Félix), `android-mono.svg` (icônes à thème, Android 13+), manifeste `icon.json`. Régénérer : `pnpm tauri icon src-tauri/icons/source/icon.json -o /tmp/icons` puis copier les icônes bureau dans `src-tauri/icons/` (pas les dossiers `android/` ni `ios/`) ; la CI Android relance la commande après `tauri android init`.
- **README** : **en anglais**, « Pokemon » écrit sans accent (demande de Félix), même présentation que ceux de CardStudio et de Mango (demande de Félix, 30 nov. 2026) : logo centré, accroche, badges, liens, captures, « Install in 30 seconds », « Features », « First steps », FAQ en `<details>`, bug, « Built with AI » (**sans nom de modèle**), crédits, mention légale. Doc développeur : `docs/development.md` (anglais). Captures `docs/assets/*.jpg` : `e2e/screens/readme.spec.ts` (outil hors suite : vraie appli, vraies cartes de la fixture et des échantillons, thème sombre, `GDK_SCALE=2`) + `scripts/readme-prices.py` (vrais prix du jour, YGOPRODeck / Scryfall) ; commandes dans `docs/development.md`.

## Intégration continue

Push sur `dev` et chaque PR, `ubuntu-22.04`, Node 22 (`node:sqlite`), pnpm 9.

- **`checks.yml`, job `checks`** (~1 min) : `pnpm install --ignore-workspace --frozen-lockfile` dans `app/` → `typecheck` (vue-tsc, avec `noUnusedLocals` / `noUnusedParameters`) → `knip` (exports, fichiers et dépendances inutilisés, config `app/knip.jsonc`) → `test:unit` → `cargo fmt --check` (crate et plugins locaux).
- **`checks.yml`, job `rust`** : bibliothèques système de Tauri, `cargo clippy --all-targets --locked -- -D warnings` puis `cargo test --lib --locked` ; `app/.output/public` vide suffit à `generate_context!`.
- **`e2e.yml`** (~10 min, `timeout 30`, `concurrency` cancel-in-progress) : deps système (`libwebkit2gtk-4.1-dev`, gtk-3, ayatana-appindicator3, rsvg2, xdo, ssl, build-essential, **`webkit2gtk-driver`**, **`xvfb`**) → Rust + `Swatinem/rust-cache` → `cargo install tauri-driver --locked` → deps **racine** (CLI `tauri`), `app/`, `e2e/` (`npm ci`) → **`xvfb-run -a npm test`** → logs en artefact si échec. Le build n'est pas dupliqué : `onPrepare` de wdio fait `nuxt generate` + `tauri build --no-bundle`. Un apt lent peut faire tomber le job sur le délai de 30 min : relancer.
- **Dependabot** (`.github/dependabot.yml`) : chaque mois, mises à jour mineures groupées (actions, npm `app/` et `e2e/`, cargo). Tauri et ses plugins (`@tauri-apps/*`, `tauri*`) et `sqlx` sont exclus : ils se montent ensemble, à la main (cf. « Partage » : CLI qui refuse un écart entre crate et paquet npm ; dialog / fs gardés sur Tauri 2.11).
- **Modèle de PR** (`.github/PULL_REQUEST_TEMPLATE.md`) : problème et changement, bénéfice, portée et compromis, validation (cases cochées seulement pour ce qui a tourné).

## Versions publiées

- **Notes de version** (`.github/release-notes.md`) : **en anglais**, au format des changelogs (demande de Félix, modèle : release v2.5.5 de Chimahon) : sections `### Added`, `### Changed`, `### Fixed` (seulement celles qui s'appliquent, dans cet ordre), une ligne par changement, sans point final, formulations courtes du point de vue de l'utilisateur (Added : « Discord Rich Presence for novels » ; Changed : « X now does Y » ; Fixed : le défaut, « OPDS catalog search failing on Android »), pas de détail technique, **pas de titre** (le nom de la release le donne). Le même texte sert à la release GitHub **et** à l'appli (fenêtre « What's new », Réglages → About) ; `release-install.md` (installation, en anglais aussi) n'est ajouté que sur GitHub, après « --- ».
- **Quand** : push sur `dev` qui modifie `.github/release-notes.md` (version = `src-tauri/tauri.conf.json`, rien si le tag existe déjà → **monter la version avec les notes**) ; push d'un tag `vX.Y.Z` ; ou onglet Actions → « Run workflow » (cases Linux / Windows / macOS / Android + tag ; `-beta.N` = pré-release ; sans tag = construction seule, fichiers en artefacts). PR qui touche le workflow : tout est construit, rien publié.
- **Fichiers** : `Card-Manager-vX.Y.Z-linux-x86_64` (exécutable seul, Félix l'utilise), `-linux-amd64.deb`, `-linux-x86_64.rpm`, `-linux-x86_64.AppImage`, `-windows-x64-setup.exe` (+ `.msi` hors pré-release : WiX refuse « -beta »), `-macos-arm64.dmg` (non signée), `-android-arm64.apk`. Notes = `.github/release-notes.md` + `.github/release-install.md` (installation par système).
- **Version** : `tauri.conf.json` (0.2.0 = première version numérotée ; les anciens builds `dev-latest` étaient 0.1.N, l'APK 0.2.0 se met à jour par-dessus). versionCode Android dérivé de la version.
- Windows et macOS : construits par la CI, **jamais testés sur appareil**.
- **AppImage cassée sur CachyOS** (nov. 2026) : « Could not create default EGL display: EGL_BAD_PARAMETER », même avec `GDK_BACKEND=x11` et `WEBKIT_DISABLE_*` : les bibliothèques graphiques embarquées (Ubuntu 22.04) ne s'entendent pas avec celles du système. D'où l'exécutable seul / .deb / .rpm, qui utilisent les bibliothèques du système. Félix utilise l'exécutable seul.
- Android : `src-tauri/gen/` n'est pas versionné → `tauri android init --ci` + `tauri icon` en CI, build `--target aarch64`, puis `zipalign` + `apksigner`.
- **Signature (dépôt public)** : la clé n'est **jamais** dans git (`*.keystore`/`*.jks` ignorés). Elle vit dans les secrets du dépôt `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, **configurés** (6 nov. 2026 : clé générée en session cloud et remise à Félix, qui la conserve ; `scripts/android-keystore.sh` reste l'outil pour en refaire une). La perdre = plus de mise à jour des APK installés. Empreinte SHA-1 du certificat (client OAuth Android de la synchro) : `41:26:48:4D:D2:52:D7:C7:45:74:9D:35:81:98:51:3C:7B:B1:D6:DA`. Paquet Android : `com.card_manager.app`. Sans secret : une **publication échoue** (comme Mango : jamais d'APK qui ne pourrait pas mettre à jour l'appli installée) ; une construction seule signe avec une **clé jetable** + warning. L'ancienne clé de test (`.github/release/android-test.keystore`, publique via l'historique) est **abandonnée** : un APK signé avec doit être désinstallé avant d'installer un APK signé avec la nouvelle clé.
- **Incident GitHub Actions** (6 nov. 2026) : jobs refusés sans runner (« account locked due to billing issue ») à cause d'un budget Actions à 0 $ « Usage blocked ». Résolu (dépôt passé public + déblocage côté compte). Si ça revient : Settings → Billing → Budgets.
- **Build APK local (session cloud)** : SDK Android dans `/opt/android-sdk` (cmdline-tools → `platforms;android-34`, `build-tools;34.0.0`, `ndk;27.2.12479018`, `rustup target add aarch64-linux-android`), `ANDROID_HOME` + `NDK_HOME`, puis les mêmes commandes que le job `android`. Maven Central peut répondre **429** depuis l'IP partagée du conteneur → script d'init Gradle `~/.gradle/init.d/maven-central-mirror.gradle` qui interroge d'abord le miroir `https://maven-central.storage-download.googleapis.com/maven2/`. AppImage local : il faut `xdg-utils` (`xdg-open`).
- Builds release = bases `.db` (pas `.dev.db`) → n'interfèrent pas avec les données de dev.

## Sessions Claude Code cloud

- `.claude/hooks/session-start.sh` (uniquement si `CLAUDE_CODE_REMOTE=true`) installe les deps de `app/` ; ne réinstalle que si `package.json`/`pnpm-lock.yaml`/le script changent.
- **Environnement cloud `CardManager`** (personnel, créé nov. 2026 sous le nom `card-manager`, renommé avec le dépôt le 3 déc. 2026 ; dépôt `Vagharlix/CardManager`) : son script d'installation ajoute WebKitGTK, `webkit2gtk-driver`, `xvfb`, `tauri-driver` et les deps des trois `package.json`. Une session sur cet environnement peut lancer **tout** : `cargo check`, typecheck, Vitest, et l'E2E complet (`cd e2e && xvfb-run -a npm test`, ~5 min avec build). Sur l'environnement Default, l'E2E n'est pas disponible → s'appuyer sur la CI de la PR.
