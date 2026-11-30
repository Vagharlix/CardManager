import { useDatabase } from '~/composables/useDatabase'
import { nameCandidates, nameSimilarity, type OcrLine } from './text'
import { NAME_THRESHOLD, type Identified } from './types'
import { pkPrintCode } from '~/services/card/pokemon'

// ============================================================
// SCAN POKÉMON — identification à partir du texte OCR :
//   1. bas de carte : numéro / nombre de cartes de l'extension (« 025/165 »,
//      « 4/102 » ; « TG05/TG30 » des galeries), avec ou sans code
//      d'extension et marque de règlement. Le numéro et la taille de
//      l'extension désignent peu de cartes : le nom lu en haut départage
//      → l'impression exacte ;
//   2. sinon le nom (en haut, souvent suivi des PV : « Pikachu ex HP 200 »)
//      → carte logique, montrée avec son impression par défaut.
// L'OCR confond O/0, I/1, S/5, B/8 dans les chiffres.
// ============================================================

export interface PkCollectorHit {
  number: string // '25', 'TG05'
  total: string // '165'
}

const digits = (s: string) =>
  s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
const D = '[0-9OoIlSB]'

export function pkCollectorNumbers(lines: OcrLine[]): PkCollectorHit[] {
  const out = new Map<string, PkCollectorHit>()
  const re = new RegExp(`(?<![\\p{L}\\d])((?:TG|GG|SV|RC)?${D}{1,3})\\s*/\\s*((?:TG|GG|SV|RC)?${D}{1,3})(?!\\d)`, 'gu')
  for (const l of lines) {
    for (const m of l.text.matchAll(re)) {
      const prefix = /^(TG|GG|SV|RC)/.exec(m[1]!)?.[1] ?? ''
      const n = digits(m[1]!.slice(prefix.length))
      const t = digits(m[2]!.replace(/^(TG|GG|SV|RC)/, ''))
      if (!/^\d+$/.test(n) || !/^\d+$/.test(t) || Number(n) === 0) continue
      const hit = {
        number: prefix ? `${prefix}${n.padStart(2, '0')}` : String(Number(n)),
        total: String(Number(t)),
      }
      out.set(`${hit.number}/${hit.total}`, hit)
    }
  }
  return [...out.values()]
}

// nom lu : sans les PV (« Pikachu ex HP 200 » → « Pikachu ex »)
export function pkNameGuesses(lines: OcrLine[]): string[] {
  return nameCandidates(lines, 4)
    .map((t) => t.replace(/\s*\bHP\s*\d+\s*$/i, '').replace(/^(basic|stage\s*\d)\s+/i, '').trim())
    .filter(Boolean)
}

type Found = Omit<Identified, 'firstEdition'>

interface PrintHit {
  card_id: string
  name: string
  set_id: string
  local_id: string
  set_official: number | null
  is_default: number
}

async function byCollector(lines: OcrLine[]): Promise<Found | null> {
  const hits = pkCollectorNumbers(lines)
  if (!hits.length) return null
  const db = (await useDatabase()).cards('pokemon')
  const names = pkNameGuesses(lines)
  for (const hit of hits) {
    const numeric = /^\d+$/.test(hit.number)
    const rows = await db.select<PrintHit[]>(
      `SELECT p.card_id, o.name, p.set_id, p.local_id, p.set_official, (o.default_print = p.card_id) AS is_default
       FROM pk_prints p JOIN pk_cards o ON o.root = p.root
       WHERE ${numeric ? 'CAST(p.local_id AS INTEGER) = ? AND p.local_id GLOB \'[0-9]*\'' : 'upper(p.local_id) = ?'}
         AND p.set_official = ?`,
      [numeric ? Number(hit.number) : hit.number.toUpperCase(), Number(hit.total)]
    )
    if (!rows.length) continue
    const scored = rows
      .map((r) => ({ r, score: Math.max(0, ...names.map((n) => nameSimilarity(n, r.name))) }))
      .sort((a, b) => b.score - a.score || b.r.is_default - a.r.is_default)
    const best = scored[0]!
    // plusieurs extensions ont la même taille : le nom doit ressembler
    if (rows.length > 1 && best.score < NAME_THRESHOLD) continue
    if (rows.length === 1 && names.length && best.score < 0.5) continue
    return {
      cardId: best.r.card_id,
      printingId: best.r.card_id,
      printingLabel: pkPrintCode(best.r.set_id, best.r.local_id, best.r.set_official),
      name: best.r.name,
      via: 'setcode',
      score: 1,
      language: null,
    }
  }
  return null
}

async function byName(lines: OcrLine[]): Promise<Found | null> {
  const db = (await useDatabase()).cards('pokemon')
  let best: Found | null = null
  for (const text of pkNameGuesses(lines)) {
    const words = text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)
    if (!words?.length) continue
    const match = `name : (${words.map((w) => `"${w}"*`).join(' OR ')})`
    const rows = await db.select<{ id: string; name: string }[]>(
      `SELECT o.default_print AS id, o.name FROM pk_cards_fts
       JOIN pk_cards o ON o.rowid = pk_cards_fts.rowid
       WHERE pk_cards_fts MATCH ? LIMIT 200`,
      [match]
    )
    for (const r of rows) {
      const score = nameSimilarity(text, r.name)
      if (score >= NAME_THRESHOLD && (!best || score > best.score))
        best = { cardId: r.id, printingId: null, printingLabel: null, name: r.name, via: 'name', score, language: null }
    }
  }
  return best
}

export async function identifyPokemon(lines: OcrLine[]): Promise<Identified | null> {
  const found = (await byCollector(lines)) ?? (await byName(lines))
  return found && { ...found, firstEdition: false }
}
