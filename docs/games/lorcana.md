# Disney Lorcana

4e jeu (v1.0). Données : Lorcast. Module : `services/game/modules/lorcana.ts`.

## Base de cartes

- **`cards-lorcana.db`** — Disney Lorcana, depuis Lorcast (cf. [games/lorcana.md](../games/lorcana.md)). **Une carte = une impression** (`cards.id` = id Lorcast « crd_… »), `root` = **nom complet normalisé** (« ariel - on human legs » : rééditions, Enchanted, Epic, Iconic, promos le partagent). Tables `lor_cards` (carte logique : nom, version, `full_name`, type « Action · Song », `types`, `inks` « Amethyst,Sapphire », coût, encrable, force, volonté, lore, coût de déplacement, classifications, mots-clés, texte avec symboles `{I}` `{E}`…, `deck_limit` 99 / -1), `lor_prints` (extension « 1 »…« 14 » / « P1 »…, numéro « 205 » / « 25ja », rareté « Super Rare »…, id TCGplayer, `layout` landscape pour les lieux, `image_hint`), `lor_legality` (core / infinity : banned / not_legal), `card_meta`, `card_hashes`, vue `card_legality` (+ `deck_limit`), vue `printings` (« 1 #205 »), `card_prices`, FTS `lor_cards_fts` (nom complet, texte, classifications), `sync_meta` (`db_version`, `checked_at`, `full_at`, `sets_sig`, `prices_at`).

## Source, import, recherche, deck, scan

- **Données** : **Lorcast** (`api.lorcast.com/v0`, gratuit, sans clé, 50–100 ms entre requêtes) : `/sets` + `/sets/<code>/cards` (~30 requêtes, ~5 Mo). Vrai catalogue (nov. 2026) : 3 519 impressions, 2 741 cartes, ~7 s ; 2e passage : 0 écriture.
- **Mise à jour** (`lorcanaData/sync.ts`) : au lancement au plus toutes les 24 h, `/sets` (signature) ; catalogue si installation, Force, extension nouvelle, ou tous les `FULL_DAYS` = 7 j (légalités, prix) ; incrémental par empreintes ; prix réécrits avec le catalogue. `refreshLorcanaPrices` : « Update prices now ».
- **Import** (`lorcanaData/import.ts`) : carte logique = nom complet normalisé (tirets / apostrophes typographiques unifiés) ; impression par défaut = extension principale, pas Enchanted / Epic / Iconic / promo, la plus ancienne ; légalité de la carte logique : bannie si une impression l'est, légale si une l'est (rééditions), Infinity absente = légale ; `deck_limit` d'après le texte (« up to 99 copies » → 99, « any number of cards named » → -1) ; raretés « Super_rare » → « Super Rare ».
- **Images** : AVIF de Lorcast (indice `l/<fichier>.avif?<v>`) ou JPEG TCGplayer (`t/<id>`) si le moteur ne décode pas l'AVIF (`utils/avif.ts`, détecté à l'exécution ; WebKitGTK sans libavif) ; ~4 cartes sans image chez Lorcast → TCGplayer.
- **Recherche** : encres = cartes **jouables avec ces encres** (leurs encres ⊂ celles choisies), types (Song compris), encrable, classification, coût / force / volonté / lore ; `[data-lor-filters]`, `[data-lor-ink]`, `[data-lor-type]`, `#lor-inkable-filter`, `#lor-classification-filter`.
- **Fiche** : nom complet, impressions (Enchanted… nommées), symboles lisibles (`{I}` → [Ink], `{E}` → [Exert]…), Core / Infinity, lieux en paysage (`layout` landscape).
- **Deck** (`deck/lorcana.ts`) : zone unique (60+), 4 par nom complet (toutes impressions), `deck_limit`, **deux encres au plus** (`lorcanaIssues`, code `inks` : les deux encres les plus présentes sont gardées, ex æquo par ordre alphabétique) ; formats core (défaut), infinity, casual.
- **Scan** (`scan/lorcana.ts`) : « 205/204 • EN • 1 » → impression exacte + langue (EN / FR / DE / IT / JA / ZH) ; sinon nom + version sur deux lignes.
- **Tests** : `lorcana.test.ts` (17), `lorcanaLive.test.ts` (`LOR_LIVE=1`), E2E `lorcana` (`window.__seedLorcana`).
