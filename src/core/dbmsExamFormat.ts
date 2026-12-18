// The DBMS exam as the professor confirmed it for January 2027: 10 multiple-choice questions (10 of 20 points) and 3 open
// questions (10 of 20 points), about 90 minutes, on SQL Server. The paper is the exam `dbms-exam-format` of
// `dbms-open.bank.json` (2 pick-one on modelling, 8 on SQL, 3 open questions one from each lecture group); Lab does not
// grade the open answers: the learner compares with the model answer and rubric and gives the points to themself.
// Pure TypeScript; the page is src/ui/MockExam.tsx, the start card src/ui/MockStart.tsx.
import type { BankExam, BankQuestion, ExamBank, PaperResult } from './examBank'
import { round2 } from './examBank'

/** The exam of the bank that is the real format ("Exam format" card). */
export const DBMS_FORMAT_EXAM = 'dbms-exam-format'
/** The three open questions alone, no timer ("Open questions only" card). */
export const DBMS_OPEN_ONLY_EXAM = 'dbms-open-only'
/** The exam is about 90 minutes. */
export const DBMS_FORMAT_MINUTES = 90

/** SQL topics with pick-one questions in other DBMS banks that the bank's own SQL group does not list (constraints and procedures of lecture 12 among them): the exam format draws them too. */
export const MORE_SQL_TOPICS: readonly string[] = ['sql-subqueries-forms', 'sql-select-null', 'sql-joins', 'sql-group-by', 'sql-change', 'sql-constraints', 'sql-procedures']

/** Topics about views and cursors (lecture 13). */
export const VIEWS_AND_CURSORS: readonly string[] = ['tsql-cursors', 'sql-views-cte', 'sql-updatable-views-triggers', 'sql-view-aggregation-rewrite', 'sql-triggers-views']

/**
 * TOPICS THE EXAM FORMAT NEVER DRAWS. The professor said views and cursors would not be on the exam; Class 14 then covered
 * them and the answer is pending. To put them back, change this line to `[]`. Nothing else needs to change.
 */
export const EXCLUDED_TOPICS: readonly string[] = VIEWS_AND_CURSORS

const OWN = new Set([DBMS_FORMAT_EXAM, DBMS_OPEN_ONLY_EXAM])
export const isFormatExam = (id: string) => OWN.has(id)

/**
 * The bank with the two exam-format exams adjusted: topics in `excluded` are never drawn (the pick-one group on SQL also
 * takes the views and cursors topics when they are not excluded), "Exam format" is 90 minutes, "Open questions only" has no timer.
 * Other exams and the questions are untouched.
 */
export function withExamFormat(bank: ExamBank, excluded: readonly string[] = EXCLUDED_TOPICS): ExamBank {
  if (!bank.exams.some((e) => OWN.has(e.id))) return bank
  const out = (t: string) => excluded.includes(t)
  const all = bank.topics.map((t) => t.id)
  const exams = bank.exams.map((e): BankExam => {
    if (!OWN.has(e.id)) return e
    const draw = e.draw.map((g) => {
      const base = g.topics ? (g.kind === 'mcq' ? [...new Set([...g.topics, ...[...MORE_SQL_TOPICS, ...VIEWS_AND_CURSORS].filter((t) => all.includes(t))])] : g.topics) : all
      return { ...g, topics: base.filter((t) => !out(t)) }
    })
    return { ...e, draw, minutes: e.id === DBMS_OPEN_ONLY_EXAM ? 0 : DBMS_FORMAT_MINUTES }
  })
  return { ...bank, exams }
}

export interface FormatTotal {
  /** pick-one points earned and possible */
  mcq: number
  mcqMax: number
  /** open-question points the learner gave themself, and possible */
  open: number
  openMax: number
  /** the two together, out of `max` (20 on the real format) */
  total: number
  max: number
}

/** The score of a paper split in what Lab graded (pick-one) and what the learner graded (open questions). */
export function formatTotal(result: Pick<PaperResult, 'items'>, kindOf: (id: string) => BankQuestion['kind'] | undefined): FormatTotal {
  const t = { mcq: 0, mcqMax: 0, open: 0, openMax: 0 }
  for (const r of result.items) {
    if (kindOf(r.id) === 'essay') {
      t.open += r.earned
      t.openMax += r.points
    } else {
      t.mcq += r.earned
      t.mcqMax += r.points
    }
  }
  const mcq = round2(t.mcq)
  const open = round2(t.open)
  const mcqMax = round2(t.mcqMax)
  const openMax = round2(t.openMax)
  return { mcq, mcqMax, open, openMax, total: round2(mcq + open), max: round2(mcqMax + openMax) }
}

/** Longest answer the text for a chatbot carries whole; more is cut, so a pasted essay cannot flood the clipboard. */
export const AI_ANSWER_LIMIT = 8000

/** Plain text of one open question for a chatbot: the question, the tables, the learner's answer and the rubric. */
export function aiCheckText(q: BankQuestion, answer: string, reference?: string): string {
  const mine = answer.trim()
  const cut = mine.length > AI_ANSWER_LIMIT ? `${mine.slice(0, AI_ANSWER_LIMIT)}\n[answer cut at ${AI_ANSWER_LIMIT} characters]` : mine
  const lines = [
    'Please check my answer to this SQL Server (T-SQL) exam question against the rubric. For each criterion say whether my answer meets it, then give a total out of the number of criteria and a short reason for each miss.',
    '',
    'QUESTION',
    q.stem,
  ]
  if (q.code) lines.push('', q.code)
  if (reference) lines.push('', 'TABLES', reference)
  lines.push('', 'MY ANSWER', cut || '(I wrote nothing)', '', 'RUBRIC')
  ;(q.rubric ?? []).forEach((r, i) => lines.push(`${i + 1}. ${r}`))
  return lines.join('\n')
}

/** The tables of the exam library as the open questions name them: bare names, the schema is dbo. */
export const bareTables = (text: string) => text.replace(/^exam\./gm, '')
