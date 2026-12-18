# Feuille de route

État au 18 déc. 2026 : v1.1.0 publiée (1er déc.), renommage du dépôt et phases 1 à 3 de l'audit dans `dev`.

## À valider sur appareil
Ce qui marche dans les tests mais n'a jamais tourné sur un vrai appareil.

- **Téléphone, scan** : lecture réelle des modèles japonais / coréen / chinois, temps par image, petite ligne du bas ; 1re édition et recadrage ; vraies cartes Magic, Riftbound (format du bas de carte supposé « OGN • 030/298 »), Lorcana et Pokémon.
- **Téléphone, données** : téléchargements Magic (80 Mo), Riftbound, Lorcana, Pokémon ; images Scryfall, RiftHunt, Lorcana (AVIF / TCGplayer).
- **Téléphone, partage** : scan du QR animé.
- **Téléphone, sauvegarde** : URI `content://` renvoyée par la boîte de dialogue.
- **PC + téléphone, synchro** : connexion Google, aller-retour par Drive.
- **Windows et macOS** : construits par la CI, jamais lancés.

## Décisions en attente (Félix)
- **iPhone** : TestFlight ou SideStore.
- **Nom de l'appli** : `productName` (nom sous l'icône et des paquets) encore `card-manager` ; le changer demande une migration (sinon Linux et Windows installent une 2e copie). « Card Manager » avec une espace dans le README et About.
- **v1.1.1** avec le renommage (non urgent : GitHub redirige l'ancien nom).
- **SonarCloud** (doublons, problèmes) : demande un compte et le secret `SONAR_TOKEN`.
- **Branches périmées** à supprimer dans GitHub : `main` (figée au 6 nov.), `feat/app-shell` (prototype de mai), `claude/zealous-davinci-ps3qxt`.

## Suite de l'audit (phases 4 à 7)
Une PR par phase, sans changement de comportement.

4. **Un seul workspace pnpm** : supprimer `--ignore-workspace`, versions de Node et pnpm épinglées (`.node-version`, `packageManager`).
5. **Outils de téléchargement communs** : `meta`, `sleep`, `getJson` avec reprises, `insertRows`… recopiés dans les quatre `*Data/sync.ts` → un module partagé ; ajouter alors un contrôle de duplication en CI.
6. **Un dossier par jeu** : `app/app/games/<jeu>/` (définition, module, import, sync, recherche, fiche, deck, scan, filtres) au lieu de huit dossiers par couche.
7. **Nommage et découpage** : composants en PascalCase, vocabulaire *unsorted* / *storage* dans le code, gros fichiers découpés (`collection.vue`, `cardDetail.vue`, `decks/[id].vue`…). Retirer alors les `entry` de `app/knip.jsonc`.

Autre trou connu : les tests unitaires (`app/test/unit`) ne sont pas typecheckés par `nuxt typecheck`.

## Pistes
- Pokémon : code d'extension imprimé (« MEW ») au scan (TCGdex REST par extension) ; ACE SPEC de l'époque Noir & Blanc (TCGdex ne les marque pas) ; Prism Star (Expanded).
- Prix Lorcana en euros (Lorcast n'en a pas).
- Noms traduits des cartes Magic (MTGJSON, 52 Mo).
- One Piece, Digimon, Flesh and Blood si besoin.

## Limites connues
- Le scan ne lit ni le thaï ni le cyrillique (ML Kit) : ces cartes ne sont reconnues que par ce qu'elles impriment en latin.
- 70 % des cartes Pokémon asiatiques sans image chez TCGdex.
- Magic d'avant 2014 en langue étrangère sans ligne « BLB • FR » : nom anglais seulement.
- AppImage cassée sur CachyOS : exécutable seul, .deb ou .rpm.
