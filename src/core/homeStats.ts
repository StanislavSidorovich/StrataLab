// What the lecturer's page makes of home_stats: per-question views joined with the set's definition, the order they are shown in,
// the average score, the topics that need practice, the labels of anonymous students and the CSV. Pure (no React, no fetch).
import type { HomeSet } from '../data/homework/types'
import type { HomeStats } from './homeApi'
import { practiceHash } from './homeResult'

export interface WrongAnswer {
  /** what is shown as the answer: "B" + the option, the gaps, or a hash for write (then `sql` is used) */
  label: string
  /** write only: an example query of a student who gave this answer */
  sql: string | null
  count: number
}

export interface QuestionView {
  key: string
  /** 1-based position in the test */
  no: number
  topic: string
  scored: boolean
  kind: string
  n: number
  right: number
  /** share of right first attempts, null when nobody answered (shown as a dash, never as 0%) */
  share: number | null
  wrong: WrongAnswer[]
  /** write: the share of mostly pasted queries among the answers that carry the signal (null: none carry it, or not a write question) */
  pastedShare: number | null
  /** how many answers carry the paste signal (older ones do not) */
  pastedN: number
  /** median seconds from joining to the first answer (null: nobody answered, or the server has no such number yet) */
  medianS: number | null
}

const LETTERS = ['A', 'B', 'C', 'D']

/** The test's questions in the order of the set, with the statistics of each. A key the set does not know keeps its own name. */
export function questionViews(stats: HomeStats, set: HomeSet | null): QuestionView[] {
  return stats.questions.map((q, i) => {
    const def = set?.questions.find((d) => d.key === q.q_key)
    const scored = stats.scored.includes(q.q_key)
    const wrong = q.top_wrong.map((w): WrongAnswer => {
      if (def?.kind === 'choice') {
        const idx = LETTERS.indexOf(w.answer)
        return { label: idx >= 0 && def.sqls[idx] !== undefined ? `${w.answer}  ${def.sqls[idx]}` : w.answer, sql: null, count: w.count }
      }
      if (def?.kind === 'write' || /^[0-9a-f]{64}$/.test(w.answer)) return { label: '', sql: w.example, count: w.count }
      return { label: w.answer, sql: null, count: w.count }
    })
    return { key: q.q_key, no: i + 1, topic: def?.topic ?? q.q_key, scored, kind: def?.kind ?? '', n: q.n, right: q.right, share: q.n > 0 ? q.right / q.n : null, wrong,
      pastedShare: def?.kind === 'write' || (!def && (q.pasted_n ?? 0) > 0) ? pastedShare(q.pasted, q.pasted_n) : null, pastedN: q.pasted_n ?? 0,
      medianS: typeof q.median_s === 'number' && q.n > 0 ? q.median_s : null }
  })
}

/** Share of pasted answers among those that carry the signal; answers from before the signal (or no answers) are left out, so it is null rather than 0%. */
export function pastedShare(pasted: number | undefined, withSignal: number | undefined): number | null {
  return withSignal && withSignal > 0 ? Math.min(1, Math.max(0, (pasted ?? 0) / withSignal)) : null
}

/** "45 s", "2 min 10 s", "1 h 5 min": a time to answer in words. */
export function duration(s: number): string {
  const t = Math.max(0, Math.round(s))
  if (t < 60) return `${t} s`
  const m = Math.floor(t / 60)
  if (m < 60) return t % 60 ? `${m} min ${t % 60} s` : `${m} min`
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
}

export type QuestionOrder = 'order' | 'hard'

/** "hard": the lowest share of right answers first; questions nobody answered go last; ties: more answers first, then the order of the test. */
export function sortQuestions(list: readonly QuestionView[], by: QuestionOrder): QuestionView[] {
  if (by === 'order') return [...list]
  return [...list].sort((a, b) => (a.share === null ? 2 : a.share) - (b.share === null ? 2 : b.share) || b.n - a.n || a.no - b.no)
}

/** Students that gave at least one answer, and the average of their scored-question score; null when nobody has answered. */
export function averageScore(stats: HomeStats): { students: number; mean: number } | null {
  let students = 0
  let sum = 0
  for (const d of stats.distribution) {
    students += d.students
    sum += d.score * d.students
  }
  return students > 0 ? { students, mean: sum / students } : null
}

