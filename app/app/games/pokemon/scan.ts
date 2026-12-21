import { useDatabase } from '~/composables/useDatabase'
import { latinNameCandidates, nameCandidates, nameSimilarity, type OcrLine } from '~/services/scan/text'
import { NAME_THRESHOLD, type Identified } from '~/services/scan/types'
import { scriptOfText } from '~/services/scan/scripts'
import { chineseVariantOf } from '~/services/scan/language'
import { pkPrintCode } from '~/games/pokemon/card'
import { ASIA_PREFIX, isAsianId, pkCopyLanguage } from '~/games/pokemon/import'

// ============================================================
// SCAN POKÉMON — identification à partir du texte OCR, toutes langues :
//   1. bas de carte : numéro / nombre de cartes de l'extension (« 025/165 »,
//      « 4/102 » ; « TG05/TG30 » des galeries) et, sur les cartes
//      asiatiques, le code d'extension imprimé (« J M4 030/083 C »). Le
//      numéro et la taille de l'extension désignent peu d'impressions
//      (internationales et asiatiques) : le code lu, le nom lu (dans sa
//      langue : « Bulbizarre », « エモンガ ») et l'écriture du texte
//      départagent → l'impression exacte ;
//   2. sinon le nom (en haut, souvent suivi des PV : « Pikachu ex HP 200 »),
//      dans toutes les langues connues (pk_names) → carte logique, montrée
//      avec son impression par défaut.
// Langue de l'exemplaire : écriture du texte (kana → ja, hangul → ko,
// idéogrammes → chinois simplifié / traditionnel), langue du nom reconnu,
// sinon celle du catalogue de l'impression.
// L'OCR confond O/0, I/1, S/5, B/8 dans les chiffres.
// ============================================================

