# Décisions

Choix arrêtés (par Félix, ou proposés par Claude et validés), avec leur date et ce qui a été écarté. Une décision ne se rediscute pas sans élément nouveau ; quand elle change, on ajoute une entrée qui remplace l'ancienne et on le dit dans l'ancienne.

## Produit

### D1 — Une collection multi-jeux, même fonctionnement partout (nov. 2026)
- **Décision** : tout ce qui n'est pas une règle propre à un jeu est commun : une fonction existe pour tous les jeux ou pour aucun. Ce qui est propre à un jeu passe par son module (`GameModule`, cf. [architecture.md](architecture.md) « Modules de jeu »).
- **Jeux** : Yu-Gi-Oh! ; Magic (2e, choisi par Félix) ; Riftbound (3e, demandé par Félix) ; Lorcana et Pokémon (v1.0.0). Un jeu masqué dans les réglages garde ses données.

### D2 — Interface en anglais (9 nov. 2026)
- **Décision** : tout texte visible de l'appli est en anglais ; on répond à Félix en français ; commentaires de code et doc en français, sauf README et `docs/development.md` (anglais).
- **Conséquence** : les tests E2E n'assertent jamais du texte d'interface.

### D3 — Partage de collection sans serveur (nov. 2026)
- **Décision** : code texte `CMSHARE1` / `CMSHARE2` copié-collé, ou QR animé face à face.
- **Écarté** : relais en ligne (pas d'hébergement), Wi-Fi local (réseau commun rarement disponible), Bluetooth (plugin natif impossible à tester).

### D4 — Synchro entre appareils par Google Drive (nov. 2026)
- **Décision** : un fichier dans le dossier caché de l'appli (`appDataFolder`), fusion à trois avec une base locale, écriture conditionnelle (ETag / `If-Match`), sauvegarde avant fusion. Modèle repris de kechimochi.
- **Écarté** : serveur propre (hébergement), tombstones (la base de la fusion suffit à voir les suppressions).

### D5 — Secret du client Google « bureau » dans les builds publiés (9 nov. 2026)
- **Décision** : `release.yml` passe `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` au build ; le secret est lisible dans l'exécutable, ce que Google admet pour une appli installée (il ne donne accès à rien sans la connexion de l'utilisateur).
- **En cas d'abus** : régénérer le secret dans Google Cloud, puis mettre à jour le secret GitHub.

### D6 — Mises à jour des bases de cartes en arrière-plan (nov. 2026)
- **Décision** : tout se fait en arrière-plan, même la 1re installation d'une base, pour tous les jeux ; on n'écrit que ce qui a changé (empreintes). Plus d'écran bloquant.

### D7 — Prix dans la devise choisie, jamais convertis (v1.0.0, nov. 2026)
- **Décision** : la préférence si le jeu la fournit, sinon la devise du jeu (Lorcana : USD seulement). Aucun taux de change.

### D8 — Réglages → About sobre (v1.0.0, nov. 2026)
- **Décision** : version, mises à jour, nouveautés, licences, confidentialité, lien GitHub. Pas de site, pas de Discord, pas de « coming soon », pas de « help translate ».

### D9 — Identité visuelle et README (30 nov. 2026)
- **Décision** : icône de Card Studio à peine modifiée, passée en violet ; README en anglais, même présentation que ceux de CardStudio et de Mango, « Pokemon » sans accent, « Built with AI » sans nom de modèle.

### D10 — Scan dans toutes les langues des cartes d'un jeu (v1.1.0, déc. 2026)
- **Contexte** : une Emonga japonaise (M4-030) n'était pas reconnue. Demande : « assure-toi que pour toutes les langues possibles de cartes d'un jeu la détection fonctionne ».
- **Décision** : modèles ML Kit latin, japonais, coréen, chinois embarqués ; catalogue Pokémon asiatique facultatif.
- **Écarté pour l'instant** : noms traduits des cartes Magic (MTGJSON, 52 Mo). Thaï et cyrillique : ML Kit ne les lit pas.

