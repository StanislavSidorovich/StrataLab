// How long the class took to answer each step, measured on the teacher's laptop from what it already polls (nothing new is sent or
// asked): when the step opened, when it was revealed, and when each new vote was first seen. The room is read every 2 s, so a time is
// right to about 2 s. A changed vote adds nothing: only the number of phones that answered grows. Pure.

export interface StepTime {
  /** when the room was first seen open on this step (ms); a step left and opened again keeps the first time */
  opened: number
  revealed?: number
  /** one entry per vote, in the order seen: when; null for votes already there when this laptop first looked (time unknown) */
  seen: (number | null)[]
}

/** The times of one phone room; another room is another class. */
export interface Timing {
  code: string
  steps: Record<string, StepTime>
  /** when the quiz reached Results (End quiz goes there too); dropped again when a question is open after it */
  ended?: number
}

export const TIMING_KEY = 'stratalab.lesson.timing.v1'

export const emptyTiming = (code = ''): Timing => ({ code, steps: {} })

/** After a poll of the room: `total` phones have answered step `key`, which is `open` or closed. Returns the same object when nothing is new. */
export function timingPoll(t: Timing, code: string, key: string, total: number, open: boolean, now: number): Timing {
  let mine = t.code === code ? t : emptyTiming(code)
  const step = mine.steps[key]
  if (!open || step?.revealed !== undefined) return mine
  if (mine.ended !== undefined) mine = { code, steps: mine.steps } // the teacher only looked at Results: the quiz goes on
  if (!step) return { code, steps: { ...mine.steps, [key]: { opened: now, seen: Array<null>(Math.max(0, total)).fill(null) } } }
  if (total <= step.seen.length) return mine
  return { ...mine, code, steps: { ...mine.steps, [key]: { ...step, seen: [...step.seen, ...Array<number>(total - step.seen.length).fill(now)] } } }
}

/** Reveal was pressed. A step revealed before any poll saw it open still counts as a question, with no answer times. */
export function timingReveal(t: Timing, code: string, key: string, now: number): Timing {
  const mine = t.code === code ? t : emptyTiming(code)
  const step = mine.steps[key] ?? { opened: now, seen: [] }
  if (step.revealed !== undefined) return mine
  return { ...mine, steps: { ...mine.steps, [key]: { ...step, revealed: now } } }
}

/** Results is on the screen: the quiz's clock stops, once. */
export function timingEnd(t: Timing, code: string, now: number): Timing {
  return t.code !== code || t.ended !== undefined || !Object.keys(t.steps).length ? t : { ...t, ended: now }
}

/** "18 min 40 s", "40 s" */
export function durationText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`
}

/**
 * The whole quiz in one line, "15 questions in 18 min 40 s · median 32 s per answer": from the first of these questions opening to
 * Results, the median over every timed answer. Null before Results was reached, or when none of the questions was timed.
 */
export function quizTimeText(t: Timing, keys: readonly string[]): string | null {
  const steps = keys.flatMap((k) => (t.steps[k] ? [t.steps[k]] : []))
  if (!steps.length || t.ended === undefined) return null
  const took = steps
    .flatMap((s) => s.seen.flatMap((x) => (x === null ? [] : [Math.max(0, x - s.opened)])))
    .sort((a, b) => a - b)
  const mid = took.length >> 1
  const median = took.length ? Math.round((took.length % 2 ? took[mid] : (took[mid - 1] + took[mid]) / 2) / 1000) : null
  const total = durationText(t.ended - Math.min(...steps.map((s) => s.opened)))
  return `${steps.length} question${steps.length === 1 ? '' : 's'} in ${total}${median === null ? '' : ` · median ${median} s per answer`}`
}

/** The median whole seconds from the step opening to a vote being seen; null when no vote has a known time. */
export function medianSeconds(step: StepTime | undefined): number | null {
  const s = (step?.seen ?? []).filter((x): x is number => x !== null).map((x) => Math.max(0, x - step!.opened)).sort((a, b) => a - b)
  if (!s.length) return null
  const mid = s.length >> 1
  return Math.round((s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2) / 1000)
}

export const medians = (t: Timing, keys: readonly string[]): Record<string, number> =>
  Object.fromEntries(keys.flatMap((k) => (medianSeconds(t.steps[k]) === null ? [] : [[k, medianSeconds(t.steps[k])!]])))

export function readTiming(raw: string | null): Timing {
  try {
    const p = raw ? JSON.parse(raw) : null
    if (!p || typeof p.code !== 'string' || !p.steps || typeof p.steps !== 'object') return emptyTiming()
    const steps: Record<string, StepTime> = {}
    for (const [k, v] of Object.entries(p.steps as Record<string, Partial<StepTime> | null>)) {
      if (!v || typeof v.opened !== 'number' || !Array.isArray(v.seen)) continue
      steps[k] = { opened: v.opened, ...(typeof v.revealed === 'number' ? { revealed: v.revealed } : {}), seen: v.seen.map((x) => (typeof x === 'number' ? x : null)) }
    }
    return { code: p.code, steps, ...(typeof p.ended === 'number' ? { ended: p.ended } : {}) }
  } catch {
    return emptyTiming()
  }
}

/** Whole seconds a question was on the screen, from opening to Reveal, on the teacher's clock (never negative); null until it is revealed. */
export function questionSeconds(step: StepTime | undefined): number | null {
  if (!step || step.revealed === undefined) return null
  return Math.max(0, Math.round((step.revealed - step.opened) / 1000))
}

/** Seconds on screen by step key, for the revealed questions among `keys` only (an early-ended quiz has no row for the rest). */
export const questionTimes = (t: Timing, keys: readonly string[]): Record<string, number> =>
  Object.fromEntries(keys.flatMap((k) => (questionSeconds(t.steps[k]) === null ? [] : [[k, questionSeconds(t.steps[k])!]])))

/** The mean of those times in whole seconds; null when there are none (no NaN for a quiz ended before any question). */
export function averageSeconds(times: Readonly<Record<string, number>>): number | null {
  const v = Object.values(times)
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null
}