interface PkCollectorHit {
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

// codes d'extension imprimés (« M4 », « SV4a », « S11 ») présents dans le
// texte, parmi ceux que la base connaît (minuscules)
function pkSetCodesIn(lines: OcrLine[], known: Set<string>): Set<string> {
  const out = new Set<string>()
  for (const l of lines)
    for (const m of l.text.matchAll(/(?<![\p{L}\d])([A-Za-z]{1,3}\d{1,2}[A-Za-z+]{0,2})(?![\p{L}\d])/gu)) {
      const code = m[1]!.toLowerCase()
      if (known.has(code)) out.add(code)
    }
  return out
}

// nom sans les PV ni le stade (« Basic Pikachu ex HP 200 » → « Pikachu ex »)
function cleanName(t: string): string {
  const end = t.trimEnd()
  const hp = /\bHP\s*\d+$/i.exec(end)
  const name = hp ? end.slice(0, hp.index).trimEnd() : t
  return name.replace(/^(basic|stage\s*\d)\s+/i, '').trim()
}

// nom lu : sans les PV (« Pikachu ex HP 200 » → « Pikachu ex », « エモンガ HP70 »)
export function pkNameGuesses(lines: OcrLine[]): string[] {
  return nameCandidates(lines, 4)
    .map(cleanName)
    .filter(Boolean)
}

const CJK = /[぀-ヿㇰ-ㇿ一-鿿가-힯]/

// noms lus dans une écriture : latine (cartes internationales, indonésiennes)
// ou asiatique (japonais, chinois, coréen)
function namesRead(lines: OcrLine[]) {
  const all = pkNameGuesses(lines)
  return {
    latin: latinNameCandidates(lines, 4).map(cleanName).filter(Boolean),
    cjk: all.filter((n) => CJK.test(n)),
  }
}

// langue d'un exemplaire d'après l'écriture du texte lu ; chinois simplifié
// ou traditionnel : caractères qui diffèrent, sinon la langue du nom reconnu
function scriptLanguage(text: string, nameLang: string | null): string | null {
  switch (scriptOfText(text)) {
    case 'japanese':
      return 'ja'
    case 'korean':
      return 'ko'
    case 'chinese':
      return chineseVariantOf(text) ?? (nameLang === 'zh-tw' ? 'zh-tw' : 'zh')
    default:
      return null
  }
}

type Found = Omit<Identified, 'firstEdition'>

interface PrintHit {
  card_id: string
  name: string
  set_id: string
  set_code: string | null
  local_id: string
  set_official: number | null
  lang: string
  is_default: number
}

// codes d'extension asiatiques connus : relus au plus toutes les minutes
let codesCache: { at: number; value: Promise<Set<string>> } | null = null
async function knownCodes(): Promise<Set<string>> {
  if (codesCache && Date.now() - codesCache.at < 60_000) return codesCache.value
  const value = (async () => {
    const db = (await useDatabase()).cards('pokemon')
    const rows = await db.select<{ code: string }[]>(
      `SELECT DISTINCT lower(set_code) AS code FROM pk_prints WHERE set_code IS NOT NULL`
    )
    return new Set(rows.map((r) => r.code))
  })()
  codesCache = { at: Date.now(), value }
  value.catch(() => (codesCache = null))
  return value
}

// tests : oublie le cache (nouvelle base)
export function resetPokemonScanCache(): void {
  codesCache = null
}

// noms connus d'impressions (toutes langues) : id → [langue, nom]
async function namesOf(ids: string[]): Promise<Map<string, [string, string][]>> {
  const out = new Map<string, [string, string][]>()
  if (!ids.length) return out
  const db = (await useDatabase()).cards('pokemon')
  const rows = await db.select<{ card_id: string; lang: string; name: string }[]>(
    `SELECT card_id, lang, name FROM pk_names WHERE card_id IN (${ids.map(() => '?').join(', ')})`,
    ids
  )
  for (const r of rows) out.set(r.card_id, [...(out.get(r.card_id) ?? []), [r.lang, r.name]])
  return out
}

function bestName(read: string[], known: [string, string][]): { score: number; lang: string | null } {
  let best = { score: 0, lang: null as string | null }
  for (const n of read)
    for (const [lang, name] of known) {
      const score = nameSimilarity(n, name)
      if (score > best.score) best = { score, lang }
    }
  return best
}

async function byCollector(lines: OcrLine[]): Promise<Found | null> {
  const hits = pkCollectorNumbers(lines)
  if (!hits.length) return null
  const db = (await useDatabase()).cards('pokemon')
  const text = lines.map((l) => l.text).join(' ')
  const cjkText = CJK.test(text)
  const read = namesRead(lines)
  const codes = pkSetCodesIn(lines, await knownCodes())
  for (const hit of hits) {
    const numeric = /^\d+$/.test(hit.number)
    const rows = await db.select<PrintHit[]>(
      `SELECT p.card_id, o.name, p.set_id, p.set_code, p.local_id, p.set_official, p.lang,
              (o.default_print = p.card_id) AS is_default
       FROM pk_prints p JOIN pk_cards o ON o.root = p.root
       WHERE ${numeric ? 'CAST(p.local_id AS INTEGER) = ? AND p.local_id GLOB \'[0-9]*\'' : 'upper(p.local_id) = ?'}
         AND p.set_official = ?`,
      [numeric ? Number(hit.number) : hit.number.toUpperCase(), Number(hit.total)]
    )
    if (!rows.length) continue
    const known = await namesOf(rows.map((r) => r.card_id))
    const scored = rows.map((r) => {
      const asian = isAsianId(r.card_id)
      // noms à comparer dans l'écriture de l'impression : un nom japonais
      // lu ne dit rien d'une carte anglaise, et inversement
      const relevant = asian ? (r.lang === 'id' ? read.latin : r.lang === 'th' ? [] : read.cjk) : read.latin
      const names = bestName(relevant, [[asian ? r.lang : 'en', r.name], ...(known.get(r.card_id) ?? [])])
      const codeMatch = !!r.set_code && codes.has(r.set_code.toLowerCase())
      const scriptFit = asian ? (cjkText ? 1 : 0) : cjkText ? -1 : 0.5
      return {
        r,
        asian,
        relevant,
        names,
        codeMatch,
        score: (codeMatch ? 4 : 0) + names.score * 2 + scriptFit + (r.is_default ? 0.25 : 0),
      }
    })
    scored.sort((a, b) => b.score - a.score)
    const best = scored[0]!
    // même édition que le texte lu (asiatique si caractères asiatiques)
    const sameEdition = scored.filter((s) => s.asian === cjkText)
    const accepted =
      best.codeMatch ||
      best.names.score >= NAME_THRESHOLD ||
      // une seule impression : rien ne la contredit (aucun nom lu dans son écriture)
      (rows.length === 1 && (!best.relevant.length || best.names.score >= 0.5) && !(cjkText && !best.asian)) ||
      // une seule impression de l'édition du texte (carte japonaise, etc.)
      (cjkText && sameEdition.length === 1 && sameEdition[0] === best)
    if (!accepted) continue
    const r = best.r
    const language = best.asian
      ? (scriptLanguage(text, best.names.lang) ??
        (best.names.lang ? pkCopyLanguage(best.names.lang) : pkCopyLanguage(r.lang)))
      : best.names.lang && best.names.lang !== 'en' && best.names.score >= NAME_THRESHOLD
        ? best.names.lang
        : null
    return {
      cardId: r.card_id,
      printingId: r.card_id,
      printingLabel: pkPrintCode(r.set_code ?? r.set_id, r.local_id, r.set_official),
      name: r.name,
      via: 'setcode',
      score: 1,
      language,
    }
  }
  return null
}

// mots d'une recherche FTS : latins (mots), asiatiques (début du nom : une
// erreur de lecture plus loin ne fait pas tout rater)
function ftsTerms(text: string): string | null {
  if (CJK.test(text)) {
    const head = [...text.replace(/\s+/g, '')].slice(0, 2).join('')
    return head ? `"${head}"*` : null
  }
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)
  return words?.length ? words.map((w) => `"${w}"*`).join(' OR ') : null
}

