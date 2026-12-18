// Who a phone is in lesson voting, and the teacher's scores: the CSV and the top 3 (supabase/0007_lesson_student_number.sql,
// 0008_lesson_nickname.sql). Pure: no fetch, no storage. The teacher may ask for a name when starting phone voting; then the phones
// give it once and the results slide can show the top 3 and download one row per person. ASK_MODE says what is asked: a nickname
// (an ungraded quiz) or a NOVA student number (a graded one). Both live in the same column and field, called `number` in 0007.
// The server keeps no answer key: the score is worked out here against the plan's ResultItem list.
import { letterInRange, parseLetter } from './voting'
import { allRight } from './lessonFill'
import { CSV_SEP, csvField } from './homeStats'
import type { Letter } from './lesson'
import type { ResultItem } from './lessonResults'

// ------------------------------------------------------------------ what is asked

export type AskMode = 'nickname' | 'number'

/** What phones are asked for. 'number' (graded quizzes) needs 0007, 'nickname' needs 0007 and 0008. */
export const ASK_MODE = 'nickname' as AskMode

// ------------------------------------------------------------------ the nickname

export const NICKNAME_MAX = 20

/** Control and invisible direction characters out, runs of white space to one space, ends trimmed. */
export const cleanNickname = (raw: string): string =>
  raw.replace(/[\p{Cc}​‎‏‪-‮⁠⁦-⁩﻿]/gu, ' ').replace(/\s+/g, ' ').trim()

/** Characters as the server counts them (an emoji is not two). */
const chars = (s: string) => [...s].length

export function isNickname(raw: string): boolean {
  const t = cleanNickname(raw)
  return /[^\s\p{C}]/u.test(t) && chars(t) <= NICKNAME_MAX
}

/** Why a typed nickname is not accepted, or null when it is fine (or nothing was typed). */
export function nicknameProblem(raw: string): string | null {
  if (!raw || isNickname(raw)) return null
  const n = chars(cleanNickname(raw))
  return n > NICKNAME_MAX ? `${NICKNAME_MAX} characters at most, you have ${n}.` : 'Type a nickname.'
}

export const cleanIdentity = (raw: string, mode: AskMode = ASK_MODE): string => (mode === 'number' ? cleanStudentNumber(raw) : cleanNickname(raw))
export const isIdentity = (raw: string, mode: AskMode = ASK_MODE): boolean => (mode === 'number' ? isStudentNumber(raw) : isNickname(raw))
export const identityProblem = (raw: string, mode: AskMode = ASK_MODE): string | null => (mode === 'number' ? numberProblem(raw) : nicknameProblem(raw))

/** The words of the teacher's and the phone's screens, per mode. */
export const ASK_WORDS = {
  nickname: {
    one: 'nickname',
    many: 'nicknames',
    box: 'Ask for nickname',
    boxTitle: 'Each phone picks a nickname once, before the first question. On the results slide you can then show the top 3 and download the scores. Kept for 24 h.',
    asking: 'Phones pick a nickname first.',
    none: 'No nicknames: no top 3 and no scores file.',
    askNow: 'Ask for nicknames now',
    askNowTitle: 'Phones already in ask for a nickname at once; the votes they gave still count. Same room, same QR.',
    missing: 'Nicknames need supabase/0008 in Supabase. This room is anonymous.',
    failed: 'Could not switch nicknames on. This room is anonymous; end it and start again to retry.',
    sql: '0008',
    csvTitle: 'One row per phone: nickname, correct, answered, steps seen, percent, each step 1/0/blank.',
    ask: 'Pick a nickname for the leaderboard',
    footnote: 'Your lecturer sees it, and it may appear on the screen with the top scores.',
    placeholder: 'Nickname',
    who: 'Playing as',
    locked: 'You have already answered with your first nickname, so it cannot change now.',
    invalid: 'That nickname was not accepted. Try another.',
  },
  number: {
    one: 'student number',
    many: 'student numbers',
    box: 'Ask for student number',
    boxTitle: 'Each phone types its student number once, before the first question. On the results slide you can then download the scores by number. Only the number is kept, for 24 h.',
    asking: 'Phones give a student number first.',
    none: 'No student numbers: scores cannot be downloaded.',
    askNow: 'Ask for numbers now',
    askNowTitle: 'Phones already in ask for the number at once; the votes they gave still count. Same room, same QR.',
    missing: 'Student numbers need supabase/0007 in Supabase. This room is anonymous.',
    failed: 'Could not switch student numbers on. This room is anonymous; end it and start again to retry.',
    sql: '0007',
    csvTitle: 'One row per student number: correct, answered, steps seen, percent, each step 1/0/blank; a flag when one number voted from 2+ phones.',
    ask: 'Student number',
    footnote: 'Your number goes to your lecturer only, for extra credit.',
    placeholder: '20260259',
    who: 'Student',
    locked: 'You have already answered with your first number, so it cannot change now.',
    invalid: 'That does not look like a student number.',
  },
}[ASK_MODE]

