// Ending a quiz early, the order of the "Hardest questions" list, the podium's columns and the presenter timer.
// Pure: no React, no fetch; the storage is handed in.
import type { QuestionLength } from './lesson'
import type { ResultRow } from './lessonResults'
import type { PodiumPlace, ScoreRow } from './lessonScores'
import { LENGTH_SECONDS } from './quizBuild'

// ------------------------------------------------------------------ what was revealed, and whether the quiz was ended

/** Kept for one lesson (its room key) for this browser tab. `code` is the phone room the reveals belong to, '' for hands only. */
export interface QuizRecord {
  code: string
  revealed: string[]
  ended: boolean
}

export type QuizStore = Record<string, QuizRecord>
export const QUIZ_KEY = 'stratalab.lesson.quiz.v1'

export function readQuizStore(raw: string | null): QuizStore {
  try {
    const p = raw ? JSON.parse(raw) : null
    if (!p || typeof p !== 'object' || Array.isArray(p)) return {}
    const out: QuizStore = {}
    for (const [scope, v] of Object.entries(p as Record<string, unknown>)) {
      const r = v as Partial<QuizRecord> | null
      if (r && typeof r.code === 'string' && Array.isArray(r.revealed)) out[scope] = { code: r.code, revealed: r.revealed.filter((k): k is string => typeof k === 'string'), ended: r.ended === true }
    }
    return out
  } catch {
    return {}
  }
}

export const emptyQuiz = (code = ''): QuizRecord => ({ code, revealed: [], ended: false })

/**
 * The record as it stands for the room on the screen: another room is another class, so it starts empty. Reveals made before phone
 * voting started (code '') carry into the room; without a room on the screen (code null) the record stays as it is.
 */
export function quizForRoom(r: QuizRecord | undefined, code: string | null): QuizRecord {
  if (!r) return emptyQuiz(code ?? '')
  if (code === null || r.code === code) return r
  return r.code === '' ? { ...r, code } : emptyQuiz(code)
}

export const quizRevealed = (r: QuizRecord, key: string): QuizRecord => (r.revealed.includes(key) ? r : { ...r, revealed: [...r.revealed, key] })

/**
 * The questions the results count. A quiz that ran to the end counts every question, as before. One ended early counts only the
 * revealed ones: revealed here (`revealed`) or closed in the phone room (`closed`, which also knows reveals from before a reload).
 * A question shown but not revealed is left out, whatever phones sent for it.
 */
export function countedItems<T extends { key: string }>(items: readonly T[], quiz: QuizRecord, closed?: Readonly<Record<string, number>> | null): T[] {
  if (!quiz.ended) return [...items]
  return items.filter((it) => quiz.revealed.includes(it.key) || (!!closed && it.key in closed))
}

// ------------------------------------------------------------------ the hardest questions

/** Worst first (the largest share of wrong answers); equal shares: more voters first, then plan order. Questions nobody voted on go last. */
export function hardestFirst(rows: readonly ResultRow[]): ResultRow[] {
  return [...rows].sort((a, b) => {
    if (a.rightPct === null || b.rightPct === null) return a.rightPct === b.rightPct ? a.step - b.step : a.rightPct === null ? 1 : -1
    return a.rightPct - b.rightPct || b.total - a.total || a.step - b.step
  })
}

// ------------------------------------------------------------------ the podium

/** How many questions the scores are out of: those at least one person saw (answered, or revealed while they were in). */
export const scoredOutOf = (rows: readonly ScoreRow[]): number => (rows[0]?.steps.length ? rows[0].steps.filter((_, i) => rows.some((r) => r.steps[i] !== null)).length : 0)

/** The podium from left to right: 2nd, 1st in the middle, 3rd. A place nobody holds (after a tie) is null, so 1st stays in the middle. */
export function podiumColumns(places: readonly PodiumPlace[]): { place: 1 | 2 | 3; at: PodiumPlace | null }[] {
  return ([2, 1, 3] as const).map((place) => ({ place, at: places.find((p) => p.place === place) ?? null }))
}

// ------------------------------------------------------------------ the presenter timer

export const TIMER_PRESETS = [30, 45, 60, 90] as const
export const TIMER_AMBER_S = 10
export const TIMER_KEY = 'stratalab.lesson.timer.v1'

/** The teacher's kept choice: one of the presets, or null = by the question's length. */
export const readPreset = (raw: string | null): number | null => (TIMER_PRESETS.some((p) => String(p) === raw) ? Number(raw) : null)

export const timerSeconds = (preset: number | null, length: QuestionLength | undefined): number => preset ?? LENGTH_SECONDS[length ?? 'medium']

export interface TimerState {
  /** when it was last started (ms), null while paused or not started */
  since: number | null
  /** time run before `since` */
  ran: number
}

export const timerReset = (): TimerState => ({ since: null, ran: 0 })
export const timerStart = (t: TimerState, now: number): TimerState => (t.since === null ? { ...t, since: now } : t)
export const timerPause = (t: TimerState, now: number): TimerState => (t.since === null ? t : { since: null, ran: t.ran + Math.max(0, now - t.since) })

/** What the chip shows: seconds left, then "+n s" past zero. The timer only tells the time; it closes nothing. */
export function timerView(t: TimerState, total: number, now: number): { text: string; tone: 'plain' | 'amber' | 'red' } {
  const ms = total * 1000 - t.ran - (t.since === null ? 0 : Math.max(0, now - t.since))
  const left = Math.ceil(ms / 1000)
  if (left > 0) return { text: `${left} s`, tone: left <= TIMER_AMBER_S ? 'amber' : 'plain' }
  const over = Math.floor(-ms / 1000)
  return { text: over === 0 ? '0 s' : `+${over} s`, tone: 'red' }
}
