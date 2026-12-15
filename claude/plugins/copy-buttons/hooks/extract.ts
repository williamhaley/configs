export type Kind = 'code' | 'inline' | 'link'

export type Snip = { kind: Kind; text: string; label: string }

const MAX_LABEL = 28
const MAX_SNIPS = 20

const FENCE = /(^|\n)[ \t]*(`{3,}|~{3,})([^\n]*)\n([\s\S]*?)\n[ \t]*\2[ \t]*(?=\n|$)/g
const MD_LINK = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)/g
const BARE_URL = /https?:\/\/[^\s<>()`"'\]]+/g
const INLINE = /(`+)([^`\n]+?)\1/g

function short(s: string): string {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > MAX_LABEL ? one.slice(0, MAX_LABEL - 1) + '…' : one
}

function linkLabel(url: string): string {
  return short(url.replace(/^https?:\/\/(www\.)?/, ''))
}

type Found = { at: number; end: number; snip: Snip }

/** Every copyable piece with where it sits in the markdown, in reading order. */
function scan(markdown: string): Found[] {
  const found: Found[] = []
  const taken: [number, number][] = []
  const isTaken = (at: number) => taken.some(([a, b]) => at >= a && at < b)

  for (const m of markdown.matchAll(FENCE)) {
    const [whole, lead = '', , info = '', body = ''] = m
    const start = m.index + lead.length
    taken.push([start, m.index + whole.length])
    const lang = info.trim().split(/\s+/)[0] ?? ''
    const lines = body.split('\n')
    const head = lang || short(lines[0] ?? '') || 'code'
    found.push({
      at: start,
      end: m.index + whole.length,
      snip: {
        kind: 'code',
        text: body,
        label: lines.length > 1 ? `${head} (${lines.length} lines)` : short(body),
      },
    })
  }

  for (const m of markdown.matchAll(MD_LINK)) {
    if (isTaken(m.index)) continue
    const [whole, , url = ''] = m
    taken.push([m.index, m.index + whole.length])
    found.push({
      at: m.index,
      end: m.index + whole.length,
      snip: { kind: 'link', text: url, label: linkLabel(url) },
    })
  }

  for (const m of markdown.matchAll(INLINE)) {
    if (isTaken(m.index)) continue
    const [whole, , inner = ''] = m
    taken.push([m.index, m.index + whole.length])
    const text = inner.trim()
    if (!text) continue
    const isUrl = /^https?:\/\/\S+$/.test(text)
    found.push({
      at: m.index,
      end: m.index + whole.length,
      snip: isUrl
        ? { kind: 'link', text, label: linkLabel(text) }
        : { kind: 'inline', text, label: short(text) },
    })
  }

  for (const m of markdown.matchAll(BARE_URL)) {
    if (isTaken(m.index)) continue
    const url = m[0].replace(/[.,;:!?*_]+$/, '')
    found.push({
      at: m.index,
      end: m.index + url.length,
      snip: { kind: 'link', text: url, label: linkLabel(url) },
    })
  }

  return found.sort((a, b) => a.at - b.at)
}

/** Pulls the copyable pieces out of a reply's markdown, in reading order. */
export function extract(markdown: string): Snip[] {
  const seen = new Set<string>()
  return scan(markdown)
    .map(f => f.snip)
    .filter(s => (seen.has(s.text) ? false : (seen.add(s.text), true)))
    .slice(0, MAX_SNIPS)
}

/** Where an inline copy marker points: `${COPY_HREF}<n>` copies snip n (0-based). */
export const COPY_HREF = 'http://c/'

export type Part =
  | { kind: 'markdown'; text: string }
  | { kind: 'code'; lang: string; body: string; snip: number }

/**
 * The reply split into prose and fenced code blocks, in order. The prose has a
 * `⧉` link after every copyable piece, pointing at its snip by index; each
 * code block names its snip. A repeated piece points at one snip each time.
 */
export function annotate(markdown: string, icon = '⧉'): { parts: Part[]; snips: Snip[] } {
  const snips = extract(markdown)
  const index = new Map(snips.map((s, i) => [s.text, i]))
  const parts: Part[] = []
  let prose = ''
  let cursor = 0
  const flush = () => {
    if (prose.trim()) parts.push({ kind: 'markdown', text: prose.trim() })
    prose = ''
  }

  for (const f of scan(markdown)) {
    const i = index.get(f.snip.text)
    if (f.snip.kind === 'code') {
      prose += markdown.slice(cursor, f.at)
      flush()
      const info = /^[ \t]*(`{3,}|~{3,})([^\n]*)/.exec(markdown.slice(f.at))
      const lang = info?.[2]?.trim().split(/\s+/)[0] ?? ''
      // Past the cap there is no snip to copy; the block is drawn all the same.
      parts.push({ kind: 'code', lang, body: f.snip.text, snip: i ?? -1 })
    } else {
      prose += markdown.slice(cursor, f.end)
      if (i !== undefined) prose += ` [${icon}](${COPY_HREF}${i})`
    }
    cursor = f.end
  }
  prose += markdown.slice(cursor)
  flush()
  return { parts, snips }
}
