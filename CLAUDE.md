# CLAUDE.md — CardManager

Règles de travail, lues à chaque session. Elles s'appliquent à tout le dépôt. La référence technique est dans `docs/` :

- [docs/architecture.md](docs/architecture.md) : carte du dépôt, bases de données, modules de jeu, fonctions communes, scan, synchro, mobile, performances, CI, versions ;
- [docs/games/](docs/games/) : une fiche par jeu (source des données, base, import, recherche, deck, scan) ;
- [docs/testing.md](docs/testing.md) : ce que prouve chaque suite, hooks de test, conventions E2E ;
- [docs/decisions.md](docs/decisions.md) : décisions datées et ce qui a été écarté ;
- [docs/roadmap.md](docs/roadmap.md) : à valider sur appareil, décisions en attente, pistes ;
- [docs/history/](docs/history/) : analyses d'incidents ;
- [docs/development.md](docs/development.md) : guide du développeur (anglais).

## 0. Le projet

- **CardManager** : gestionnaire de collection de cartes TCG multi-jeux (Yu-Gi-Oh!, Magic: The Gathering, Riftbound, Disney Lorcana, Pokémon TCG), même fonctionnement pour tous les jeux, règles propres à chacun. Bureau (Linux, Windows, macOS) et Android.
- **Pile** : Tauri v2 (Rust) + Nuxt 4 SPA (`app/`) + Nuxt UI v4 + Tailwind v4 + SQLite (`tauri-plugin-sql`) + VueUse. Version : `src-tauri/tauri.conf.json`.
- **Dépôt** : `Vagharlix/CardManager`, branche d'intégration `dev` (branche par défaut). Identifiants inchangés depuis le renommage : `com.card-manager.app`, paquet Android `com.card_manager.app`, exécutable `card-manager`.
- **Félix** est le propriétaire : il décide, relit et fusionne.
- **Langues** :
  - répondre à Félix **en français** ;
  - **interface de l'appli en anglais** : tout texte visible (libellés, notifications, erreurs montrées) ; vocabulaire : rangement = *storage*, non rangées = *unsorted*, ranger = *store*, à l'échange = *for trade*, exemplaire = *copy*, classeur = *binder*, boîte = *bulk box*, 1re édition = *1st edition* ;
  - commentaires de code et doc en français ; README, `docs/development.md`, notes de version, modèles d'issue et de PR en anglais.

## 1. Accord de travail

- Tout changement du dépôt passe par une **PR** depuis une branche `claude/*` vers `dev`. Jamais de push direct sur `dev`. Ne pas s'arrêter à un commit local : pousser et ouvrir la PR (en brouillon).
- **Félix fusionne.** Claude ne fusionne que sur un « fusionne » explicite de Félix, et seulement quand la porte de fusion (§10) est franchie.
- **Une PR = un résultat cohérent**, compréhensible, testable et relisible seul. Un travail en plusieurs étapes = plusieurs PR, chacune dit dans quel ordre fusionner.
- **Commits petits et fréquents**, au format conventionnel (`feat`, `fix`, `chore`, `docs`, `ci`, `style`, `refactor`, `test`, `perf`). Quand c'est praticable : d'abord le test ciblé qui échoue, puis le commit qui l'implémente.
- **Le plus petit changement simple** qui répond à la demande et entre dans l'architecture existante.
- **Bibliothèque établie plutôt que code maison** pour une fonction standard : regarder d'abord les dépendances existantes ; le code maison se limite à l'intégration propre à l'appli.
- **Rien hors sujet** dans une PR : pas de refactorisation, de renommage, de reformatage, de mise à jour de dépendance ni de nettoyage qui ne sert pas la demande.
- **Factoriser seulement ce qui est vraiment partagé** : un invariant ou un algorithme dont deux endroits ont réellement besoin. Pas de framework pour un cas unique.
- **Lire la doc avant une zone mal connue** : la section de `docs/architecture.md`, la fiche du jeu dans `docs/games/`, `docs/testing.md`.
- **Changement large** (comportement visible ou architecture) : le proposer à Félix (message ou issue) et attendre son accord avant de l'écrire.
- **Décisions** : une décision de Félix se note, datée, dans `docs/decisions.md`, avec ce qui a été écarté. Ne pas la rediscuter sans élément nouveau. Le périmètre d'une fonction validée est son contrat, décrit dans `docs/` ; l'étendre demande un nouvel accord.
- **README** : ne change que sur demande de Félix, jamais en passant dans une autre PR (release comprise). Les changements visibles vont dans `.github/release-notes.md` et la doc dans `docs/`.
- **Doc à jour dans la même PR** : un changement d'installation, de comportement ou d'architecture met à jour la doc concernée (`docs/architecture.md`, fiche du jeu, `docs/testing.md`, `docs/development.md`) et, s'il est visible, `.github/release-notes.md`.

