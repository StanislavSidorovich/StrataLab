// The Business Intelligence theory import (`npm run bi:theory -- <file.md>`): one Markdown document becomes
// src/data/biShort/{theory.json, titles.json, sprint.json}. Only the shape changes; wording is never edited. Source notes
// (file and page), picture descriptions and every part but B and C stay out; "Read more" becomes topic and page only. Pure TypeScript; tests/bi.test.ts.
//
// The document (scripts/bi-sample-theory.md is a filled example):
//   ## Part B. Seven chapters
//   ## Chapter 1 (`ch1`): Title
//   *Reading time: 8 minutes*
//   ### Why it matters           a paragraph
//   ### Main ideas               "1. **Claim.** (source)", the text under it, "- *Everyday example:* …", "- *Picture (…):* …"
//   ### Extra tabs               "#### Tab 1: Title" or "#### Tab 1: Short label | Title", then paragraphs, lists, tables, ``` blocks
//   ### How to …                 one sentence, then numbered steps
//   ### Common mix-ups           a table: "**A** vs **B**" | "what A is; what B is" (or one name | one sentence)
//   ### Try it yourself          "#### Task 1: Title", the situation, then "1. Question?", "- A) …", "- **B) …** *(correct)*", "*Why: …*"
//   ### Quick reminder           "- **Concept:** one phrase"
//   ## Part C. Exam sprint       a table with Question | Answer | Chapter | Priority, and one with Signal | Concept | Chapter | Typical wrong answer
//
// Pictures are not in the document: scripts/bi-short-figures.py writes `ch1-idea1.svg` (idea 1 of chapter 1) and, to take the
// place of the first ``` block of a tab, `ch3-tab1.svg` (the second block: `ch3-tab1-2.svg`).
import { BI_CHAPTERS, textProblems } from './biImportShared'
import type { PickTask } from './shortPick'

export interface BiChapter {
  n: number
  title: string
  minutes: number
  /** our own HTML, as everything below that is not plain text */
  why: string
  ideas: string[]
  tabs: { id: string; label: string; title: string; html: string }[]
  howto: { title: string; html: string }
  mix: { a: string; x: string; b: string; y: string }[]
  /** `lead` is HTML here; question, options, answer and why are plain text */
  tasks: PickTask[]
  reminder: { term: string; is: string }[]
  /** "Topic 2, p. 9-17; Lab 3, p. 11": no file names; empty when the chapter names none */
  read: string
}

export interface BiSprintFile {
  facts: { id: string; tier: number; topic: string; session: number; title: string; check: string; answer: string }[]
  /** "If the question says": signal, concept, chapter, typical wrong answer (HTML) */
  signals: string[][]
}

export interface BiTheory {
  chapters: BiChapter[]
  sprint: BiSprintFile
  errors: string[]
  /** how the document differs from the planned size (BI_SIZE) */
  counts: string[]
  warnings: string[]
}

