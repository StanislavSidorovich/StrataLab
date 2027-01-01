// The Business Intelligence open questions (`npm run bi:open -- <file>`): a source file becomes
// src/data/examBanks/bi-open.bank.json. Only the shape changes, never the wording (`source.doubts` does not ship either); `sourceRef` of the source is a note for
// the authors and does not ship ("Chapter N" instead). Pure TypeScript; tests/biExamFormat.test.ts.
//
// Source: { "questions": [{ id: "bi-open-001", part: "lecture"|"practice", chapter: 1..7, topic (an id of bi.bank.json),
//                           kind: "essay", level: "basic"|"core"|"exam"|"exam+", stem, modelAnswer, modelCode?,
//                           rubric: 4 to 6 lines, why?, source: "own", sourceRef }], "doubts"?: [...] }
// Lecture questions are on chapters 1 to 4, practical ones on chapters 5 to 7.
import { chapterNo } from './biBankImport'
import { textProblems } from './biImportShared'
import type { BankQuestion, ExamBank, QuestionLevel } from './examBank'

export interface BiOpenSourceQuestion {
  id: string
  part: string
  chapter: string | number
  topic: string
  kind: string
  level: string
  stem: string
  modelAnswer: string
  modelCode?: string
  rubric: string[]
  why?: string
  source: string
  sourceRef?: string
}

export interface BiOpenSource {
  questions: BiOpenSourceQuestion[]
  doubts?: unknown[]
}

/** Names of the course's own material that never go on a public page, whatever the list outside the repo says. */
export const BI_OPEN_NEVER = ['IMSALES']

const CHAPTERS: Record<string, readonly number[]> = { lecture: [1, 2, 3, 4], practice: [5, 6, 7] }
const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** Everything wrong with a source, at once; empty when it can be imported. `topics`: the ids of bi.bank.json. */
export function biOpenErrors(source: BiOpenSource, topics: ReadonlySet<string>, forbidden: readonly string[] = []): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  source.questions.forEach((q, i) => {
    if (!q || !text(q.id)) return void errors.push(`questions[${i}]: no id.`)
    const e = (m: string) => errors.push(`${q.id}: ${m}`)
    if (!/^bi-open-\d{3}$/.test(q.id)) e('the id must be bi-open-NNN.')
    if (ids.has(q.id)) e('duplicate question id.')
    ids.add(q.id)
    const chapters = Object.hasOwn(CHAPTERS, q.part) ? CHAPTERS[q.part] : null
    if (!chapters) e('part must be lecture or practice.')
    else if (!chapters.includes(chapterNo(q.chapter))) e(`a ${q.part} question is on chapter ${chapters.join(', ')}.`)
    if (!topics.has(q.topic)) e(`unknown topic "${String(q.topic)}": use one of bi.bank.json.`)
    if (q.kind !== 'essay') e('kind must be essay.')
    if (!['basic', 'core', 'exam', 'exam+'].includes(q.level)) e('level must be basic, core or exam+.')
    if (!text(q.stem)) e('no stem.')
    if (!text(q.modelAnswer)) e('no modelAnswer.')
    if (!Array.isArray(q.rubric) || q.rubric.length < 4 || q.rubric.length > 6 || !q.rubric.every(text)) e('a rubric of 4 to 6 lines.')
    if (q.source !== 'own') e('source must be "own" (the bank is public).')
    errors.push(...textProblems(q.id, [q.stem, q.modelAnswer, q.modelCode, q.rubric, q.why], [...BI_OPEN_NEVER, ...forbidden]))
  })
  return errors
}

/**
 * The open bank of a source; throws with every problem listed. It carries every topic of bi.bank.json in that file's order:
 * the files of a course are merged by name and this one comes first, so the merged topics stay as they were.
 */
export function toBiOpenBank(source: BiOpenSource, bi: ExamBank, forbidden: readonly string[] = []): ExamBank {
  const errors = biOpenErrors(source, new Set(bi.topics.map((t) => t.id)), forbidden)
  if (errors.length) throw new Error(errors.join('\n'))
  const questions: BankQuestion[] = source.questions.map((q) => {
    const n = chapterNo(q.chapter)
    return {
      id: q.id,
      topic: q.topic,
      lesson: n,
      part: q.part as 'lecture' | 'practice',
      kind: 'essay',
      level: (q.level === 'exam+' ? 'exam' : q.level) as QuestionLevel,
      // as written: the page shows its tables and code where they stand (src/core/stemBlocks.ts)
      stem: q.stem,
      modelAnswer: q.modelAnswer,
      ...(text(q.modelCode) && { modelCode: q.modelCode }),
      rubric: q.rubric,
      ...(text(q.why) && { why: q.why }),
      source: q.source,
      sourceRef: `Chapter ${n}`,
    }
  })
  return { format: 'quaera-exam-bank', version: 1, course: 'bi', title: bi.title, topics: bi.topics, questions, exams: [] }
}