### D11 — Renommage du dépôt en `Vagharlix/CardManager` (3 déc. 2026)
- **Décision** : liens, recherche de mises à jour, User-Agent et en-tête de l'appli passent à « CardManager ».
- **Inchangés** : `com.card-manager.app`, `com.card_manager.app`, nom de l'exécutable et `productName` (les changer installerait une 2e appli au lieu de mettre à jour, et changerait le dossier des données).

## Sources de données

### D12 — Une carte = une impression (Magic, Riftbound, Lorcana, Pokémon)
- **Décision** : `cards.id` = id de l'impression chez la source ; la carte logique (`card_meta.root`) regroupe les impressions pour les limites de deck, la collection et le partage. Les ids restent stables d'une mise à jour à l'autre (la collection y fait référence).

### D13 — Choix des sources (nov.–déc. 2026)
- **Décision** : YGOPRODeck, Scryfall (fichier en masse), RiftHunt, Lorcast, TCGdex : gratuites, sans clé, usage permis.
- **Écarté** : Riftcodex (~90 s par page de 100). Pour TCGdex : TCG Pocket.

### D14 — Ids des impressions Pokémon asiatiques préfixés `asia-` (v1.1.0)
- **Contexte** : TCGdex réutilise des ids internationaux dans les catalogues asiatiques (« neo1-001 »).
- **Décision** : préfixe `asia-`, cartes logiques `pka_…`, jamais légales en Standard / Expanded.

## Technique

### D15 — Une seule connexion SQLite par base (v1.0.1, 30 nov. 2026)
- **Décision** : `db_single_connection` remplace le pool du plugin sql après son `load` (cf. [history/2026-11-database-locked.md](history/2026-11-database-locked.md)).
- **Écarté** : la sérialisation des requêtes seule (insuffisante), des reprises sur erreur (masqueraient des écritures hors transaction).

### D16 — Rester sur Tauri 2.11 (nov. 2026)
- **Décision** : plugins dialog ~2.6 et fs ~2.5 ; le CLI exige crate et paquet npm d'un même plugin alignés, donc Tauri et ses plugins se montent ensemble, à la main (Dependabot les ignore).

### D17 — Versions numérotées, notes au format changelog (23 nov. 2026)
- **Décision** : tag `vX.Y.Z`, comme CardStudio et Mango ; notes en anglais, sections Added / Changed / Fixed (modèle : release v2.5.5 de Chimahon) ; le même texte sert à GitHub et à la fenêtre « What's new ».
- **Signature Android** : clé dans les secrets du dépôt seulement (6 nov. 2026) ; sans elle, une publication échoue (jamais d'APK qui ne pourrait pas mettre à jour l'appli installée).

### D18 — Linux : exécutable seul, .deb, .rpm (nov. 2026)
- **Contexte** : l'AppImage plante sur CachyOS (EGL) ; DMABUF est nettement plus fluide sur un vrai GPU.
- **Décision** : Félix utilise l'exécutable seul ; `WEBKIT_DISABLE_DMABUF_RENDERER=1` n'est posé que dans l'AppImage.

### D19 — Pas de protection de branche (nov. 2026)
- **Décision** : abandonnée ; les PR sont fusionnées après une CI verte, par Félix (ou par Claude sur son « fusionne »).

### D20 — Garde-fous de qualité sans ESLint ni Prettier imposé (déc. 2026)
- **Décision** : `noUnusedLocals` / `noUnusedParameters` dans le typecheck (l'équivalent des règles ESLint utiles ici), knip pour le code inutilisé, rustfmt et clippy `-D warnings`. `.prettierrc` reste pour l'éditeur.
- **Écarté** : ESLint (doublon du typecheck pour ce projet) ; Prettier vérifié en CI (reformaterait 76 fichiers sans rien corriger).

### D21 — Workflow inspiré de hachidori (déc. 2026)
- **Contexte** : audit de l'architecture et du workflow (cf. rapport « Audit CardManager et workflow Claude »).
- **Décision** : CLAUDE.md réduit aux règles de travail et reprenant toutes les règles transférables d'hachidori ; la référence dans `docs/` ; plan en 7 phases (1 à 3 faites, cf. [roadmap.md](roadmap.md)).
