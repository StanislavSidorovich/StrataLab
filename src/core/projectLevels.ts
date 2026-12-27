// "How much is on you": the five levels of a step of a trigger project, from code to read to an empty editor. Every level ends in
// one text of code, which Check runs against the same cases: an answer is never compared with the reference. Pure, no React.
import type { CodeBlock, ProjectGap, ProjectStep, StepLesson } from '../data/triggerProject/types'
import { codeLines, notesOf } from './annotated'
import type { StepProgress } from './triggerProject'

export const LEVELS = ['see', 'tiles', 'type', 'lines', 'blank'] as const
export type Level = (typeof LEVELS)[number]

export const LEVEL_NAME: Record<Level, string> = { see: 'See', tiles: 'Tiles', type: 'Type', lines: 'Lines', blank: 'Blank' }
export const LEVEL_WHAT: Record<Level, string> = {
  see: 'Read the whole code, a note at every line. Press Check to see which cases it passes.',
  tiles: 'Fill the blanks with the tiles: drag one, or press a tile and then a blank. Some tiles are not needed.',
  type: 'More blanks and no tiles: type what is missing.',
  lines: 'Only the notes are left. Write the line of code under each note.',
  blank: 'The rule, the cases and an empty editor. All of the code is yours.',
}
export const levelNumber = (l: Level) => LEVELS.indexOf(l) + 1
export const levelDots = (l: Level) => '●'.repeat(levelNumber(l)) + '○'.repeat(LEVELS.length - levelNumber(l))

/** What is kept of one level: what the student wrote, the hints opened, whether its Check passed. */
export interface LevelWork {
  answers?: Record<string, string>
  /** per blank or line: how many hints are open */
  hints?: Record<string, number>
  done?: boolean
}

const own = (step: ProjectStep) => step.solution[step.solution.length - 1]

/** The levels a step has: notes give See and Lines, gaps give Tiles and Type. Without notes there is only the editor, as before. */
export function levelsOf(step: ProjectStep, lesson: StepLesson): Level[] {
  const noted = !!notesOf(own(step), lesson.solutionNotes)
  const gaps = lesson.gaps ?? []
  return LEVELS.filter((l) => (l === 'see' || l === 'lines' ? noted : l === 'tiles' ? gaps.some((g) => g.level === 'tiles') : l === 'type' ? gaps.length > 0 : true))
}

/**
 * The level a step opens on: the one picked before; else the empty editor for who has worked in it (a draft, or own code from
 * before there were levels) and for a step without blanks; else the first, See. Ready code put in by Start from here is no work
 * of one's own.
 */
export function openLevel(levels: readonly Level[], p: StepProgress | undefined, hasGaps: boolean): Level {
  if (p?.level && levels.includes(p.level)) return p.level
  const worked = p?.draft !== undefined || (!!p?.passed && !p.passed.level && p.passed.from !== 'given')
  return !hasGaps || worked ? 'blank' : levels[0]
}

/** What is wrong with the gaps of a step, for the reader of a project file. */
export function gapProblems(step: ProjectStep, gaps: readonly ProjectGap[]): string[] {
  const lines = own(step).split('\n')
  const out: string[] = []
  const taken = new Map<number, [number, number][]>()
  gaps.forEach((g, i) => {
    const say = (p: string) => out.push(`gaps[${i + 1}] ${p}`)
    if (g.level !== 'tiles' && g.level !== 'type') say('should have the level "tiles" or "type".')
    if (!Number.isInteger(g.line) || g.line < 1 || g.line > lines.length) return say(`points at line ${g.line}: the solution has ${lines.length} lines.`)
    const line = lines[g.line - 1]
    const times = line.split(g.text).length - 1
    if (times !== 1) return say(`"${g.text}" should be in line ${g.line} exactly once, it is there ${times} times.`)
    const from = line.indexOf(g.text)
    const to = from + g.text.length
    const before = taken.get(g.line) ?? []
    if (before.some(([a, b]) => from < b && a < to)) say(`"${g.text}" overlaps another gap of line ${g.line}.`)
    taken.set(g.line, [...before, [from, to]])
  })
  return out
}

