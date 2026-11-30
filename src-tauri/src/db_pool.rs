// ============================================================
// UNE SEULE CONNEXION PAR BASE SQLITE
//
// tauri-plugin-sql ouvre chaque base avec un pool sqlx par défaut (jusqu'à
// 10 connexions). Le front envoie ses requêtes l'une après l'autre
// (useDatabase), mais ça ne suffit pas : sqlx rend une connexion au pool
// dans une tâche lancée après la requête (elle « pingue » la connexion
// d'abord). Si la requête suivante arrive avant, la file des connexions
// libres est vide et le pool en ouvre une autre. Dès qu'il y en a deux, les
// requêtes passent de l'une à l'autre (file FIFO) : le BEGIN d'un import
// part sur la première, la moitié des INSERT sur la seconde, hors de la
// transaction, puis bloquent sur son verrou d'écriture → « database is
// locked » (code 5) après 5 s. Sur téléphone, ça arrivait à chaque
// installation de Lorcana / Pokémon (des centaines d'écritures pendant que
// les pages lisent les autres bases) ; sur PC, presque jamais.
//
// Remède : juste après le `load` du plugin (migrations faites), le front
// appelle `db_single_connection` : le pool de la base est remplacé par un
// pool d'une seule connexion, mêmes options de connexion (fichier,
// foreign_keys, busy_timeout). Une transaction reste ainsi sur sa
// connexion du BEGIN au COMMIT. Sans durée de vie maximale ni fermeture
// après inactivité : sqlx fermerait sinon une connexion trop vieille en la
// rendant au pool, même au milieu d'une transaction (elle serait annulée).
// ============================================================

use sqlx::{sqlite::SqlitePoolOptions, Pool, Sqlite};
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

/// Pool d'une seule connexion, avec les options de connexion de `pool`.
pub async fn single_connection_pool(pool: &Pool<Sqlite>) -> Result<Pool<Sqlite>, sqlx::Error> {
    SqlitePoolOptions::new()
        .max_connections(1)
        .min_connections(0)
        .max_lifetime(None)
        .idle_timeout(None)
        .connect_with((*pool.connect_options()).clone())
        .await
}

/// Remplace le pool d'une base chargée par `plugin:sql|load` par un pool
/// d'une seule connexion. Sans effet si c'est déjà fait.
#[tauri::command]
pub async fn db_single_connection(
    instances: State<'_, DbInstances>,
    db: String,
) -> Result<(), String> {
    let current = match instances.0.read().await.get(&db) {
        Some(DbPool::Sqlite(pool)) => pool.clone(),
        #[allow(unreachable_patterns)]
        Some(_) => return Err(format!("not a SQLite database: {db}")),
        None => return Err(format!("database not loaded: {db}")),
    };
    if current.options().get_max_connections() == 1 {
        return Ok(());
    }
    let single = single_connection_pool(&current)
        .await
        .map_err(|e| e.to_string())?;
    let old = instances
        .0
        .write()
        .await
        .insert(db, DbPool::Sqlite(single));
    // aucune requête n'est en cours : le front attend ce remplacement avant
    // la première
    if let Some(DbPool::Sqlite(old)) = old {
        old.close().await;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::Executor;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;

    fn temp_db(name: &str) -> String {
        let dir = std::env::temp_dir().join(format!("cm-db-pool-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        format!("sqlite:{}?mode=rwc", dir.join("test.db").display())
    }

    // requêtes envoyées l'une après l'autre, comme le front : combien
    // tombent sur une autre connexion que la première ? (une table TEMP
    // n'existe que dans la connexion qui l'a créée)
    async fn switches(pool: &Pool<Sqlite>, n: usize) -> usize {
        pool.execute("CREATE TEMP TABLE probe (x)").await.unwrap();
        let mut other = 0;
        for i in 0..n {
            let q = sqlx::query("INSERT INTO temp.probe (x) VALUES (?)").bind(i as i64);
            if pool.execute(q).await.is_err() {
                other += 1;
            }
        }
        other
    }

    // la cause : le pool par défaut (celui du plugin) change de connexion
    // entre deux requêtes successives. Si ce test échoue après une mise à
    // jour de sqlx, la cause a peut-être disparu (le remède reste sans risque).
    #[test]
    fn default_pool_switches_connections() {
        tauri::async_runtime::block_on(async {
            let pool = Pool::<Sqlite>::connect(&temp_db("default")).await.unwrap();
            assert!(switches(&pool, 2000).await > 0);
            assert!(pool.size() > 1);
        });
    }

    #[test]
    fn single_connection_pool_keeps_one_connection() {
        tauri::async_runtime::block_on(async {
            let url = temp_db("single");
            let pool = single_connection_pool(&Pool::<Sqlite>::connect(&url).await.unwrap())
                .await
                .unwrap();
            // de l'activité sur une autre base en même temps (comme les
            // pages pendant une installation)
            let other = Pool::<Sqlite>::connect(&temp_db("noise")).await.unwrap();
            let stop = Arc::new(AtomicBool::new(false));
            let noise = {
                let stop = stop.clone();
                tauri::async_runtime::spawn(async move {
                    while !stop.load(Ordering::Relaxed) {
                        let _ = other.execute("SELECT count(*) FROM sqlite_master").await;
                    }
                })
            };
            assert_eq!(switches(&pool, 2000).await, 0);
            assert_eq!(pool.size(), 1);

            // une transaction écrite requête par requête reste entière :
            // annulée, il n'en reste rien
            pool.execute("CREATE TABLE t (x)").await.unwrap();
            pool.execute("BEGIN TRANSACTION").await.unwrap();
            for i in 0..500 {
                pool.execute(sqlx::query("INSERT INTO t (x) VALUES (?)").bind(i))
                    .await
                    .unwrap();
            }
            pool.execute("ROLLBACK").await.unwrap();
            let (n,): (i64,) = sqlx::query_as("SELECT count(*) FROM t")
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(n, 0);
            // options de connexion reprises (sqlx : clés étrangères actives)
            let (fk,): (i64,) = sqlx::query_as("PRAGMA foreign_keys")
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(fk, 1);

            stop.store(true, Ordering::Relaxed);
            noise.await.unwrap();
        });
    }
}
