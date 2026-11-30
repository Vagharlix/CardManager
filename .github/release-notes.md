# Card Manager v1.0.0

Première version complète : **cinq jeux** qui fonctionnent de la même façon (collection, rangements, decks, recherche, fiche, prix, scan, partage, synchronisation), chacun avec ses règles propres.

## Deux nouveaux jeux
- **Disney Lorcana** (données Lorcast) : toutes les extensions et promos, rééditions / Enchanted / Epic / Iconic regroupées par nom complet, lieux affichés en paysage. Decks : 60 cartes, 4 copies par nom complet, deux encres au plus, exceptions écrites sur la carte (Dalmatian Puppy 99, Microbots illimité) ; formats Core, Infinity, casual. Scan du bas de carte « 205/204 • EN • 1 » (impression exacte et langue). Prix TCGplayer.
- **Pokémon TCG** (données TCGdex, cartes physiques ; TCG Pocket écarté) : plus de 21 000 impressions, rééditions identiques regroupées. Decks : exactement 60 cartes, 4 par nom (toutes cartes de ce nom), Énergies de base illimitées, 1 ACE SPEC, 1 Radieux, au moins un Pokémon de base ; formats Standard, Expanded, casual. Scan du numéro « 025/165 » + nom. Prix Cardmarket et TCGplayer.
- Comme pour les autres jeux, la base de cartes s'installe et se met à jour **en arrière-plan** (seul ce qui a changé est écrit).

## Prix et valeur de la collection (tous les jeux)
- Prix de chaque carte dans la fiche (normal et foil, source, date), prix de chaque impression, valeur de mes exemplaires.
- Valeur de chaque carte et de la vue (toute la collection, non rangées, chaque rangement, classeur) ; tri **Value**.
- Réglages → **Prices** : devise (€ Cardmarket ou $ TCGplayer, jamais convertie ; un jeu qui n'en a qu'une l'affiche), « Update prices now ». Prix relus automatiquement (chaque jour pour Riftbound, chaque semaine ailleurs ; Magic et Pokémon : cartes possédées et carte affichée).

## Recherche commune à tous les jeux
- Nouveau panneau commun : **tri** (pertinence, nom, plus récentes, plus anciennes), **extension** (avec recherche), **rareté**, **légale dans** un format. Avec un filtre d'extension ou de rareté, c'est l'impression correspondante qui est montrée.
- Yu-Gi-Oh! : une ligne par carte (l'artwork principal ; les autres dans la fiche), comme les autres jeux.
- Un texte avec guillemets, tirets ou opérateurs ne fait plus échouer la recherche ; le nom exact vient en premier partout.

## Decks
- Taille de chaque zone vérifiée pour tous les jeux (« Main Deck: 35 cards, at least 40 needed »).
- **Magic Commander** : 1 ou 2 commandants (créature légendaire ou « can be your commander » ; deux : Partner, Partner with, Friends forever, Background, Doctor's companion), 100 cartes tout compris, **identité de couleur** du commandant (cartes hors identité signalées et encadrées).

## Fiche carte
- **Clarifications de règles** : Magic (Scryfall, lues à la demande et gardées 30 jours) et Riftbound (Riftbound FAQ, CC BY-SA 4.0).
- Case « foil » nommée selon le jeu (Pokémon : « Reverse holo »).

## Scan
- Langue de la carte devinée d'après son texte quand aucun code de langue n'est lu (Riftbound, Pokémon, ou code illisible).

## Réglages
- **Games shown** : choisir les jeux proposés (un jeu masqué garde ses cartes et ses decks). Synchronisé entre appareils, comme la devise.

## Notes
- Les bases de cartes existantes reçoivent leurs prix à la prochaine mise à jour ; Yu-Gi-Oh! réécrit une fois ses cartes (dates de sortie pour le tri).
- À valider sur appareil : téléchargements Lorcana / Pokémon sur téléphone, images Lorcana (AVIF, ou JPEG TCGplayer si l'AVIF n'est pas pris en charge), scan de vraies cartes Lorcana et Pokémon.