/** What is wrong with the parts of a step's code: they lie inside it, in order, and do not overlap. */
export function blockProblems(step: ProjectStep, blocks: readonly CodeBlock[]): string[] {
  const lines = own(step).split('\n').length
  const out: string[] = []
  let last = 0
  blocks.forEach((b, i) => {
    if (b.from < 1 || b.to > lines || b.from > b.to) out.push(`blocks[${i + 1}] is lines ${b.from} to ${b.to}: the solution has lines 1 to ${lines}.`)
    else if (b.from <= last) out.push(`blocks[${i + 1}] starts at line ${b.from}, but the part before it ends at line ${last}.`)
    last = Math.max(last, b.to)
  })
  return out
}

/** What is wrong with the lines said to go on with the line above: the command they belong to has a note, and no part starts in it. */
export function continuationProblems(step: ProjectStep, lesson: Pick<StepLesson, 'continues' | 'solutionNotes' | 'blocks'>): string[] {
  const lines = own(step).split('\n')
  const cont = new Set(lesson.continues ?? [])
  const out: string[] = []
  for (const n of cont) {
    const say = (p: string) => out.push(`continues: line ${n} ${p}`)
    if (n < 2 || n > lines.length) say(`is outside the solution, which has lines 1 to ${lines.length}.`)
    else if (!lines[n - 1].trim() || !lines[n - 2].trim()) say('and the line above it should both hold code.')
    else if (!cont.has(n - 1) && !lesson.solutionNotes?.[n - 2]) say('goes on with a line that has no note.')
    else if (lesson.blocks?.some((b) => b.from === n)) say('cannot both go on and start a part.')
  }
  return out
}

/** One place to fill in: a gap in a line (Tiles, Type) or a whole line (Lines). `key` finds its answer again in an updated file. */
export interface Blank {
  key: string
  /** 1, 2, 3… as the page numbers them */
  n: number
  line: number
  text: string
  /** what belongs here, in words (the first hint; on Lines the note, which is always shown) */
  means: string | null
  decoys: string[]
  /** a field of several lines (Lines): the keys its lines had when each was a field of its own */
  parts?: string[]
}
export type Piece = { text: string } | { blank: Blank }
/** The code of a level, line by line; a line of Lines is one blank with its indent before it. */
export interface CodeLine {
  line: number
  note: string | null
  pieces: Piece[]
}

/** The code of Tiles, Type or Lines with its blanks. */
export function levelCode(step: ProjectStep, lesson: StepLesson, level: Level): CodeLine[] {
  const code = own(step)
  const notes = notesOf(code, lesson.solutionNotes)
  const gaps = (lesson.gaps ?? []).filter((g) => level === 'type' || g.level === 'tiles')
  let n = 0
  if (level === 'lines') return fieldsOf(code.split('\n'), notes, new Set(lesson.continues ?? []))
  return code.split('\n').map((text, i): CodeLine => {
    const line = i + 1
    const note = notes?.[i] ?? null
    const pieces: Piece[] = []
    let at = 0
    for (const g of gaps.filter((x) => x.line === line).sort((a, b) => text.indexOf(a.text) - text.indexOf(b.text))) {
      const from = text.indexOf(g.text)
      if (from > at) pieces.push({ text: text.slice(at, from) })
      pieces.push({ blank: { key: `${line}:${g.text}`, n: ++n, line, text: g.text, means: g.means, decoys: g.decoys ?? [] } })
      at = from + g.text.length
    }
    if (at < text.length || !pieces.length) pieces.push({ text: text.slice(at) })
    return { line, note, pieces }
  })
}

