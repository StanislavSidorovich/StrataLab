// What the mock exam page keeps: the attempt in progress (sessionStorage, so Back, a reload and a duplicated tab keep it)
// and the best score per exam (localStorage `quaera.mock.<course>`). Pure: the page reads and writes the strings.
import type { Answer, Paper } from './examBank'

export interface Attempt {
  /** 'public' or the title of a private bank */
  bank: string
  course: string
  examId: string
  seed: number
  startedAt: number
  /** 0 = no timer */
  minutes: number
  /** "Retry wrong only": the questions of this attempt, with their points */
  picks?: { id: string; points: number }[]
  /** the questions drawn when the attempt began: a bank that changes under it (a new deploy, then a reload) does not redraw the paper */
  drawn?: { id: string; points: number }[]
  /** DBMS Exam format: how many open questions this paper asks (2 or 4; left out = 3, the default) */
  open?: number
  answers: Record<string, Answer>
  /** the text an essay was written as, for the learner's own eyes */
  essays: Record<string, string>
  flags: string[]
  index: number
  submittedAt?: number
  ticks: Record<string, number[]>
}

export const attemptKey = (course: string) => `quaera.mock.attempt.${course}`
export const bestsKey = (course: string) => `quaera.mock.${course}`

export function parseAttempt(text: string | null): Attempt | null {
  if (!text) return null
  try {
    const a = JSON.parse(text) as Attempt
    if (!a || typeof a.examId !== 'string' || typeof a.seed !== 'number' || typeof a.startedAt !== 'number' || typeof a.course !== 'string' || typeof a.bank !== 'string') return null
    return { ...a, minutes: Number(a.minutes) || 0, answers: a.answers ?? {}, essays: a.essays ?? {}, flags: a.flags ?? [], ticks: a.ticks ?? {}, index: Number(a.index) || 0 }
  } catch {
    return null
  }
}

/** Milliseconds left, or null on an untimed exam. The clock is the wall clock: Back, a reload or a closed tab do not stop it. */
export const remainingMs = (a: Pick<Attempt, 'startedAt' | 'minutes'>, now: number): number | null => (a.minutes > 0 ? a.startedAt + a.minutes * 60_000 - now : null)

/** "12:05" or "1:02:09"; with `inMinutes` a long time stays in minutes ("90:00"), as an exam of 90 minutes is written. */
export function clock(ms: number, inMinutes = false): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = inMinutes ? 0 : Math.floor(s / 3600)
  const m = inMinutes ? Math.floor(s / 60) : Math.floor((s % 3600) / 60)
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}

/** The numbers (from 1) of the questions with no answer yet; an essay counts as answered once something is written. */
export function unansweredNumbers(paper: Paper, a: Pick<Attempt, 'answers' | 'essays'>, kindOf: (id: string) => string): number[] {
  const out: number[] = []
  paper.items.forEach((it, i) => {
    const done = kindOf(it.id) === 'essay' ? !!a.essays[it.id]?.trim() : a.answers[it.id] !== undefined
    if (!done) out.push(i + 1)
  })
  return out
}

export interface Best {
  score: number
  max: number
  at: number
}

export function parseBests(text: string | null): Record<string, Best> {
  try {
    const v = JSON.parse(text ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

/** The bests with this score in, when it beats the one kept (by share of the points, never below 0); else the same object. */
export function withBest(bests: Record<string, Best>, key: string, total: number, max: number, at: number): Record<string, Best> {
  const score = Math.max(0, total)
  const old = bests[key]
  if (old && old.max > 0 && max > 0 && old.score / old.max >= score / max) return bests
  return { ...bests, [key]: { score, max, at } }
}
