// ============================================================
// Journal des changements d'une version (.github/release-notes.md, même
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
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ text: m[1], bold: true })
    else if (m[2] !== undefined) out.push({ text: m[2], code: true })
    else out.push({ text: m[3]!, href: m[4]! })
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out.filter((p) => p.text)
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
    const heading = /^#{2,4}\s+(.+)$/.exec(line.trim())
    if (heading) {
      flush()
      const title = heading[1]!.trim()
      current = { key: title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), title, items: [] }
      sections.push(current)
      continue
    }
    if (/^#\s/.test(line.trim())) continue // titre de la page (la release le donne)
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    if (bullet) {
      flush()
      if (!current) {
        current = { key: 'changes', title: 'Changes', items: [] }
        sections.push(current)
      }
      current.items.push(parseInline(bullet[1]!.trim()))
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
