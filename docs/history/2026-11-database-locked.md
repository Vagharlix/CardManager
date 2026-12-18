# « database is locked » à l'installation d'un jeu (v1.0.0 → v1.0.1)

## Symptôme
Sur téléphone, l'installation de Lorcana et de Pokémon s'arrêtait en chemin avec « database is locked » (code SQLite 5), à chaque fois ; « Retry » n'y changeait rien. Sur PC, seulement quand d'autres bases travaillaient en même temps.

Un premier bug de la même famille (nov. 2026) : la synchro entre appareils échouait sur le 2e appareil, celui qui intègre les données de l'autre.

## Cause
tauri-plugin-sql ouvre jusqu'à 10 connexions sqlx par base et les prête à tour de rôle.

1. **Requêtes simultanées** : les commandes d'une transaction (`BEGIN` … `COMMIT`) tombaient sur des connexions différentes. Corrigé d'abord en sérialisant les requêtes par base dans `useDatabase` (`serialized()`, une à la fois).
2. **Requêtes successives** : sérialiser ne suffisait pas. sqlx rend une connexion au pool dans une tâche lancée **après** la réponse (avec un « ping ») ; une requête arrivée avant trouve la file vide et le pool en ouvre une autre. Dès qu'il y en a deux, les requêtes alternent : le `BEGIN` d'un import sur l'une, la moitié des `INSERT` sur l'autre, hors transaction, qui attendent le verrou d'écriture → « database is locked » au bout du `busy_timeout` de 5 s.

Sonde : 0 changement de connexion sur 3 000 requêtes au repos, environ 1 sur 3 avec de l'activité sur trois autres bases. Le téléphone, plus lent, tombait dans la fenêtre à chaque installation.

## Correctif (v1.0.1, 30 nov. 2026)
`src-tauri/src/db_pool.rs` : `useDatabase` appelle `db_single_connection` juste après chaque `Database.load` (migrations faites) → pool sqlx d'**une** connexion, mêmes options (foreign_keys, busy_timeout 5 s), **sans** `max_lifetime` ni `idle_timeout` (sqlx fermait sinon au bout de 30 min une connexion rendue au pool, même au milieu d'une transaction).

Vérifié sur PC avec les vrais catalogues pendant que d'autres bases travaillent : Lorcana 3 519 impressions (~22 s), Pokémon 21 432 (~61 s), sans erreur.

## Pourquoi les tests ne l'avaient pas vu
Les tests unitaires utilisent une seule connexion `node:sqlite` : le pool n'existe pas. Seul l'E2E, sur la vraie appli, peut le reproduire.

## Garde-fous
- E2E `db-transaction` : requêtes simultanées puis export + réimport d'une sauvegarde (`window.__txProbe`).
- E2E `db-connection` : `window.__dbConnectionProbe(3000)`, 3 000 écritures sur la base Lorcana pendant que trois autres bases travaillent restent sur la même connexion (table TEMP), puis une transaction de 1 000 écritures annulée ne laisse rien.
- `cargo test --lib db_pool` : le pool par défaut change de connexion, le pool d'une connexion jamais.
- Règle (CLAUDE.md) : jamais de `Database.load` hors de `useDatabase()`.