async function byName(lines: OcrLine[]): Promise<Found | null> {
  const db = (await useDatabase()).cards('pokemon')
  const text = lines.map((l) => l.text).join(' ')
  let best: (Found & { asian: boolean; nameLang: string | null }) | null = null
  for (const guess of pkNameGuesses(lines)) {
    const terms = ftsTerms(guess)
    if (!terms) continue
    // nom anglais (carte logique) ou nom dans une autre langue (impression)
    const rows = await db.select<{ id: string; name: string; shown: string; lang: string }[]>(
      `SELECT o.default_print AS id, o.name, o.name AS shown, 'en' AS lang FROM pk_cards_fts
         JOIN pk_cards o ON o.rowid = pk_cards_fts.rowid
         WHERE pk_cards_fts MATCH ? LIMIT 200`,
      [`name : (${terms})`]
    )
    const translated = await db.select<{ id: string; name: string; shown: string; lang: string }[]>(
      `SELECT o.default_print AS id, n.name, o.name AS shown, n.lang FROM pk_names_fts
         JOIN pk_names n ON n.rowid = pk_names_fts.rowid
         JOIN pk_prints p ON p.card_id = n.card_id
         JOIN pk_cards o ON o.root = p.root
         WHERE pk_names_fts MATCH ? LIMIT 300`,
      [`name : (${terms})`]
    )
    for (const r of [...rows, ...translated]) {
      const score = nameSimilarity(guess, r.name)
      if (score >= NAME_THRESHOLD && (!best || score > best.score))
        best = {
          cardId: r.id,
          printingId: null,
          printingLabel: null,
          name: r.shown,
          via: 'name',
          score,
          language: null,
          asian: isAsianId(r.id),
          nameLang: r.lang,
        }
    }
  }
  if (!best) return null
  const { asian, nameLang, ...found } = best
  found.language = asian
    ? (scriptLanguage(text, nameLang) ?? (nameLang ? pkCopyLanguage(nameLang) : null))
    : nameLang && nameLang !== 'en'
      ? nameLang
      : null
  return found
}

export async function identifyPokemon(lines: OcrLine[]): Promise<Identified | null> {
  const found = (await byCollector(lines)) ?? (await byName(lines))
  return found && { ...found, firstEdition: false }
}

// carte asiatique lue alors que leur catalogue n'est pas installé : le scan
// propose de le télécharger (cf. GameModule.scanHint)
export async function pokemonScanHint(lines: OcrLine[]): Promise<{ edition: string } | null> {
  const text = lines.map((l) => l.text).join(' ')
  if (!scriptOfText(text)) return null
  const db = (await useDatabase()).cards('pokemon')
  const rows = await db.select<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM (SELECT 1 FROM pk_prints WHERE card_id LIKE '${ASIA_PREFIX}%' LIMIT 1)`
  )
  return (rows[0]?.n ?? 0) > 0 ? null : { edition: 'asia' }
}
