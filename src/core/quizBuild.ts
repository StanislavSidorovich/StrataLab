// "Build a quiz" in the lesson plan builder: tick questions of one source (the open pack, or a dataset's built-in questions) to fill
// a number of minutes with a mix of quick, medium and long questions. Pure; the seed makes a pick repeatable, Shuffle changes it.
//
// Time per question: its length (quick 20 s, medium 45 s, long 90 s) plus 15 s for Reveal. A question without a length counts as
// medium. The mix is a share of questions, not of time.
import { PLAN_MAX, type QuestionLength } from './lesson'

export const LENGTHS: readonly QuestionLength[] = ['short', 'medium', 'long']
export const LENGTH_SECONDS: Record<QuestionLength, number> = { short: 20, medium: 45, long: 90 }
export const REVEAL_SECONDS = 15
export const LENGTH_LABEL: Record<QuestionLength, string> = { short: 'Quick', medium: 'Medium', long: 'Long' }
/** the words of the summary line ("6 quick, 4 medium, 2 long") */
const LENGTH_WORD: Record<QuestionLength, string> = { short: 'quick', medium: 'medium', long: 'long' }

export const QUIZ_MIN_MINUTES = 5
export const QUIZ_MAX_MINUTES = 40
export const QUIZ_DEFAULT_MINUTES = 15

/** percentages of quick, medium and long questions */
export type Mix = readonly [number, number, number]
export const MIX_PRESETS = {
  light: { label: 'Light', mix: [60, 30, 10] as Mix },
  balanced: { label: 'Balanced', mix: [40, 40, 20] as Mix },
  deep: { label: 'Deep', mix: [20, 40, 40] as Mix },
} as const
export type MixPreset = keyof typeof MIX_PRESETS

export const lengthOf = (q: { length?: QuestionLength }): QuestionLength => q.length ?? 'medium'
export const secondsOf = (len: QuestionLength): number => LENGTH_SECONDS[len] + REVEAL_SECONDS

/** A Custom mix: three whole numbers from 0 to 100 that add up to 100; else what is wrong, in one line. */
export function mixProblem(mix: readonly number[]): string | null {
  if (mix.length !== 3 || mix.some((n) => !Number.isInteger(n) || n < 0 || n > 100)) return 'Each share is a whole number from 0 to 100.'
  const sum = mix[0] + mix[1] + mix[2]
  return sum === 100 ? null : `The three shares add up to ${sum}, not 100.`
}

/** The minutes typed in, checked: a whole number from 5 to 40; else what is wrong. */
export function minutesProblem(minutes: number): string | null {
  return Number.isInteger(minutes) && minutes >= QUIZ_MIN_MINUTES && minutes <= QUIZ_MAX_MINUTES ? null : `Minutes: a whole number from ${QUIZ_MIN_MINUTES} to ${QUIZ_MAX_MINUTES}.`
}

export interface QuizCandidate {
  /** the plan key (`p:pack:3`, `w5`, `d2`, `v2`) */
  key: string
  length?: QuestionLength
  /** where the builder lists it; questions are spread over sections */
  section: string
  /** ★ in a pack: taken first */
  star?: boolean
}

export interface QuizPick {
  /** the keys picked, in the pool's (file) order */
  keys: string[]
  counts: Record<QuestionLength, number>
  /** time of the picked questions with Reveal */
  seconds: number
  /** what the teacher should know: shortages, a pool smaller than the minutes, the plan limit, no length tags */
  notes: string[]
}

/** mulberry32: a small repeatable random number generator */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The lengths to try instead of one the pool has run out of, nearest first. */
const NEAREST: Record<QuestionLength, QuestionLength[]> = { short: ['medium', 'long'], medium: ['short', 'long'], long: ['medium', 'short'] }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
export const minutesText = (seconds: number): string => `≈${Math.max(seconds > 0 ? 1 : 0, Math.round(seconds / 60))} min`

/** "12 questions, ≈14 min: 6 quick, 4 medium, 2 long" */
export function quizSummary(lengths: readonly (QuestionLength | undefined)[]): string {
  const counts = { short: 0, medium: 0, long: 0 }
  let seconds = 0
  for (const l of lengths) {
    const len = l ?? 'medium'
    counts[len]++
    seconds += secondsOf(len)
  }
  return `${plural(lengths.length, 'question')}, ${minutesText(seconds)}: ${LENGTHS.map((l) => `${counts[l]} ${LENGTH_WORD[l]}`).join(', ')}`
}

/** n questions shared out by the mix (largest remainder; a tie goes to the larger share, then the shorter length). */
export function mixCounts(n: number, mix: Mix): Record<QuestionLength, number> {
  const total = mix[0] + mix[1] + mix[2] || 1
  const exact = LENGTHS.map((l, i) => ({ l, i, v: (n * mix[i]) / total }))
  const out: Record<QuestionLength, number> = { short: 0, medium: 0, long: 0 }
  for (const e of exact) out[e.l] = Math.floor(e.v)
  let rest = n - LENGTHS.reduce((s, l) => s + out[l], 0)
  for (const e of [...exact].sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)) || mix[b.i] - mix[a.i] || a.i - b.i)) {
    if (rest-- <= 0) break
    out[e.l]++
  }
  return out
}

