import { useDatabase } from '~/composables/useDatabase'
import { latinNameCandidates as nameCandidates, nameSimilarity, type OcrLine } from '~/services/scan/text'
import { NAME_THRESHOLD, type Identified } from '~/services/scan/types'
import { lorPrintCode } from '~/games/lorcana/card'

// ============================================================
// SCAN LORCANA — identification à partir du texte OCR :
//   1. bas de carte : « 205/204 • EN • 1 » (numéro / taille de l'extension
//      • langue • numéro d'extension). L'OCR saute ou confond le « • »
//      (« · », « . », « - », « * ») et confond O/0, I/1, S/5, B/8 dans les
//      chiffres. → l'impression exacte et sa langue ;
//   2. sinon le nom : en haut, le nom (« ARIEL ») et, en dessous, la
//      version (« On Human Legs ») : lignes voisines recollées → carte
//      logique, montrée avec son impression par défaut.
// ============================================================

const LANGS: Record<string, string> = { EN: 'en', FR: 'fr', DE: 'de', IT: 'it', JA: 'ja', JP: 'ja', ZH: 'zh', CN: 'zh' }

interface LorCollectorHit {
  number: string // '205', '4a'
  total: string // '204'
  language: string | null
  set: string | null // '1'…'14' si lu
}

const digits = (s: string) =>
  s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
const D = '[0-9OoIlSB]'
const SEP = '\\s*[•·.\\-*]?\\s*'

// numéros lus en bas de carte (pur, testé)
export function lorCollectorNumbers(lines: OcrLine[]): LorCollectorHit[] {
  const out = new Map<string, LorCollectorHit>()
  const re = new RegExp(
    `(?<![\\p{L}\\d])(${D}{1,3})([a-z]?)\\s*/\\s*(${D}{1,3})(?:${SEP}([A-Z]{2})(?:${SEP}(${D}{1,2}))?)?(?![\\d])`,
    'gu'
  )
  for (const l of lines) {
    for (const m of l.text.matchAll(re)) {
      const number = digits(m[1]!)
      const total = digits(m[3]!)
      if (!/^\d+$/.test(number) || !/^\d+$/.test(total) || Number(number) === 0) continue
      const lang = m[4] ? (LANGS[m[4]] ?? null) : null
      const set = m[5] ? String(Number(digits(m[5]))) : null
      const hit = { number: String(Number(number)) + (m[2] ?? ''), total: String(Number(total)), language: lang, set }
      out.set(`${hit.set}|${hit.number}|${hit.total}`, hit)
    }
  }
  return [...out.values()]
}

interface PrintHit {
  card_id: string
  root: string
  full_name: string
  set_code: string
  collector_number: string
  rarity: string | null
  is_default: number
}

const PRINT_SELECT = `SELECT p.card_id, p.root, o.full_name, p.set_code, p.collector_number, p.rarity,
  (o.default_print = p.card_id) AS is_default
  FROM lor_prints p JOIN lor_cards o ON o.root = p.root`

// noms possibles : lignes du haut, et deux lignes voisines recollées
// (« ARIEL » + « On Human Legs » → « ARIEL - On Human Legs »)
function lorNameGuesses(lines: OcrLine[]): string[] {
  const single = nameCandidates(lines, 4)
  const joined = single.slice(0, -1).map((t, i) => `${t} - ${single[i + 1]}`)
  return [...joined, ...single]
}

type Found = Omit<Identified, 'firstEdition'>

async function byCollector(lines: OcrLine[]): Promise<Found | null> {
  const hits = lorCollectorNumbers(lines)
  if (!hits.length) return null
  const db = (await useDatabase()).cards('lorcana')
  const names = lorNameGuesses(lines)
  for (const hit of hits) {
    const rows = hit.set
      ? await db.select<PrintHit[]>(`${PRINT_SELECT} WHERE p.set_code = ? AND p.collector_number = ?`, [
          hit.set,
          hit.number,
        ])
      : await db.select<PrintHit[]>(`${PRINT_SELECT} WHERE p.collector_number = ?`, [hit.number])
    if (!rows.length) continue
    // extension non lue : plusieurs cartes ont ce numéro → le nom départage
    const scored = rows.map((r) => ({
      r,
      score: Math.max(0, ...names.map((n) => nameSimilarity(n, r.full_name))) * 2 + (r.is_default ? 0.25 : 0),
    }))
    scored.sort((a, b) => b.score - a.score)
    const best = scored[0]!
    if (!hit.set && best.score < NAME_THRESHOLD * 2) continue
    return {
      cardId: best.r.card_id,
      printingId: best.r.card_id,
      printingLabel: lorPrintCode(best.r.set_code, best.r.collector_number),
      name: best.r.full_name,
      via: 'setcode',
      score: 1,
      language: hit.language,
    }
  }
  return null
}

async function byName(lines: OcrLine[]): Promise<Found | null> {
  const db = (await useDatabase()).cards('lorcana')
  let best: Found | null = null
  for (const text of lorNameGuesses(lines)) {
    const words = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)
    if (!words?.length) continue
    // OU entre les mots : un mot mal lu ne fait pas tout rater
    const match = `full_name : (${words.map((w) => `"${w}"*`).join(' OR ')})`
    const rows = await db.select<{ id: string; full_name: string; name: string }[]>(
      `SELECT o.default_print AS id, o.full_name, o.name FROM lor_cards_fts
       JOIN lor_cards o ON o.rowid = lor_cards_fts.rowid
       WHERE lor_cards_fts MATCH ? LIMIT 200`,
      [match]
    )
    for (const r of rows) {
      // nom complet, ou le nom seul (version non lue : pénalisé, plusieurs
      // versions le partagent)
      const score = Math.max(nameSimilarity(text, r.full_name), nameSimilarity(text, r.name) - 0.15)
      if (score >= NAME_THRESHOLD && (!best || score > best.score))
        best = {
          cardId: r.id,
          printingId: null,
          printingLabel: null,
          name: r.full_name,
          via: 'name',
          score,
          language: null,
        }
    }
  }
  return best
}

export async function identifyLorcana(lines: OcrLine[]): Promise<Identified | null> {
  const found = (await byCollector(lines)) ?? (await byName(lines))
  return found && { ...found, firstEdition: false }
}
