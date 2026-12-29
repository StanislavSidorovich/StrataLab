// The BPM bank import (`npm run bpm:bank -- <file>`): a source file of questions becomes src/data/examBanks/bpm.bank.json,
// with a report of what a person should look at. Pure TypeScript. The import changes only the shape and the source
// references; wording is never edited. A question that must not be drawn is named in HELD with its reason.
import type { BankQuestion, BankTopic, ExamBank } from './examBank'
import { rightPositions } from './examBank'

/** Questions kept in the file but never drawn into a paper (`mock: false`) until someone rewrites them. */
export const HELD: Record<string, string> = {
  'bpm-04-012': 'an option says "(fake rule)" and so gives the answer away',
  'bpm-06-020': 'the right option says most exponential times fall near the mean; they do not (about 63% are below it)',
}

export interface SourceTopic {
  id: string
  title: string
  chapter: number
}

export type SourceQuestion = Omit<BankQuestion, 'lesson'> & { chapter: number; check?: string }

export interface BankSource {
  topics: SourceTopic[]
  questions: SourceQuestion[]
}

export function parseBpmSource(text: string): BankSource {
  const body = text.replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  if (!body) throw new Error('The source file is empty.')
  const raw = JSON.parse(body) as BankSource
  if (!Array.isArray(raw?.topics) || !Array.isArray(raw?.questions)) throw new Error('The source needs "topics" and "questions" lists.')
  return raw
}

/** "slides-ch6.txt, p. 23; exercises-ch6-solutions.txt, p. 2" → "Chapter 6, p. 23". Exercise solutions are left out. */
export function publicRef(ref: string): string {
  return ref
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith('exercises-'))
    .map((part) =>
      part
        .replace(/^slides-ch(\d+)-practical\.txt/, 'Chapter $1 practical')
        .replace(/^slides-ch(\d+)\.txt/, 'Chapter $1')
        .replace(/^ch(\d+)-simulation\.txt/, 'Chapter $1 simulation')
        .replace(/^reading-hammer-1990\.txt/, 'Hammer (1990)'),
    )
    .join('; ')
}

export function toBpmBank(source: BankSource): ExamBank {
  const topics: BankTopic[] = source.topics.map((t) => ({ id: t.id, title: t.title, part: `ch${t.chapter}`, lesson: t.chapter }))
  const questions = source.questions.map((q) => {
    const { chapter, ...rest } = q
    return { ...rest, lesson: chapter, sourceRef: publicRef(q.sourceRef ?? ''), ...(HELD[q.id] ? { mock: false as const } : {}) }
  })
  return { format: 'quaera-exam-bank', version: 1, course: 'bpm', title: 'BPM (unofficial student questions)', topics, questions, exams: [] }
}

/** A `check` expression is arithmetic only; anything else is refused, never run. */
export function checkValue(expr: string): number | null {
  if (!/^[0-9+\-*/(). ]+$/.test(expr)) return null
  try {
    const v = Function(`"use strict"; return (${expr})`)() as unknown
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  } catch {
    return null
  }
}

/** Does the text show this value, rounded as the text rounds it? */
export function showsValue(text: string, value: number): boolean {
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0].replace(/,(?=\d{3}(?!\d))/g, '').replace(/,$/, '')
    const shown = Number(raw)
    const decimals = raw.split('.')[1]?.length ?? 0
    const tol = 0.5 * 10 ** -decimals + 1e-9
    const percent = text.slice((m.index ?? 0) + m[0].length).trimStart().startsWith('%')
    if (Math.abs(shown - value) <= tol || (percent && Math.abs(shown - value * 100) <= tol)) return true
  }
  return false
}

export interface BpmReport {
  checked: number
  /** ids whose `check` does not give the right option's number, or cannot be read */
  failed: string[]
  /** calc questions with no `check` */
  unchecked: string[]
  /** ids where a wrong option shows the same value */
  twins: string[]
  positions: number[]
  longestRight: { count: number; of: number }
  levels: Record<string, number>
  chapters: Record<string, number>
  duplicateStems: string[]
  /** ids whose wording points at the course ("the slides", "in class"): odd in a public bank */
  courseWording: string[]
  longDashes: string[]
  held: string[]
}

export function reportBpm(bank: ExamBank): BpmReport {
  const out: BpmReport = { checked: 0, failed: [], unchecked: [], twins: [], positions: [], longestRight: { count: 0, of: 0 }, levels: {}, chapters: {}, duplicateStems: [], courseWording: [], longDashes: [], held: [] }
  const stems = new Map<string, string>()
  for (const q of bank.questions as (BankQuestion & { check?: string })[]) {
    const options = q.options ?? []
    const right = options.findIndex((o) => o.right)
    if (q.check !== undefined) {
      out.checked++
      const v = checkValue(q.check)
      if (v === null || right < 0 || !showsValue(options[right].text, v)) out.failed.push(q.id)
      else if (options.some((o, i) => i !== right && showsValue(o.text, v))) out.twins.push(q.id)
    } else if (q.calc) out.unchecked.push(q.id)
    if (q.kind === 'mcq' && right >= 0) {
      const lens = options.map((o) => o.text.length)
      out.longestRight.of++
      if (lens[right] === Math.max(...lens) && lens.filter((l) => l === lens[right]).length === 1) out.longestRight.count++
    }
    out.levels[q.level] = (out.levels[q.level] ?? 0) + 1
    const ch = `ch${q.lesson}`
    out.chapters[ch] = (out.chapters[ch] ?? 0) + 1
    const stem = q.stem.toLowerCase().replace(/\W+/g, ' ').trim()
    if (stems.has(stem)) out.duplicateStems.push(`${stems.get(stem)} = ${q.id}`)
    else stems.set(stem, q.id)
    const all = JSON.stringify(q)
    if (/\bthe slides\b|\bslides (say|give|warn|state)\b|\bin class\b/i.test(all)) out.courseWording.push(q.id)
    if (all.includes('\u2014')) out.longDashes.push(q.id)
    if (q.mock === false) out.held.push(q.id)
  }
  out.positions = rightPositions(bank.questions)
  return out
}