## 2. Portée, tests et garde-fous

- Faire ce qui est demandé, pas des besoins voisins hypothétiques.
- **Avant de construire une fonction**, vérifier qu'une fonction existante ne répond pas déjà à la demande (réglage, filtre de recherche, tri, sélection multiple, export CSV, sauvegarde, partage). Si oui, l'expliquer à Félix au lieu de la construire.
- **Pas d'abstraction spéculative**, de repli, de couche de compatibilité, de validation, de limite ou de garde-fou « au cas où ». Un nouveau garde-fou répond à une exigence explicite, à un échec reproductible ou à un invariant documenté, et sa raison est écrite dans la PR.
- **Pas de limite inventée sur ce que l'utilisateur choisit** : taille d'un fichier de sauvegarde, nombre de cartes d'un code de partage ou d'un CSV, quantités. Les contrôles de format et de version existants restent (`BackupError('NEWER')`, `ShareCodeError`, `SyncError('REMOTE_NEWER')`).
- **Tests ciblés** : un test de régression quand un comportement change ou qu'un bug doit rester corrigé. Pas de couverture large par défaut, pas de doublon d'une suite qui couvre déjà le cas.
- Pas de dépendance réservée aux tests ni de fixture agrandie, sauf si le comportement testé l'exige vraiment.
- **E2E** : un parcours nouveau ou modifié s'écrit avant l'implémentation (il échoue d'abord), avec un nom fixe et les assertions prévues d'avance. Il cible des `id`, des `data-*` et des rôles ARIA, **jamais du texte d'interface**.
- **Jamais de test sauté, désactivé ou mis en quarantaine** pour obtenir du vert. Un délai trop court sur le runner s'allonge ; le code n'est pas « réparé » pour ça.

## 3. Règles impératives

1. **Multi-jeu** : rien de propre à YGO hors des fichiers YGO (garde de `multiGame.test.ts`, liste `YGO_FILES`). Le schéma porte `game` partout. Ce qui n'est pas une règle d'un jeu est commun à tous ; ce qui l'est passe par son module (`services/game/modules/`).
2. **Jamais de `PRAGMA journal_mode` ni `foreign_keys` dans une migration** : `tauri-plugin-sql` enveloppe chaque migration dans une transaction et SQLite refuse WAL dans une transaction → échec sur base vierge. Les PRAGMA vont dans `useDatabase.ts`, par connexion.
3. **Jamais modifier une migration déjà appliquée** (checksum vérifié : « migration was previously applied but has been modified ») : écrire une **nouvelle** migration, ou réinitialiser les bases de dev (cf. `docs/architecture.md` « Bases de données »).
4. **Installs** : pnpm toujours avec `--ignore-workspace` (racine et `app/`) ; `e2e/` = `npm ci`.
5. **Casing des fichiers** respecté au `git add` (composants conteneurs / cartes en camelCase, decks en PascalCase, cf. `docs/architecture.md`).
6. **Typecheck à 0 erreur**, variables et paramètres inutilisés compris (`noUnusedLocals`, `noUnusedParameters`). Nuxt 4 active `noUncheckedIndexedAccess` : `rows[0]` est `T | undefined`. Nuxt UI type `onClick` en `void | Promise<void>` : pas de handler inline qui renvoie une valeur (`@click="open = true"`) → fonction nommée, ou `close` du slot `#footer` d'`UModal`.
7. **Pas de code mort** : knip à 0 (exports, fichiers, dépendances) ; un symbole utilisé seulement dans son fichier n'est pas exporté.
8. **Rust** : `cargo fmt` appliqué, `cargo clippy --all-targets -- -D warnings` sans avertissement.
9. **Secrets** : jamais dans git (clé de signature Android, secrets Google) ; ils vivent dans les secrets du dépôt GitHub.

## 4. Invariants du produit

- **Ids de cartes stables** d'une mise à jour à l'autre : la collection, les decks, les rangements et les partages y font référence. Une source qui changerait ses ids demande une migration des références de `user.db`.
- **Une carte = une impression** (Magic, Riftbound, Lorcana, Pokémon) ; la carte logique (`card_meta.root`) porte les limites de deck, le regroupement en collection et le croisement des partages.
- **Mises à jour des bases de cartes** : en arrière-plan, même la 1re installation ; on n'écrit que ce qui a changé (empreintes) ; l'ancienne base reste lisible jusqu'au `COMMIT`.
- **Règles de confiance à un seul endroit**, côté Rust : URL autorisées et adresses d'images (`card_sources.rs`), noms de fichiers et chemins sûrs (`cache_store.rs` : `is_safe_name`, `parse_image_path`), hôtes Google (`google.rs`). Jamais d'URL complète venue des données dans `<img src>` ou une requête : un indice que Rust valide et complète.
- **Sources externes** : respecter leurs conditions (User-Agent du projet sans donnée personnelle, au plus un catalogue RiftHunt par jour, pause entre les pages, reprises sur 429 / 50x).
- **Prix** : devise choisie, jamais convertie.
- **Registres uniques** : jeux (`services/game/modules/index.ts`), éditions d'un jeu (`GameModule.cardData.editions`), réglages (`services/settings.ts` + graines de la migration `user/002`).
  - Une entrée et sa valeur par défaut s'ajoutent ensemble ; pas de clé parallèle ni de second chemin d'écriture (`useSettings`).
  - Dire pour chaque réglage s'il est synchronisé (`SYNC_TABLES`) et sauvegardé.
  - Masquer une fonction (jeu masqué, édition désactivée) garde ses données ; une valeur stockée invalide retombe sur le défaut sans erreur.
  - Retirer une option = retirer l'entrée, son défaut et sa condition ; pas de réglage mort.

## 5. Frontières de transaction

- **Toute requête SQLite passe par `useDatabase()`** : requêtes sérialisées par base et **une seule connexion** par base (`db_single_connection`, cf. [docs/history/2026-11-database-locked.md](docs/history/2026-11-database-locked.md)). Jamais de `Database.load` direct. Une écriture dans `user.db` hors `useDatabase()` échappe aussi au compteur d'écritures de la synchro.
- **Écritures lourdes dans une base de cartes** (mises à jour, prix complets) : par `cardDataQueue`, une à la fois, jamais pendant un import du même jeu. Les prix carte par carte restent hors de la file (écritures courtes).
- **Un import ou une mise à jour = une transaction** : données, cartes logiques, FTS et `sync_meta` (version, dates) dans la même transaction ; `ROLLBACK` sur erreur, l'ancienne base reste intacte. Le nettoyage qui suit (indices d'images envoyés à Rust, notification) vient après le `COMMIT`.
- **user.db** : la fusion de synchro et l'import de sauvegarde passent par `repairTables`, prennent un point de restauration (`sync_state.backup`) puis s'appliquent en une transaction. La publication est conditionnelle (ETag / `If-Match`) : refusée = refusionner, jamais écraser.
- **Ce qui dépend d'une suppression part dans la même opération** : `removeCard` détache des rangements avant le soft delete (jamais d'`UPDATE … deleted_at` direct) ; supprimer un rangement ou un deck nettoie ses liaisons.

