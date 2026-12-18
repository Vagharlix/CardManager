# Yu-Gi-Oh!

1er jeu de l'appli. Données : YGOPRODeck. Module : `services/game/modules/ygo.ts`.

## Base de cartes

- **`cards-ygo.db`** — données de référence (lecture seule côté app). Schéma = migration `ygo/001` :
  `cards` + `ygo_details` + `printings` + lookups (`card_types`/`card_attributes`/`card_races`) + `sync_meta` + FTS5 (`cards_fts`, `content=cards`, triggers de synchro).
  - `ygo_details.alias` → passcode « principal » d'une carte à artworks multiples.
  - `ygo_details.banlist_tcg/ocg/md` ∈ {`Forbidden`,`Limited`,`Semi-Limited`,NULL}.
  - Peuplée par une vraie **sync réseau YGOPRODeck** déclenchée dans l'app, **incrémentale** (cf. [architecture.md](../architecture.md) « Mises à jour des bases de cartes »).
  - `printings.id` = code d'impression : quand un code existe en plusieurs raretés, `printings` n'en garde qu'une (la dernière écrite). **Toutes** les raretés sont dans `printing_rarities(set_code, rarity, rarity_code)` (migration `ygo/002`, remplie par la synchro ; vide sur une base synchronisée avant → la synchro relance **un** téléchargement complet). Lecture : `printingRarities()` / `CardPrinting.rarities` (`services/card/detail.ts`), repli sur `printings.rarity`.
- YGO `ygo_details.released_at` (migration ygo 006, `misc_info.tcg_date` sinon `ocg_date`) : tri par date de la recherche ; la date compte dans l'empreinte → la 1re mise à jour après la migration réécrit chaque carte une fois.

## Mise à jour

- **Yu-Gi-Oh!** (`services/sync.ts`) : à chaque lancement, `checkDBVer` (une petite requête) ; version changée → fichier complet (~3,5 Mo compressés, 14 855 cartes, 47 137 impressions, YGOPRODeck n'a pas de « modifié depuis » : ses dates sont des dates de sortie) **comparé carte par carte** : `cardHash` (cyrb53 de tout ce qui est écrit, **sauf les prix**, non affichés) vs `card_hashes` (migration ygo 004) → `planYgoUpdate` → `writeYgoUpdate` n'écrit que les cartes nouvelles / modifiées (cartes, détails, impressions, raretés) et supprime les disparues (FTS par triggers). Base d'avant les empreintes : réécrite une fois. `force` : tout réécrire.

## Deck

- `deck/ygo.ts` : zones Main (40–60), Extra (0–15), Side (0–15) ; formats TCG, OCG, Casual (sans banlist). Limites : 3 copies, `ygo_details.banlist_tcg/ocg` (Forbidden 0, Limited 1, Semi-Limited 2), par carte logique (artworks par `alias`).
- Types YGOPRODeck en casse variable (« XYZ Monster ») : toujours comparer en minuscules (placement en Extra, filtres).

## Scan

- **Identification YGO** (`services/scan`) : 1) **code d'impression** extrait par regex tolérante (régions EN/FR/F/…/absente, confusions OCR O→0, I/L→1, S→5, B→8 dans les chiffres) puis cherché dans `printings` par clé sans région (préférence à l'impression `-EN`) → carte **et** impression ; 2) sinon le **nom** (lignes du haut, surtout des lettres) → FTS puis similarité de Levenshtein ≥ 0,8, ramené à l'artwork principal (alias). Moteur par jeu (`canScan(game)`).
- **Langue** : la région du code d'impression donne la langue de la carte (`regionLanguage` dans `services/scan/text.ts` : EN/E/AE/sans région → en, FR/F/FC → fr, DE/G → de, IT/I → it, SP/S → es, PT/P → pt, JP → ja, KR → ko ; autre → null). `Identified.language` est passé à `addCard` (sinon langue par défaut du jeu). Le passcode et le nom sont identiques dans toutes les langues → pas de langue déduite. `[data-scan-language]` sur chaque carte ajoutée.