export interface Topic {
  topic: string
  practiceAt: string
  share: number
  n: number
}

/** The scored topics with the lowest share of right first attempts (at most `count`, only those below 100%, only answered ones). */
export function topicsToPractise(views: readonly QuestionView[], set: HomeSet | null, count = 3): Topic[] {
  const by = new Map<string, { right: number; n: number; practiceAt: string }>()
  for (const v of views) {
    if (!v.scored || v.n === 0) continue
    const def = set?.questions.find((d) => d.key === v.key)
    const t = by.get(v.topic) ?? { right: 0, n: 0, practiceAt: def?.practiceAt ?? '' }
    t.right += v.right
    t.n += v.n
    by.set(v.topic, t)
  }
  return [...by.entries()]
    .map(([topic, t]) => ({ topic, practiceAt: t.practiceAt, share: t.right / t.n, n: t.n }))
    .filter((t) => t.share < 1)
    .sort((a, b) => a.share - b.share || b.n - a.n || (a.topic < b.topic ? -1 : 1))
    .slice(0, count)
}

export const practiceLink = (t: Pick<Topic, 'practiceAt'>): string => practiceHash(t.practiceAt || undefined)

/** "Anonymous 1…": the number is the position of the student among the unnamed ones, in the order the server lists them (by arrival), so it does not change between refreshes. */
export function studentLabels(rows: HomeStats['rows']): Map<string, string> {
  const out = new Map<string, string>()
  let n = 0
  for (const r of rows) {
    const id = `${r.student}|${r.name}`
    if (out.has(id)) continue
    out.set(id, r.name.trim() !== '' ? r.name.trim() : `Anonymous ${++n}`)
  }
  return out
}

/** A name as two browsers would both write it: spaces collapsed, letter case ignored, one Unicode form for accents. */
const nameKey = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en-US')

export interface SameName {
  /** the name as the first browser typed it */
  name: string
  /** the short ids of the browsers that used it, in order of arrival (two or more) */
  students: string[]
}

/**
 * Names typed in more than one browser (a second device, a private window, or two students with one name): each is a student of
 * its own in the numbers, so the lecturer is told. From the roster when the server sends it (0006), else from the answers. An
 * empty name is not a name. Before 0006 the ids are 4 characters, and two browsers with the same 4 are one here as on the server's rows.
 */
export function sameNames(stats: Pick<HomeStats, 'rows' | 'roster'>): SameName[] {
  const by = new Map<string, SameName>()
  for (const r of stats.roster ?? stats.rows) {
    const k = nameKey(r.name)
    if (k === '') continue
    const g = by.get(k) ?? { name: r.name.trim(), students: [] }
    if (!g.students.includes(r.student)) g.students.push(r.student)
    by.set(k, g)
  }
  return [...by.values()].filter((g) => g.students.length > 1)
}

/** A CSV field: always quoted, quotes doubled; a text a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvField(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return `"${safe.replace(/"/g, '""')}"`
}

const CSV_HEAD = ['Student', 'Student id', 'Question', 'Topic', 'Answer', 'Correct', 'Answered at', 'Retries', 'Pasted']

/** UTF-8 with a byte order mark (so Excel reads the accents), comma separated, CRLF lines; line breaks inside an answer stay inside its quotes. */
export function toCsv(stats: HomeStats, set: HomeSet | null): string {
  const labels = studentLabels(stats.rows)
  const views = new Map(questionViews(stats, set).map((v) => [v.key, v]))
  const lines = [CSV_HEAD.map(csvField).join(',')]
  for (const r of stats.rows) {
    const v = views.get(r.q_key)
    lines.push(
      [labels.get(`${r.student}|${r.name}`) ?? '', r.student, v ? `Q${v.no}` : r.q_key, v?.topic ?? '', r.answer, r.correct ? 'yes' : 'no', r.at, String(r.retries), r.pasted === true ? 'yes' : r.pasted === false ? 'no' : ''].map(csvField).join(','),
    )
  }
  return '﻿' + lines.join('\r\n') + '\r\n'
}

/** "5 s ago" for the "updated" line. */
export function ago(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s} s ago`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
}
