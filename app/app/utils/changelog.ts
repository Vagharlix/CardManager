// ============================================================
// Journal des changements d'une version (docs/releases/X.Y.Z.md, même
// texte que la page de la release sur GitHub) : sections « ### Added »,
// « ### Changed », « ### Fixed »… et une ligne par changement. Lu ici en
// une structure simple (rendue par ChangelogView, sans HTML brut) :
// gras **x**, code `x`, liens [texte](https://…). Tout ce qui suit une
// ligne « --- » (instructions d'installation) est ignoré.
// ============================================================

export interface InlinePart {
  text: string
  bold?: boolean
  code?: boolean
  href?: string // http(s) seulement
}

export interface ChangelogSection {
  key: string // 'added', 'changed', 'fixed'…
  title: string // « Added »
  items: InlinePart[][]
}

export interface Changelog {
  intro: InlinePart[][] // paragraphes avant la 1re section
  sections: ChangelogSection[]
}

// texte d'une ligne → morceaux (gras, code, liens)
export function parseInline(text: string): InlinePart[] {
  const out: InlinePart[] = []
  let plain = ''
  let i = 0
  while (i < text.length) {
    const token = inlineToken(text, i)
    if (token) {
      if (plain) out.push({ text: plain })
      plain = ''
      out.push(token.part)
      i = token.end
    } else {
      plain += text[i]
      i++
    }
  }
  if (plain) out.push({ text: plain })
  return out
}

// morceau mis en forme qui commence en i : **gras**, `code` ou
// [texte](http(s)://…) ; null si le texte en i est ordinaire
function inlineToken(text: string, i: number): { part: InlinePart; end: number } | null {
  if (text.startsWith('**', i)) {
    const close = text.indexOf('*', i + 2)
    if (close > i + 2 && text[close + 1] === '*') {
      return { part: { text: text.slice(i + 2, close), bold: true }, end: close + 2 }
    }
  } else if (text[i] === '`') {
    const close = text.indexOf('`', i + 1)
    if (close > i + 1) return { part: { text: text.slice(i + 1, close), code: true }, end: close + 1 }
  } else if (text[i] === '[') {
    const close = text.indexOf(']', i + 1)
    if (close > i + 1 && text[close + 1] === '(') {
      const start = close + 2
      let end = start
      while (end < text.length && text[end] !== ')' && !/\s/.test(text[end]!)) end++
      const href = text.slice(start, end)
      if (text[end] === ')' && /^https?:\/\/./.test(href)) {
        return { part: { text: text.slice(i + 1, close), href }, end: end + 1 }
      }
    }
  }
  return null
}

export function parseChangelog(markdown: string): Changelog {
  const intro: InlinePart[][] = []
  const sections: ChangelogSection[] = []
  let current: ChangelogSection | null = null
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length && !current) intro.push(parseInline(paragraph.join(' ')))
    paragraph = []
  }
  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (/^\s*-{3,}\s*$/.test(line)) break // instructions d'installation ensuite
    const heading = /^#{2,4}\s+(\S.*)$/.exec(line.trim())
    if (heading) {
      flush()
      const title = heading[1]!.trim()
      current = { key: title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), title, items: [] }
      sections.push(current)
      continue
    }
    if (/^#\s/.test(line.trim())) continue // titre de la page (la release le donne)
    const bullet = /^\s*[-*]\s/.exec(line)
    if (bullet) {
      flush()
      if (!current) {
        current = { key: 'changes', title: 'Changes', items: [] }
        sections.push(current)
      }
      current.items.push(parseInline(line.slice(bullet[0].length).trim()))
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    // suite d'une puce sur la ligne suivante (indentée)
    const last = current?.items[current.items.length - 1]
    if (current && last && /^\s+\S/.test(line)) last.push(...parseInline(` ${line.trim()}`))
    else paragraph.push(line.trim())
  }
  flush()
  return { intro, sections: sections.filter((s) => s.items.length) }
}