/** The counts asked for, with what the pool lacks of one length moved to the nearest length that has questions to spare. */
function fitPool(want: Record<QuestionLength, number>, have: Record<QuestionLength, number>) {
  const got = { ...want }
  const swaps: [QuestionLength, QuestionLength, number][] = []
  for (const l of LENGTHS) {
    let over = got[l] - have[l]
    if (over <= 0) continue
    got[l] = have[l]
    for (const x of NEAREST[l]) {
      const room = have[x] - got[x]
      const move = Math.min(room, over)
      if (move > 0) {
        got[x] += move
        over -= move
        swaps.push([l, x, move])
      }
    }
  }
  return { got, swaps }
}

const cost = (c: Record<QuestionLength, number>) => LENGTHS.reduce((s, l) => s + c[l] * secondsOf(l), 0)

/**
 * Questions of `pool` (in file order) that fill `minutes` with the `mix`: the most questions whose share-out by the mix fits the
 * time, a length the pool lacks taken from the nearest one (the notes say so), then one more quick question while one still fits.
 * Inside a length: ★ first, then the section with fewest picks so far, then the seed decides. At most `max` questions (the room
 * the plan has left).
 */
export function buildQuiz(pool: readonly QuizCandidate[], opts: { minutes: number; mix: Mix; seed: number; max: number }): QuizPick {
  const notes: string[] = []
  const budget = opts.minutes * 60
  const have: Record<QuestionLength, number> = { short: 0, medium: 0, long: 0 }
  for (const q of pool) have[lengthOf(q)]++
  const most = Math.min(pool.length, Math.max(0, opts.max))
  let plan = { got: { short: 0, medium: 0, long: 0 } as Record<QuestionLength, number>, swaps: [] as [QuestionLength, QuestionLength, number][] }
  for (let n = 1; n <= most; n++) {
    const p = fitPool(mixCounts(n, opts.mix), have)
    if (cost(p.got) <= budget) plan = p
  }
  // time left over: one more question while one fits, of the length furthest below its share (the shortest when none is)
  const counts = { ...plan.got }
  const used = () => counts.short + counts.medium + counts.long
  const share = (l: QuestionLength) => opts.mix[LENGTHS.indexOf(l)] / (opts.mix[0] + opts.mix[1] + opts.mix[2] || 1)
  for (;;) {
    if (used() === 0 || used() >= most) break
    const n = used() + 1
    const next = [...LENGTHS]
      .sort((a, b) => counts[a] - share(a) * n - (counts[b] - share(b) * n) || LENGTHS.indexOf(a) - LENGTHS.indexOf(b))
      .find((l) => counts[l] < have[l] && cost(counts) + secondsOf(l) <= budget)
    if (!next) break
    counts[next]++
  }

  // which questions: the lengths taken in turn, so sections spread across all of them
  const rnd = random(opts.seed)
  const tie = new Map(pool.map((q) => [q.key, rnd()]))
  const perSection = new Map<string, number>()
  const left: Record<QuestionLength, QuizCandidate[]> = { short: [], medium: [], long: [] }
  for (const q of pool) left[lengthOf(q)].push(q)
  const need = { ...counts }
  const picked = new Set<string>()
  while (LENGTHS.some((l) => need[l] > 0)) {
    for (const l of LENGTHS) {
      if (need[l] <= 0) continue
      const best = [...left[l]].sort((a, b) => Number(!!b.star) - Number(!!a.star) || (perSection.get(a.section) ?? 0) - (perSection.get(b.section) ?? 0) || tie.get(a.key)! - tie.get(b.key)!)[0]
      left[l] = left[l].filter((q) => q !== best)
      picked.add(best.key)
      perSection.set(best.section, (perSection.get(best.section) ?? 0) + 1)
      need[l]--
    }
  }
  const keys = pool.filter((q) => picked.has(q.key)).map((q) => q.key)
  const seconds = cost(counts)

  // a length that ran short (not said when every question of the pool is ticked anyway)
  for (const l of keys.length < pool.length ? LENGTHS : []) {
    const took = plan.swaps.filter(([w]) => w === l)
    if (!took.length) continue
    const by = took.map(([, x, k]) => `${k} ${LENGTH_WORD[x]}`).join(' and ')
    notes.push(`${have[l] ? `Only ${have[l]}` : 'No'} ${LENGTH_WORD[l]} question${have[l] === 1 ? '' : 's'} to choose from: ${by} instead.`)
  }
  const roomLeft = budget - seconds >= secondsOf('short')
  if (pool.length === 0) notes.push('There are no questions to choose from.')
  else if (keys.length === 0) notes.push(opts.max <= 0 ? 'The plan is full: untick something first.' : `${opts.minutes} minutes is too short for one question.`)
  else if (keys.length === pool.length && roomLeft) notes.push(`All ${pool.length} questions are ticked, ${minutesText(seconds)}: fewer than ${opts.minutes} minutes.`)
  else if (keys.length === opts.max && roomLeft) notes.push(`A plan holds at most ${PLAN_MAX} items, so the quiz stops at ${plural(keys.length, 'question')} (${minutesText(seconds)}).`)
  return { keys, counts, seconds, notes }
}

/** A seed for Shuffle (a different pick each press). */
export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31)