/** Lines: a field for every command that has a note, with the lines that go on with it. */
function fieldsOf(lines: string[], notes: (string | null)[] | null, cont: ReadonlySet<number>): CodeLine[] {
  const out: CodeLine[] = []
  let n = 0
  for (let i = 0; i < lines.length; i++) {
    const [line, text] = [i + 1, lines[i]]
    const note = notes?.[i] ?? null
    if (!note || !text.trim()) {
      out.push({ line, note, pieces: [{ text }] })
      continue
    }
    const indent = text.slice(0, text.length - text.trimStart().length)
    const bodies = [text.trim()]
    const parts = [`${line}:${bodies[0]}`]
    while (i + 1 < lines.length && cont.has(i + 2) && lines[i + 1].trim()) {
      const next = lines[++i]
      parts.push(`${i + 1}:${next.trim()}`)
      bodies.push(next.startsWith(indent) ? next.slice(indent.length).trimEnd() : next.trim())
    }
    const body = bodies.join('\n')
    const several = parts.length > 1
    out.push({ line, note, pieces: [{ text: indent }, { blank: { key: several ? `${line}-${i + 1}:${body}` : parts[0], n: ++n, line, text: body, means: null, decoys: [], ...(several ? { parts } : {}) } }] })
  }
  return out
}

export const blanksOf = (code: readonly CodeLine[]): Blank[] => code.flatMap((l) => l.pieces.flatMap((p) => ('blank' in p ? [p.blank] : [])))

/** A phone types curly quotes and hard spaces, which are no code. */
export const cleanAnswer = (s: string) => s.replace(/[\u2018\u2019\u201A\u02BC]/g, "'").replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n').trim()

/** The code the answers make, or the blanks still empty. */
export function assemble(code: readonly CodeLine[], answers: Record<string, string> | undefined): { code: string; missing: Blank[] } {
  const missing: Blank[] = []
  const text = code.map((l) => l.pieces.reduce((line, p) => {
    if (!('blank' in p)) return line + p.text
    const a = cleanAnswer(answers?.[p.blank.key] ?? '')
    if (!a) missing.push(p.blank)
    // a field of several lines (Lines) stands after its indent, so each of its lines gets that indent
    return line + (/^\s+$/.test(line) ? a.replace(/\n(?=.*\S)/g, `\n${line}`) : a)
  }, '')).join('\n')
  return { code: text, missing }
}

/** For each line of the assembled code (from 1), the number of the blank or field it belongs to, or null for a given line. */
export function fieldsAt(code: readonly CodeLine[], answers: Record<string, string> | undefined): (number | null)[] {
  const out: (number | null)[] = [null]
  for (const l of code) {
    const blank = l.pieces.find((p): p is { blank: Blank } => 'blank' in p)?.blank.n ?? null
    for (let i = assemble([l], answers).code.split('\n').length; i > 0; i--) out.push(blank)
  }
  return out
}

/** "Blank 2 is still empty" in words. */
export function missingText(missing: readonly Blank[], level: Level): string {
  const what = level === 'lines' ? 'Line' : 'Blank'
  const n = missing.map((b) => b.n)
  if (n.length === 1) return `${what} ${n[0]} is still empty.`
  return `${what}s ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]} are still empty.`
}

/** The tiles of a step: the pieces that belong in the blanks and the extra ones, in an order that says nothing. */
export function tilesOf(blanks: readonly Blank[]): string[] {
  const texts = blanks.map((b) => b.text)
  const extra = [...new Set(blanks.flatMap((b) => b.decoys))].filter((d) => !texts.includes(d))
  return [...texts, ...extra].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), 'en') || (a < b ? -1 : a > b ? 1 : 0))
}

/** Which tiles lie in the bank: a tile in a blank is not there. Two equal tiles are two. */
export function bankOf(tiles: readonly string[], blanks: readonly Blank[], answers: Record<string, string> | undefined): boolean[] {
  const used = blanks.map((b) => answers?.[b.key]).filter((a): a is string => !!a)
  return tiles.map((t) => {
    const at = used.indexOf(t)
    if (at < 0) return true
    used.splice(at, 1)
    return false
  })
}