## 6. Accessibilité

- Un changement de couleur, de contraste, de focus, de navigation au clavier, de sémantique pour lecteur d'écran (rôles, libellés ARIA), d'animation ou de taille de police touche l'accessibilité.
- Une telle PR porte le label `accessibility` et montre des captures des deux thèmes (clair et sombre), bureau et téléphone quand les deux changent.

## 7. Diagnostic

- Quand une fonction, un réglage, une source de données ou le scan change, garder à jour ce qui sert à diagnostiquer :
  - diagnostic du scan (`#scan-debug` : caméra, images, durée OCR, texte lu, résultat) ;
  - version et canal dans About (`#about-version`) ;
  - bilan des mises à jour de cartes (`CardDataReport`) et version locale dans Réglages ;
  - erreur brute de la synchro quand elle n'est pas prévue (`syncErrorMessage`).
- Chaque information de diagnostic est indépendante : une qui échoue n'empêche pas les autres de s'afficher.
- **Jamais** de jeton, secret, adresse e-mail ou contenu de collection dans un journal, un message d'erreur, un diagnostic ou une requête vers un service tiers.

## 8. Performance

- Mesurer tout changement qui peut toucher la vitesse, avec des entrées représentatives et le chemin de production : `perf.test.ts` (5 000 cartes, durée et nombre de requêtes), `e2e/perf/perf.spec.ts` (2 000 cartes dans la vraie appli), vrais catalogues pour les imports. Avant / après dans les mêmes conditions.
- Corriger une régression mesurée avant de fusionner, puis refaire la mesure et les tests concernés ; ne pas s'arrêter à la signaler.
- Petites corrections d'un travail inutile démontré. Garder l'exactitude, les transactions et des résultats complets : jamais de plafond arbitraire pour masquer un problème, pas d'optimisation spéculative.
- Dans la PR : commande, révisions comparées, taille des entrées, environnement (xvfb = rendu logiciel, pessimiste), plusieurs mesures, limites. Distinguer la durée ciblée de la latence de bout en bout (travail reporté hors de la mesure compris). Jamais de gain annoncé sur une seule mesure bruitée.
- Acquis à ne pas perdre : une requête par lot, jamais une par carte ; grandes listes en `VirtualGrid` + `shallowRef`, props simples par carte ; images par `cardImageUrl` / `useCardImage` (protocole `cardimg`), jamais un appel Rust par vignette.

