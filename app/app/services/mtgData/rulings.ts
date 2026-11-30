import { invoke } from '@tauri-apps/api/core'
import { useDatabase } from '~/composables/useDatabase'
import type { CardRuling } from '~/services/game/modules'

// ============================================================
// CLARIFICATIONS DE RÈGLES Magic (Scryfall : /cards/<id>/rulings, celles
// de Wizards of the Coast et de Scryfall), lues à la demande quand la
// fiche s'ouvre et gardées dans cards-mtg.db (card_rulings, par carte
// logique). Relues après RULINGS_DAYS jours ; hors ligne, on garde ce
// qu'on a.
// ============================================================

export const RULINGS_DAYS = 30
const DAY_MS = 86_400_000

interface ScryfallRuling {
  source?: string
  published_at?: string
  comment?: string
}

type Fetch = (url: string) => Promise<string>
const scryfallGet: Fetch = (url) => invoke<string>('card_data_get', { url })

export function mapScryfallRulings(json: string): Omit<CardRuling, 'url'>[] {
  const list = (JSON.parse(json) as { data?: ScryfallRuling[] }).data ?? []
  return list
    .filter((r) => r.comment?.trim())
    .map((r) => ({
      question: null,
      text: r.comment!.trim(),
      published: r.published_at ?? null,
      source: r.source === 'wotc' ? 'Wizards of the Coast' : 'Scryfall',
    }))
}

export async function mtgRulings(
  cardId: string,
  fetchJson: Fetch = scryfallGet,
  now = Date.now()
): Promise<CardRuling[]> {
  const db = (await useDatabase()).cards('mtg')
  const root = (
    await db.select<{ root: string }[]>(`SELECT root FROM card_meta WHERE card_id = ?`, [cardId])
  )[0]?.root
  if (!root) return []
  const read = async () =>
    (
      await db.select<
        { question: string | null; text: string; published: string | null; source: string | null }[]
      >(
        `SELECT question, text, published, source FROM card_rulings WHERE root = ? ORDER BY position`,
        [root]
      )
    ).map((r) => ({ ...r, url: null }))

  const fetched = (
    await db.select<{ fetched_at: string }[]>(
      `SELECT fetched_at FROM card_rulings_fetched WHERE root = ?`,
      [root]
    )
  )[0]?.fetched_at
  if (fetched && now - Date.parse(fetched) < RULINGS_DAYS * DAY_MS) return read()

  try {
    const rows = mapScryfallRulings(
      await fetchJson(`https://api.scryfall.com/cards/${encodeURIComponent(cardId)}/rulings`)
    )
    await db.execute(`DELETE FROM card_rulings WHERE root = ?`, [root])
    for (const [i, r] of rows.entries())
      await db.execute(
        `INSERT INTO card_rulings (root, position, published, source, question, text, url)
         VALUES (?, ?, ?, ?, NULL, ?, NULL)`,
        [root, i, r.published, r.source, r.text]
      )
    await db.execute(
      `INSERT OR REPLACE INTO card_rulings_fetched (root, fetched_at) VALUES (?, ?)`,
      [root, new Date(now).toISOString()]
    )
  } catch {
    // hors ligne / erreur : ce qu'on a déjà
  }
  return read()
}