// ------------------------------------------------------------------ the number

/** NOVA student numbers: 8 digits starting with the year's "20" (e.g. 20260259). */
export const STUDENT_NUMBER_RE = /^20\d{6}$/

/** What was typed, without spaces (a number read off a card is often typed "2026 0259"). */
export const cleanStudentNumber = (raw: string): string => raw.replace(/\s+/g, '')

export const isStudentNumber = (raw: string): boolean => STUDENT_NUMBER_RE.test(cleanStudentNumber(raw))

/** Why a typed number is not accepted yet, or null when it is fine (or nothing was typed). */
export function numberProblem(raw: string): string | null {
  const t = cleanStudentNumber(raw)
  if (!t) return null
  if (!/^\d+$/.test(t)) return 'Digits only.'
  if (!t.startsWith('20')) return 'It starts with 20, e.g. 20260259.'
  if (t.length !== 8) return `8 digits, you have ${t.length}.`
  return null
}

export type NumberResult = 'ok' | 'locked' | 'not_asked' | 'room_full' | 'unknown' | 'invalid'
export const parseNumberResult = (r: unknown): NumberResult =>
  r === 'ok' || r === 'locked' || r === 'not_asked' || r === 'room_full' || r === 'invalid' ? r : 'unknown'

// ------------------------------------------------------------------ what `lesson_scores` gives

export interface DeviceAnswers {
  device: number
  number: string
  joined: number
  votes: { q: string; a: Letter; at: number }[]
  fills: { q: string; a: string[]; at: number }[]
}

export interface ScoresData {
  askNumber: boolean
  /** revealed questions: key → when */
  closed: Record<string, number>
  devices: DeviceAnswers[]
}

const time = (v: unknown): number => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isNaN(t) ? 0 : t
}
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[]

/** The server's answer made safe; null for an unknown room or a wrong secret (or anything that is not that shape). */
export function parseScores(raw: unknown, mode: AskMode = ASK_MODE): ScoresData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const closed: Record<string, number> = {}
  for (const c of arr(r.closed)) if (typeof c.q === 'string') closed[c.q] = time(c.at)
  const devices: DeviceAnswers[] = []
  for (const s of arr(r.students)) {
    if (typeof s.number !== 'string' || !(mode === 'number' ? STUDENT_NUMBER_RE.test(s.number) : isNickname(s.number))) continue
    const name = mode === 'number' ? s.number : cleanNickname(s.number)
    const votes = arr(s.votes).flatMap((v) => {
      const a = parseLetter(v.a)
      return typeof v.q === 'string' && a ? [{ q: v.q, a, at: time(v.at) }] : []
    })
    const fills = arr(s.fills).flatMap((f) => (typeof f.q === 'string' && Array.isArray(f.a) && f.a.every((x) => typeof x === 'string') ? [{ q: f.q, a: f.a as string[], at: time(f.at) }] : []))
    devices.push({ device: typeof s.device === 'number' ? s.device : devices.length + 1, number: name, joined: time(s.joined), votes, fills })
  }
  return { askNumber: r.ask_number === true, closed, devices }
}

