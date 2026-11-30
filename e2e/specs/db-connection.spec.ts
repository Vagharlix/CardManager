import { waitForApp } from './helpers.js'
import { browser } from '@wdio/globals'

// ============================================================
// PARCOURS : une seule connexion SQLite par base.
// tauri-plugin-sql ouvre ses bases avec un pool de plusieurs connexions ;
// envoyer les requêtes l'une après l'autre ne suffisait pas (sqlx rend la
// connexion au pool après la réponse : une requête arrivée avant en ouvrait
// une autre). Sur téléphone, l'installation de Lorcana / Pokémon échouait à
// chaque fois (« database is locked ») ; sur PC, seulement quand d'autres
// bases travaillent en même temps — d'où l'activité sur trois autres bases
// pendant la sonde (sans le remède : ~1 requête sur 3 changeait de connexion).
// Remède : src-tauri/src/db_pool.rs, appelé par useDatabase.
// ============================================================

describe('Une connexion par base', () => {
  before(async () => {
    await waitForApp()
  })

  it('requêtes successives et transaction restent sur la même connexion', async () => {
    const res = (await browser.execute(async () => {
      try {
        return await (window as any).__dbConnectionProbe(3000)
      } catch (e: any) {
        return { error: `probe: ${String(e?.message ?? e)}` }
      }
    })) as { switches?: number; error?: string | null; left?: number }
    expect(res.error ?? null).toBeNull()
    expect(res.switches).toBe(0)
    expect(res.left).toBe(0)
  })
})