/** The planned size of the finished text. */
export const BI_SIZE = { ideas: [5, 6], tabs: [1, 2], mix: [4, 6], tasks: 2, parts: [3, 4], reminder: [8, 14], facts: 36, perTier: 12, signals: 20 }

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** `code`, **bold** and *italic* of one line; `<br>` stays a line break. */
export function inline(s: string): string {
  // code is set aside first, so that bold and italic may run across it
  const code: string[] = []
  return escapeHtml(s.replace(/`([^`]*)`/g, (_, c: string) => `\u0000${code.push(c) - 1}\u0000`))
    .replace(/&lt;br\s*\/?&gt;/g, '<br>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?![*\w])/g, '$1<i>$2</i>')
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${escapeHtml(code[Number(i)]).replace(/(\d{4})-(\d\d)-(\d\d)/g, '$1\u2011$2\u2011$3')}</code>`)
}
const plain = (s: string) => s.replace(/\*\*|`/g, '').replace(/^\*(.*)\*$/, '$1').trim()

/** Drops the note of where a sentence comes from: "(`t1-slides.txt`, p.6-7)". */
export const stripSources = (s: string) => s.replace(/\s*\((?:[^()]|\([^()]*\))*?\.txt(?:[^()]|\([^()]*\))*\)/g, '')

const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l)
const isRule = (l: string) => /^\s*\|[\s:|-]+\|\s*$/.test(l)
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))

function tablesOf(lines: readonly string[]): { head: string[]; rows: string[][] }[] {
  const out: { head: string[]; rows: string[][] }[] = []
  for (let i = 0; i < lines.length; i++) {
    if (!isRow(lines[i]) || !isRule(lines[i + 1] ?? '')) continue
    const head = cells(lines[i])
    const rows: string[][] = []
    for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]))
    i--
    out.push({ head, rows })
  }
  return out
}

/** a table that turns into cards on a phone (dmShort.css) */
export const scoresTable = (head: string[], rows: string[][]) =>
  `<table class="th-scores"><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${inline(first ?? '')}</th>${rest.map((c, i) => `<td data-h="${plain(head[i + 1] ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`

/** Paragraphs, lists, tables and ``` blocks. `fig` names the picture that may take a block's place. */
export function blocks(lines: readonly string[], fig?: string): string {
  let out = ''
  let codes = 0
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (!l.trim() || /^-{3,}$/.test(l.trim())) continue
    if (/^\s*```/.test(l)) {
      const block: string[] = []
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) block.push(lines[i])
      codes++
      out += `<pre class="bi-pre"${fig ? ` data-fig="${fig}${codes > 1 ? `-${codes}` : ''}"` : ''}>${escapeHtml(block.join('\n'))}</pre>`
    } else if (isRow(l) && isRule(lines[i + 1] ?? '')) {
      const head = cells(l)
      const rows: string[][] = []
      for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]))
      i--
      out += scoresTable(head, rows)
    } else if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const tag = /^\s*\d/.test(l) ? 'ol' : 'ul'
      const items: string[] = []
      for (; i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''))
      i--
      out += `<${tag}${tag === 'ol' ? ' class="th-steps"' : ''}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${tag}>`
    } else {
      const heading = /^#{4,6}\s+(.*)/.exec(l)
      out += heading ? `<h4>${inline(heading[1])}</h4>` : `<p>${inline(l.trim())}</p>`
    }
  }
  return out
}

/** The text under each heading of one level; lines before the first heading are left out. */
function split(lines: readonly string[], level: number): { head: string; body: string[] }[] {
  const at = new RegExp(`^#{${level}}\\s+(.*)`)
  const out: { head: string; body: string[] }[] = []
  let fenced = false
  for (const l of lines) {
    if (/^\s*```/.test(l)) fenced = !fenced
    const m = fenced ? null : at.exec(l)
    if (m) out.push({ head: m[1].trim(), body: [] })
    else out[out.length - 1]?.body.push(l)
  }
  return out
}

function ideasOf(lines: readonly string[], where: string, errors: string[]): string[] {
  const out: { claim: string; text: string[]; example: string; picture: boolean }[] = []
  for (const raw of lines) {
    const l = stripSources(raw).trim()
    const start = /^\d+\.\s+\*\*(.+?)\*\*\s*(.*)$/.exec(l)
    if (start) {
      out.push({ claim: start[1], text: start[2] ? [start[2]] : [], example: '', picture: false })
      continue
    }
    const idea = out[out.length - 1]
    if (!idea || !l) continue
    const example = /^-\s*\*Everyday example:?\*:?\s*(.*)$/i.exec(l)
    if (example) idea.example = example[1]
    else if (/^-\s*\*Picture\b/i.test(l)) idea.picture = true
    else idea.text.push(l)
  }
  out.forEach((x, i) => {
    if (!x.text.length) errors.push(`${where}, idea ${i + 1}: no text.`)
    if (!x.example) errors.push(`${where}, idea ${i + 1}: no everyday example.`)
    if (!x.picture) errors.push(`${where}, idea ${i + 1}: no picture description.`)
  })
  return out.map((x) => `<b>${inline(x.claim)}</b> ${inline(x.text.join(' '))}<span class="bi-eg">Example: ${inline(x.example)}</span>`)
}

function taskOf(head: string, body: readonly string[], id: string, errors: string[]): PickTask {
  const title = head.replace(/^Task\s*\d+\s*:\s*/i, '')
  const first = body.findIndex((l, i) => /^\d+\.\s/.test(l) && body.slice(i + 1, i + 3).some((x) => /^\s*-\s*(\*\*)?A\)/.test(x)))
  const lead = blocks(first < 0 ? body : body.slice(0, first))
  const parts: { text: string; options: string[]; right: string[]; why: string }[] = []
  for (const raw of first < 0 ? [] : body.slice(first)) {
    const l = raw.trim()
    const q = /^\d+\.\s+(.*)$/.exec(l)
    const option = /^-\s*(\*\*)?[A-D]\)\s*(.*)$/.exec(l)
    const why = /^\*?Why:\s*(.*?)\*?$/.exec(l)
    const part = parts[parts.length - 1]
    if (q) parts.push({ text: plain(q[1]), options: [], right: [], why: '' })
    else if (part && option) {
      const right = /\*\(correct\)\*|\(correct\)/i.test(l)
      const text = plain(option[2].replace(/\*?\(correct\)\*?/i, '').replace(/\*\*/g, ''))
      part.options.push(text)
      if (right) part.right.push(text)
    } else if (part && why) part.why = plain(why[1])
  }
  if (!lead) errors.push(`${id}: no situation.`)
  parts.forEach((p, i) => {
    const e = (m: string) => errors.push(`${id}, question ${i + 1}: ${m}`)
    if (p.options.length !== 4) e(`needs exactly 4 options (has ${p.options.length}).`)
    if (p.right.length !== 1) e(`needs exactly one option marked (correct) (has ${p.right.length}).`)
    if (new Set(p.options).size < p.options.length) e('two options have the same text.')
    if (!p.why) e('no "Why:" line.')
  })
  return { id, title, lead, parts: parts.map((p) => ({ text: p.text, options: p.options, answer: p.right[0] ?? '', why: p.why })) }
}

/** The place a course file stands for, never its name. A script, the course introduction and unknown files are left out. */
function placeOf(file: string): string {
  const deck = /^t([1-4])-(slides|notes)/.exec(file)
  if (deck) return `Topic ${deck[1]}${deck[2] === 'notes' ? ' notes' : ''}`
  if (file.startsWith('fabric-guide')) return 'Lab guide'
  if (file.startsWith('lab456')) return 'Labs 4 to 6'
  const lab = /^lab(\d)/.exec(file)
  return lab ? `Lab ${lab[1]}` : ''
}

/** "4-7", "9-27", "25" as the fewest ranges that cover them. */
function ranges(pages: readonly string[]): string[] {
  const out: [number, number][] = []
  for (const [from, to] of pages.map((p) => p.split('-').map(Number)).map(([a, b]): [number, number] => [a, b ?? a]).sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1]
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to)
    else out.push([from, to])
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`))
}

/** "Read more" lines (`t1-slides.txt`, p.4-7; …) as "Topic 1, p. 4-7; …", each place once with its pages together. */
export function whereToRead(lines: readonly string[]): string {
  const places = new Map<string, { unit: string; pages: string[] }>()
  for (const [, file, unit, numbers] of lines.join('\n').matchAll(/`([\w.-]+)\.txt`(?:,\s*(p\.|steps)\s*(\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*))?/g)) {
    const place = placeOf(file)
    if (!place) continue
    const found = places.get(place) ?? { unit: unit === 'steps' ? 'steps' : 'p.', pages: [] }
    found.pages.push(...(numbers?.split(/,\s*/) ?? []))
    places.set(place, found)
  }
  return [...places].map(([place, { unit, pages }]) => (pages.length ? `${place}, ${unit} ${ranges(pages).join(', ')}` : place)).join('; ')
}

const chapterNumber = (s: string) => Number(/ch([1-7])/.exec(s)?.[1] ?? /^\D*([1-7])\D*$/.exec(s)?.[1] ?? 0)

export function parseBiTheory(document: string, forbidden: readonly string[] = []): BiTheory {
  const lines = document.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n')
  const errors: string[] = []
  const counts: string[] = []
  const warnings: string[] = []
  const chapters: BiChapter[] = []
  const between = (what: string, n: number, [min, max]: number[]) => {
    if (n < min || n > max) counts.push(`${what}: ${n}, expected ${min === max ? min : `${min} to ${max}`}.`)
  }
  const sections = split(lines, 2)

  for (const s of sections) {
    const m = /^Chapter\s+(\d+)\s*(?:\(`?ch\d`?\))?\s*:\s*(.+)$/i.exec(s.head)
    if (!m) continue
    const n = Number(m[1])
    const where = `chapter ${n}`
    if (n < 1 || n > BI_CHAPTERS || chapters.some((c) => c.n === n)) {
      errors.push(`${where}: the number is out of range or used twice.`)
      continue
    }
    const title = plain(m[2])
    if (title.split(/\s+/).length > 5) warnings.push(`${where}: the title has more than 5 words.`)
    const minutes = Number(/Reading time:\s*(\d+)/i.exec(s.body.join('\n'))?.[1] ?? 0)
    if (!minutes) errors.push(`${where}: no "Reading time: N minutes".`)
    const parts = split(s.body, 3)
    const section = (name: RegExp) => {
      const found = parts.find((p) => name.test(p.head))
      if (!found) errors.push(`${where}: no section ${name.source.replace(/[\\^$]/g, '')}.`)
      return found ?? { head: '', body: [] as string[] }
    }
    const why = inline(stripSources(section(/^Why it matters/i).body.join(' ').replace(/(^|\s)-{3,}(\s|$)/g, ' ')).trim())
    if (!why) errors.push(`${where}: "Why it matters" is empty.`)
    const ideas = ideasOf(section(/^Main ideas/i).body, where, errors)
    between(`${where}, main ideas`, ideas.length, BI_SIZE.ideas)
    const tabs = split(section(/^Extra tabs/i).body, 4).map((t, k) => {
      const [a, b] = t.head.replace(/^Tab\s*\d+\s*:\s*/i, '').split(' | ')
      const label = plain(a)
      const full = plain(b ?? a)
      if (label.split(/\s+/).length > 3) warnings.push(`${where}, tab ${k + 1}: a long tab name; write "Tab ${k + 1}: Short label | Full title".`)
      return { id: `tab${k + 1}`, label, title: full, html: blocks(t.body.map(stripSources), `ch${n}-tab${k + 1}`) }
    })
    between(`${where}, extra tabs`, tabs.length, BI_SIZE.tabs)
    const how = section(/^How to/i)
    const howLines = how.body.filter((l) => l.trim() && !/^-{3,}$/.test(l.trim()))
    const steps = howLines.filter((l) => /^\s*\d+\.\s/.test(l))
    if (steps.length < 2) errors.push(`${where}: "How to" needs numbered steps.`)
    const mixRows = tablesOf(section(/^Common mix-ups/i).body)[0]?.rows ?? []
    const mix = mixRows.map((r) => {
      const [a, b] = plain(r[0] ?? '').split(/\s+vs\.?\s+/i)
      // a row about one thing has no "vs": its text stays one sentence
      const halves = b ? (r[1] ?? '').split(/;\s+/) : []
      const sentence = (x: string) => inline(x.replace(/^[a-z]/, (c) => c.toUpperCase()))
      return { a: a ?? '', b: b ?? '', x: halves.length === 2 ? sentence(`${halves[0].replace(/\.$/, '')}.`) : sentence(r[1] ?? ''), y: halves.length === 2 ? sentence(halves[1]) : '' }
    })
    mix.forEach((x, i) => {
      if (!x.a || !x.x) errors.push(`${where}, mix-up ${i + 1}: needs a pair (or one name) and what it is.`)
    })
    between(`${where}, mix-ups`, mix.length, BI_SIZE.mix)
    const tasks = split(section(/^Try it/i).body, 4).map((t, k) => taskOf(t.head, t.body.map(stripSources), `bi-try-${n}-${k + 1}`, errors))
    if (!tasks.length) errors.push(`${where}: no task in "Try it".`)
    between(`${where}, tasks`, tasks.length, [BI_SIZE.tasks, BI_SIZE.tasks])
    tasks.forEach((t) => between(`${t.id}, questions`, t.parts.length, BI_SIZE.parts))
    const reminder = section(/^Quick reminder/i)
      .body.map((l) => /^\s*-\s*\*\*(.+?):?\*\*:?\s*(.+)$/.exec(stripSources(l)))
      .filter((x) => !!x)
      .map((x) => ({ term: inline(x[1]), is: inline(x[2]) }))
    between(`${where}, reminder`, reminder.length, BI_SIZE.reminder)
    const read = whereToRead(parts.find((p) => /^Read more/i.test(p.head))?.body ?? [])
    chapters.push({ n, title, minutes, why, ideas, tabs, howto: { title: plain(how.head), html: blocks(howLines.map(stripSources)) }, mix, tasks, reminder, read })
  }
  chapters.sort((a, b) => a.n - b.n)
  for (let n = 1; n <= BI_CHAPTERS; n++) if (!chapters.some((c) => c.n === n)) errors.push(`chapter ${n}: missing.`)

  const sprint: BiSprintFile = { facts: [], signals: [] }
  const c = sections.find((s) => /^Part C\b/i.test(s.head))
  const tables = c ? tablesOf(c.body) : []
  const col = (head: string[], name: RegExp) => head.findIndex((h) => name.test(plain(h)))
  for (const t of tables) {
    const [question, answer, chapter, priority] = [/^question/i, /^answer/i, /^chapter/i, /^priority/i].map((r) => col(t.head, r))
    const signal = col(t.head, /^signal|if the question says/i)
    if (question >= 0 && answer >= 0 && chapter >= 0 && priority >= 0) {
      t.rows.forEach((r, i) => {
        const id = `bi-s-${i + 1}`
        const n = chapterNumber(r[chapter] ?? '')
        const tier = Number(/[123]/.exec(r[priority] ?? '')?.[0] ?? 0)
        if (!n || !tier || !plain(r[question] ?? '') || !plain(r[answer] ?? '')) return void errors.push(`${id}: a card needs a question, an answer, a chapter and a priority 1 to 3.`)
        if (plain(r[answer]).split(/\s+/).length > 15) warnings.push(`${id}: the answer has more than 15 words.`)
        sprint.facts.push({ id, tier, topic: `ch${n}`, session: n, title: chapters.find((x) => x.n === n)?.title ?? `Chapter ${n}`, check: plain(r[question]), answer: plain(r[answer]) })
      })
    } else if (signal >= 0 && chapter >= 0) {
      sprint.signals = t.rows.map((r) => r.map((x, i) => (i === chapter ? String(chapterNumber(x) || plain(x)) : inline(x))))
    }
  }
  between('sprint cards', sprint.facts.length, [BI_SIZE.facts, BI_SIZE.facts])
  for (const tier of [1, 2, 3]) between(`sprint cards of priority ${tier}`, sprint.facts.filter((f) => f.tier === tier).length, [BI_SIZE.perTier, BI_SIZE.perTier])
  between('"If the question says" rows', sprint.signals.length, [BI_SIZE.signals, BI_SIZE.signals])

  // "Where to read" is built here and holds page numbers on purpose
  for (const ch of chapters) errors.push(...textProblems(`chapter ${ch.n}`, { ...ch, read: '' }, forbidden))
  errors.push(...textProblems('sprint', sprint, forbidden))
  return { chapters, sprint, errors, counts, warnings }
}