/** The answers that still belong to this code: an updated file may have other blanks or other tiles. */
export function knownAnswers(blanks: readonly Blank[], answers: Record<string, string> | undefined, tiles?: readonly string[]): Record<string, string> {
  const left = tiles ? [...tiles] : null
  const out: Record<string, string> = {}
  for (const b of blanks) {
    // lines that were fields of their own: what was written in them is written in the one field they are now
    const before = b.parts?.map((k) => answers?.[k]).filter((x): x is string => !!x?.trim())
    const a = answers?.[b.key] ?? (before?.length ? before.join('\n') : undefined)
    if (a === undefined) continue
    if (left) {
      const at = left.indexOf(a)
      if (at < 0) continue
      left.splice(at, 1)
    }
    out[b.key] = a
  }
  return out
}

/**
 * The hints open per blank, with those of the lines a field was made of: the answer counts as seen when it was seen for all of
 * them, else one hint when any was.
 */
export function keptHints(blanks: readonly Blank[], hints: Record<string, number> | undefined): Record<string, number> {
  const out = { ...hints }
  for (const b of blanks) {
    if (!b.parts || out[b.key] !== undefined) continue
    const open = b.parts.map((k) => hints?.[k] ?? 0)
    // a line had no words of its own to give: two hints, the second the answer
    if (open.some(Boolean)) out[b.key] = open.every((o) => o >= 2) ? 2 : 1
  }
  return out
}

/** The first letter of every word, a dot for each letter after it: `INSERT INTO` is `I····· I···`. */
export const ghost = (s: string) => s.replace(/[A-Za-z]+/g, (w) => w[0] + '·'.repeat(w.length - 1))

/** The hints of a blank, one at a time: what belongs here, the first letters, the answer. The last one is always the answer. */
export function hintsFor(b: Blank): { kind: 'means' | 'ghost' | 'answer'; text: string }[] {
  return [...(b.means ? [{ kind: 'means' as const, text: b.means }] : []), { kind: 'ghost', text: ghost(b.text) }, { kind: 'answer', text: b.text }]
}

/** How many answers and other hints are open on a level. */
export function hintCount(blanks: readonly Blank[], hints: Record<string, number> | undefined): { answers: number; other: number } {
  let answers = 0
  let other = 0
  for (const b of blanks) {
    const open = Math.min(hints?.[b.key] ?? 0, hintsFor(b).length)
    const answer = open === hintsFor(b).length ? 1 : 0
    answers += answer
    other += open - answer
  }
  return { answers, other }
}

/** After a level is passed: the next one with at most one answer opened, else this one again. */
export function levelAdvice(levels: readonly Level[], level: Level, answersOpened: number): { level: Level; again: boolean } | null {
  if (answersOpened > 1) return { level, again: true }
  const next = levels[levels.indexOf(level) + 1]
  return next ? { level: next, again: false } : null
}

export const linesOf = (step: ProjectStep) => codeLines(own(step))

/** An answer as it is compared with the sample: case, spaces, line breaks, curly quotes and the text inside quotes do not count. */
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/'(?:[^']|'')*'/g, "''").toLowerCase().replace(/\s+/g, ' ').replace(/ ?([(),=<>+*;]) ?/g, '$1').trim()
  // `!=` is `<>`, and the two sides of `=` or `<>` may stand either way round
  .replace(/!=/g, '<>').replace(/(?<![\w.@<>!])([\w.@]+|'')(=|<>)([\w.@]+|'')(?![\w.@(+*])/g, (_, a: string, op: string, b: string) => (a < b ? a + op + b : b + op + a))

/**
 * The blanks whose answer is not the sample's, for "Show which answers differ". Only a pointer for someone who is stuck: Check alone
 * says right or wrong, and another wording may pass it. A semicolon left out at the end is not a difference, one added is.
 */
export function differing(blanks: readonly Blank[], answers: Record<string, string>): Blank[] {
  return blanks.filter((b) => {
    const want = plain(b.text)
    const got = plain(answers[b.key] ?? '')
    return got !== want && !(want.endsWith(';') && got === want.slice(0, -1))
  })
}