## 9. Carte du dépôt (pointeurs)

- **`app/app/`** = le code du front (⚠️ double `app/`) : `pages/`, `components/`, `composables/` (`useDatabase.ts` ici), `services/` (communs + `game/modules/` = un module par jeu ; couches `card/`, `search/`, `deck/`, `scan/` ; données `*Data/` par jeu ; `sync.ts` = YGO), `utils/`, `plugins/test-reset.client.ts` (hooks de test).
- **`app/test/unit/`** : Vitest sur SQLite en mémoire construit depuis les vraies migrations ; `helpers/`, `fixtures/` (échantillons réels de chaque source).
- **`src-tauri/`** : `src/` (commandes, cache et protocole d'images, téléchargements, pool d'une connexion, Google), `migrations/` (`user/` + une par jeu), `plugins/` (Android : card-scanner, safe-area, google-auth), `capabilities/`.
- **`e2e/`** : WebdriverIO (npm) ; `specs/` = la suite ; `perf/`, `screens/` = outils hors suite ; `fixtures/cards-ygo.test.db`.
- **Fichiers générés, mis à jour seulement avec leur source ou par leur script** : `e2e/fixtures/cards-ygo.test.db` (`build-fixture.sh`), `app/app/data/licenses.json` (`scripts/licenses.mjs`), `src-tauri/icons/` (`pnpm tauri icon`), `docs/assets/*.jpg` (`e2e/screens/readme.spec.ts`), lockfiles.
- **`.github/`** : workflows `checks`, `e2e`, `release` ; `release-notes.md` (notes de la prochaine version, embarquées dans l'appli) ; modèles de PR et d'issues ; `dependabot.yml`.
- **`.claude/`** : hook de début de session cloud ; skills `release` et `add-game`.

## 10. Commandes

```bash
# Dev
pnpm dev                                          # bureau (Nuxt + tauri dev)
pnpm dev:mobile                                   # Android en USB
cd app && pnpm install --ignore-workspace         # deps du front
cd app && pnpm --ignore-workspace generate        # build du front seul (comme la CI)

# Contrôles du front (Node >= 22)
cd app && pnpm --ignore-workspace typecheck       # vue-tsc, 0 erreur
cd app && pnpm --ignore-workspace knip            # code inutilisé, 0
cd app && pnpm --ignore-workspace test:unit       # Vitest (npx vitest = mode watch)

# Rust
cd src-tauri && cargo fmt --check                 # + chaque plugins/*/ (cf. checks.yml)
cd src-tauri && cargo clippy --all-targets -- -D warnings
cd src-tauri && cargo test --lib                  # libs système nécessaires
rustc --edition 2021 --test src-tauri/src/card_sources.rs -o /tmp/t && /tmp/t   # modules std seuls (aussi cache_store.rs, oauth_loopback.rs)

# E2E (build test + suite, ~5 min ; environnement cloud CardManager ou PC)
cd e2e && xvfb-run -a npm test
cd e2e && npx wdio run ./wdio.conf.ts --spec ./specs/deck-range.spec.ts   # un seul spec

# Vrais catalogues (réseau)
cd app && MTG_GZ=/chemin/default-cards.jsonl.gz npx vitest run test/unit/mtgFullImport.test.ts
cd app && RB_LIVE=1 npx vitest run test/unit/riftboundLive.test.ts
cd app && LOR_LIVE=1 npx vitest run test/unit/lorcanaLive.test.ts
cd app && PKM_LIVE=1 npx vitest run test/unit/pokemonLive.test.ts --reporter=verbose

# Divers
./e2e/fixtures/build-fixture.sh                   # fixture YGO (après re-sync ou changement de ygo/001)
node scripts/licenses.mjs                         # après l'ajout d'une dépendance
rm ~/.config/com.card-manager.app/user.dev.db*    # reset dev (appli fermée ; cards-<jeu>.dev.db* = base de cartes)
lsof -ti:3000 | xargs kill -9                     # port 3000 occupé
```

## 11. Validation

Lancer les contrôles **les plus étroits qui exercent le changement** :

| Changement | Contrôles |
|---|---|
| Doc seule | relire le Markdown rendu, les liens et le diff final ; pas de tests de code |
| Front (services, composants, pages, tests) | `typecheck`, `knip`, `test:unit` |
| Migration ou base de données | les précédents + démarrage sur base vierge (reset dev) ; `USER_SCHEMA_VERSION` si `user/` ; fixture régénérée si `ygo/001` change ; nouvelle base : `lib.rs`, `createTestDatabases`, `e2e/wdio.conf.ts`, garde de `multiGame.test.ts` |
| Rust | `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --lib` |
| Écran ou parcours couvert par l'E2E | le spec concerné, puis la suite E2E (environnement `CardManager`), sinon la CI de la PR |
| Source de données (import, mise à jour, prix) | tests unitaires du jeu + test sur le vrai catalogue (`*_LIVE=1`, `MTG_GZ`) |
| Scan | `scan`, `scanScripts` et tests du jeu ; E2E `scan` / `scan-languages` ; sur téléphone si possible, sinon le dire |
| Mobile | E2E `mobile` ; captures `e2e/screens/mobile.spec.ts` / `devices.spec.ts` |
| Vitesse | §8 |
| Nouvelle dépendance | `node scripts/licenses.mjs` (`about.test.ts` échoue sinon) ; Tauri et ses plugins se montent ensemble (crate et paquet npm alignés) |
| Version publiée | skill `release` |

**Ne jamais annoncer un contrôle qui n'a pas tourné.** Donner dans la PR chaque commande et son résultat exact, et ce qui n'a pas tourné avec la raison (ex. « téléphone : non vérifié »).

## 12. PR relisibles

**Avant d'ouvrir la PR :**
- **Passe de simplification sur tout le diff** (`/simplify`) : code à retirer, ou à remplacer par une aide existante (services communs, `useDatabase`, `cardDataQueue`, composants Nuxt UI, utilitaires). Réutiliser quand le sens, le propriétaire, la durée de vie et la frontière de confiance concordent ; ne pas forcer une réutilisation entre frontières différentes. Résumer le résultat dans la PR.
- **Relecture** : `git diff --check` et le diff complet de la branche contre sa base ; `/code-review` pour les bugs.
- Retirer les fichiers générés par erreur, sorties de fixture, `console.log` de debug et modifications hors sujet.
- **Titre** clair au format conventionnel ; **corps** selon `.github/PULL_REQUEST_TEMPLATE.md` : problème et changement, bénéfice, portée et compromis, détails d'implémentation importants, validation.
- **Captures** de tout changement visible (thèmes clair et sombre ; bureau et téléphone si les deux changent).
- **Signaler** les mises à jour générées voulues (fixture, `licenses.json`, icônes, captures, lockfiles).

**Avant de fusionner (sur le « fusionne » de Félix) :**
- CI terminée et verte (`checks`, `rust`, `e2e`) et état fusionnable propre, **sur le SHA exact de la tête**.
- Chaque remarque de relecture substantielle corrigée, chaque fil résolu.
- Après chaque commit de suite, doc comprise, refaire ces vérifications.
- Fusion en squash par GitHub, puis repartir de `dev` à jour.

## 13. Sessions Claude Code cloud

- Le hook `.claude/hooks/session-start.sh` installe les deps de `app/` (seulement si `package.json`, le lockfile ou le script changent).
- **Environnement `CardManager`** : WebKitGTK, `webkit2gtk-driver`, `xvfb`, `tauri-driver` et les deps des trois `package.json` → tout tourne, E2E compris. **Environnement Default** : pas d'E2E, s'appuyer sur la CI de la PR.
- Mesures et captures en conteneur : rendu logiciel (xvfb), donc pessimiste ; le dire dans la PR.

## 14. Pièges connus

- Oublier `--ignore-workspace` → `packages field missing or empty`. CLI `tauri` introuvable en CI → deps **racine** à installer.
- Multi-artwork : le « 1er résultat » diffère entre `/search` et la recherche du deck → un test qui a besoin d'une collection précise possède le `card_id` exact (`__seedOwned`), cf. `docs/testing.md`.
- Types YGOPRODeck en casse variable (« XYZ Monster ») : toujours comparer en minuscules.
- Retirer une contrainte en SQLite = reconstruire la table dans une migration (supprimer puis recréer les vues qui en dépendent, sinon le `RENAME` échoue), en filtrant les lignes orphelines.
- Les tests unitaires (une connexion) ne voient pas les problèmes de pool : ce sont les E2E `db-transaction` et `db-connection` qui les gardent.
- Migration `user/` ajoutée → incrémenter `USER_SCHEMA_VERSION` ; un appareil resté sur l'ancienne version refuse alors la synchro : mettre à jour tous les appareils.
- **Imports circulaires** (`services/prices` ↔ `game/modules` ↔ importeurs) : une valeur importée d'un module encore en chargement vaut `undefined` → jamais d'utilisation **au chargement** (constante de module calculée depuis un import) ; un importeur pur importe `services/priceRows`, une constante lue au chargement d'un module de jeu vient d'un module pur (`*Data/import.ts`), jamais de `sync.ts`.
- Proportion d'une case de carte : `aspect-card` / `aspect-card-landscape`, jamais une valeur en dur ; une carte paysage dans une case portrait est tournée par `useCardFit`.
- TCGdex GraphQL : un champ **obligatoire** du schéma absent des données rend la carte **entière** null → ne pas demander un champ obligatoire peu fiable dans la requête principale ; `@locale(lang: …)` se pose sur le champ.
- Pokémon : la limite de 4 copies porte sur le **nom** ; Énergies de base illimitées (`deck_limit` -1).
- Linux : AppImage cassée sur CachyOS (EGL) → exécutable seul, .deb ou .rpm ; fenêtre vide → `WEBKIT_DISABLE_DMABUF_RENDERER=1`.
- WebKitWebDriver : `browser.keys` et les clics natifs ne marchent pas → helpers de `e2e/specs/helpers.ts` (cf. `docs/testing.md`).