// ------------------------------------------------------------------ the score

export interface ScoreRow {
  /** the student number, or the nickname as shown ("Ana", "Ana (2)") */
  number: string
  /** per scored item, in plan order: true right, false wrong or seen without an answer, null not seen (joined after it closed) */
  steps: (boolean | null)[]
  correct: number
  answered: number
  seen: number
  /** whole percent of the steps seen; null when none was seen */
  pct: number | null
  /** phones that gave this number (2 or more is flagged for the lecturer); always 1 for a nickname */
  devices: number
  /** the tie-break of the top 3: mean response time in ms over the steps answered right (answer that counts minus the moment the step opened); null when none */
  meanTime: number | null
}

/**
 * In order of arrival, one row per student number, or one row per phone for nicknames (two phones are never merged by a name; the
 * second "Ana" is shown as "Ana (2)"). The stored answer of a phone is its last one before Reveal (the server refuses answers once a
 * question is revealed). ✱ When one number answered from two phones, the later answer of the two counts for that step.
 * A step is seen when the student answered it, or it was revealed after the student first gave the number; a step not seen is blank
 * and left out of the denominator (a late joiner is not marked down for what came before). A step never revealed that the student did
 * not answer is blank too. A fill question is right only when every gap is right. A vote for a letter beyond the question's options
 * (a stale phone, a crafted request) is ignored: as if it was never sent, not wrong.
 */
export function computeScores(items: readonly ResultItem[], data: ScoresData, mode: AskMode = ASK_MODE, opened: Readonly<Record<string, number>> = {}): ScoreRow[] {
  // when each step opened for the room: the teacher's laptop knows it (`opened`, src/core/lessonTiming.ts); without it the earliest
  // answer of the room on that step stands in (then the fastest phone has 0 s there, which costs everyone the same)
  const openAt = (key: string): number => {
    if (key in opened) return opened[key]
    let min = Infinity
    for (const d of data.devices) for (const x of [...d.votes, ...d.fills]) if (x.q === key && x.at < min) min = x.at
    return min
  }
  const people = new Map<string, DeviceAnswers[]>()
  for (const d of [...data.devices].sort((a, b) => a.joined - b.joined || a.device - b.device)) {
    let name = d.number
    // a nickname: every phone is its own person; a student number: the same number is the same student
    if (mode === 'nickname') for (let n = 2; people.has(name); n++) name = `${d.number} (${n})`
    const list = people.get(name)
    if (list) list.push(d)
    else people.set(name, [d])
  }
  const rows: ScoreRow[] = []
  for (const [number, devs] of people) {
    const joined = Math.min(...devs.map((d) => d.joined))
    const times: number[] = []
    const steps = items.map((it): boolean | null => {
      let right: boolean | null = null
      let at = -Infinity
      for (const d of devs) {
        if (it.fill) {
          for (const f of d.fills) if (f.q === it.key && f.at >= at) ((at = f.at), (right = allRight(it.fill, f.a)))
        } else {
          for (const v of d.votes) if (v.q === it.key && letterInRange(v.a, it.options) && v.at >= at) ((at = v.at), (right = v.a === it.right))
        }
      }
      if (right !== null) {
        if (right) times.push(at - openAt(it.key)) // not clamped: a laptop clock a little off the server's shifts everyone alike
        return right
      }
      const closedAt = data.closed[it.key]
      return closedAt !== undefined && closedAt >= joined ? false : null
    })
    const answered = items.filter((it) => devs.some((d) => (it.fill ? d.fills.some((f) => f.q === it.key) : d.votes.some((v) => v.q === it.key && letterInRange(v.a, it.options))))).length
    const seen = steps.filter((s) => s !== null).length
    const correct = steps.filter((s) => s === true).length
    rows.push({ number, steps, correct, answered, seen, pct: seen > 0 ? Math.round((correct / seen) * 100) : null, devices: devs.length, meanTime: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null })
  }
  return rows
}

// ------------------------------------------------------------------ the top 3

export interface PodiumPlace {
  /** 1, 2 or 3; people sharing a place take the places after it too (1, 1, 3) */
  place: number
  correct: number
  names: string[]
}

/**
 * Places 1 to 3 by correct answers; nobody with none. Equal on correct: the smaller mean response time over the right answers goes
 * first (the time of the answer that counts minus the moment its step opened, so people who answered different steps, or joined
 * late, are comparable). Only exactly equal means share a place (1, 1, 3).
 */
export function topThree(rows: readonly ScoreRow[]): PodiumPlace[] {
  const t = (r: ScoreRow) => r.meanTime ?? Infinity
  const scored = rows.filter((r) => r.correct > 0).sort((a, b) => b.correct - a.correct || t(a) - t(b))
  const out: PodiumPlace[] = []
  let i = 0
  while (i < scored.length && i < 3) {
    let j = i + 1
    while (j < scored.length && scored[j].correct === scored[i].correct && t(scored[j]) === t(scored[i])) j++
    out.push({ place: i + 1, correct: scored[i].correct, names: scored.slice(i, j).map((r) => r.number) })
    i = j
  }
  return out
}

/** The scores as a CSV the lecturer opens in Excel: `;`, every field quoted, UTF-8 with a BOM, CRLF (as the homework gradebook). */
export function scoresCsv(items: readonly ResultItem[], rows: readonly ScoreRow[], mode: AskMode = ASK_MODE, seconds: Readonly<Record<string, number>> = {}, quizTime: string | null = null, onScreen: Readonly<Record<string, number>> = {}): string {
  const line = (cells: readonly string[]) => cells.map(csvField).join(CSV_SEP)
  const byNumber = mode === 'number'
  const head = [byNumber ? 'Student number' : 'Nickname', 'Correct', 'Answered', 'Seen', 'Percent', ...items.map((it) => `Step ${it.step} (${it.key})`), ...(byNumber ? ['Same number on 2+ phones'] : [])]
  // the whole quiz's time stands as one more heading, after the columns
  const lines = [line(quizTime ? [...head, quizTime] : head)]
  for (const r of rows) {
    const cells = [r.number, String(r.correct), String(r.answered), String(r.seen), r.pct === null ? '' : String(r.pct), ...r.steps.map((s) => (s === null ? '' : s ? '1' : '0'))]
    lines.push(line(byNumber ? [...cells, r.devices > 1 ? `yes (${r.devices})` : ''] : cells))
  }
  // last, the class's median time to answer each step (src/core/lessonTiming.ts); no row when nothing was timed
  if (items.some((it) => it.key in seconds)) {
    const cells = ['Median s', '', '', '', '', ...items.map((it) => (it.key in seconds ? String(seconds[it.key]) : ''))]
    lines.push(line(byNumber ? [...cells, ''] : cells))
  }
  // and how long each question was on the screen (opening to Reveal) with the mean in the second cell of its own row
  if (items.some((it) => it.key in onScreen)) {
    const vals = items.flatMap((it) => (it.key in onScreen ? [onScreen[it.key]] : []))
    const cells = ['Question s', '', '', '', '', ...items.map((it) => (it.key in onScreen ? String(onScreen[it.key]) : ''))]
    lines.push(line(byNumber ? [...cells, ''] : cells))
    const mean = ['Average question s', String(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)), '', '', '', ...items.map(() => '')]
    lines.push(line(byNumber ? [...mean, ''] : mean))
  }
  return '﻿' + lines.join('\r\n') + '\r\n'
}

/** The file name: `lesson-K7M2P-scores-2026-12-09.csv`. */
export const scoresFileName = (code: string, now = new Date()): string => `lesson-${code}-scores-${now.toISOString().slice(0, 10)}.csv`
