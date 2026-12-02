// The fetch calls of the homework test: the six functions of supabase/0004_homework.sql through the same `rpc` as phone voting
// (plain fetch, 8 s timeout). Every answer from the server is checked for its shape before the screens use it.
import { ApiError, rpc } from './voteApi'

type Fetch = typeof fetch

export const HOME_LIMITS = { browsers: 500, retries: 20, testDays: 30, maxDays: 90, sqlChars: 4000, nameChars: 60, titleChars: 80, perHour: 30 } as const

/** write: `pasted` is the editor's signal that most of the query was pasted (true / false; absent in answers of older pages) */
export type HomeAnswer = string | string[] | { sql: string; hash: string; pasted?: boolean }
export type HomeKey = { kind: 'choice'; right: string } | { kind: 'tap' | 'type'; accept: string[][] } | { kind: 'write'; hash: string }
export type SubmitError = 'closed' | 'unknown' | 'full' | 'bad' | 'limit'
export type SubmitResult = { ok: true; correct: boolean; first: boolean; retries: number } | { ok: false; error: SubmitError }

/** When students are shown the right answers (supabase/0005_homework_reveal.sql): never, after a student answered every scored question, or once the test is closed. */
export type RevealMode = 'never' | 'finish' | 'close'
export const REVEAL_MODES: readonly { mode: RevealMode; label: string; note: string }[] = [
  { mode: 'never', label: 'never', note: 'Students see whether they were right and why, but never the right answer.' },
  { mode: 'finish', label: 'after the student finishes', note: 'A student sees the right answers after answering every scored question.' },
  { mode: 'close', label: 'after I close the test', note: 'Everybody sees the right answers once you close the test or its last day passes.' },
]
export const DEFAULT_REVEAL: RevealMode = 'close'
export const isRevealMode = (x: unknown): x is RevealMode => x === 'never' || x === 'finish' || x === 'close'

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

export interface CreatedTest {
  code: string
  secret: string
}

/** Makes a test. Throws ApiError `busy` (30 tests an hour), or `server` for a refusal of the arguments. */
export async function createTest(a: { set: string; title: string; closesAt: Date | null; key: Record<string, HomeKey>; scored: string[] }, f?: Fetch): Promise<CreatedTest> {
  const r = await rpc('home_create', { p_set: a.set, p_title: a.title, p_closes_at: a.closesAt ? a.closesAt.toISOString() : null, p_key: a.key, p_scored: a.scored }, f)
  if (isObj(r) && r.error === 'busy') throw new ApiError('busy')
  if (!isObj(r) || typeof r.code !== 'string' || typeof r.secret !== 'string') throw new ApiError('server', isObj(r) && typeof r.error === 'string' ? String(r.error) : 'no test')
  return { code: r.code, secret: r.secret }
}

export interface TestStatus {
  title: string
  set: string
  closed: boolean
  closesAt: string
  /** the rule for showing right answers; absent while 0005 has not been run (then none are shown) */
  reveal?: RevealMode
}

/** What anyone with the code sees; null for an unknown code. */
export async function testStatus(code: string, f?: Fetch): Promise<TestStatus | null> {
  const r = await rpc('home_status', { p_code: code }, f)
  if (!isObj(r)) return null
  if (typeof r.title !== 'string' || typeof r.set !== 'string') return null
  return { title: r.title, set: r.set, closed: r.closed === true, closesAt: typeof r.closes_at === 'string' ? r.closes_at : '', reveal: isRevealMode(r.reveal) ? r.reveal : undefined }
}

export type JoinResult = 'ok' | 'closed' | 'unknown' | 'full' | 'bad'

export async function joinTest(code: string, token: string, name: string, f?: Fetch): Promise<JoinResult> {
  const r = await rpc('home_join', { p_code: code, p_token: token, p_name: name.trim() === '' ? null : name.trim() }, f)
  if (isObj(r) && r.ok === true) return 'ok'
  const e = isObj(r) ? r.error : null
  return e === 'closed' || e === 'unknown' || e === 'full' ? e : 'bad'
}

/** Sends one answer. The server judges; network trouble throws ApiError (the caller queues the answer). */
export async function submitAnswer(code: string, token: string, qKey: string, answer: HomeAnswer, f?: Fetch): Promise<SubmitResult> {
  const r = await rpc('home_submit', { p_code: code, p_token: token, p_q_key: qKey, p_answer: answer }, f)
  if (!isObj(r)) throw new ApiError('server', 'unreadable answer')
  if (typeof r.error === 'string') {
    const e = r.error
    return { ok: false, error: e === 'closed' || e === 'unknown' || e === 'full' || e === 'limit' ? e : 'bad' }
  }
  if (typeof r.correct !== 'boolean' || typeof r.first !== 'boolean' || typeof r.retries !== 'number') throw new ApiError('server', 'unreadable answer')
  // a server that still sends `right` (0004) is not listened to: right answers are shown only when home_answers_reveal allows it
  return { ok: true, correct: r.correct, first: r.first, retries: r.retries }
}

export interface QuestionStats {
  q_key: string
  n: number
  right: number
  share: number | null
  top_wrong: { answer: string; count: number; example: string }[]
  /** 0005 (absent or 0 before it): answers that carry the paste signal, how many of them were mostly pasted, median seconds from joining to the first answer */
  pasted_n?: number
  pasted?: number
  median_s?: number | null
}

export interface HomeStats {
  title: string
  set: string
  closed: boolean
  closes_at: string
  students: number
  started: number
  finished: number
  scored: string[]
  questions: QuestionStats[]
  distribution: { score: number; students: number }[]
  rows: { name: string; student: string; q_key: string; answer: string; correct: boolean; at: string; retries: number; pasted?: boolean | null }[]
  /** every browser that opened the test, also those that never answered (supabase/0006; absent before it). `student`: the first 8
   *  characters of the browser's token (4 before 0006, in `rows` too: then two browsers may share one) */
  roster?: { name: string; student: string; joined: string }[]
}

/** The lecturer's numbers; null for a wrong code or key. (The screen is part 2; the call is here so the function is covered by tests.) */
export async function fetchStats(code: string, secret: string, f?: Fetch): Promise<HomeStats | null> {
  const r = await rpc('home_stats', { p_code: code, p_secret: secret }, f)
  if (!isObj(r) || !Array.isArray(r.questions) || !Array.isArray(r.distribution) || !Array.isArray(r.rows)) return null
  return r as unknown as HomeStats
}

export async function closeTest(code: string, secret: string, closed: boolean, f?: Fetch): Promise<'ok' | 'unknown' | 'invalid'> {
  const r = await rpc('home_close', { p_code: code, p_secret: secret, p_closed: closed }, f)
  return r === 'ok' || r === 'unknown' ? r : 'invalid'
}

/** The lecturer sets when right answers are shown. 'unknown' = wrong key. Throws ApiError `not-set-up` while 0005 has not been run. */
export async function setReveal(code: string, secret: string, mode: RevealMode, f?: Fetch): Promise<'ok' | 'unknown' | 'invalid'> {
  const r = await rpc('home_set_reveal', { p_code: code, p_secret: secret, p_reveal: mode }, f)
  return r === 'ok' || r === 'unknown' ? r : 'invalid'
}

/** The right answers a student's browser may see: a letter, the accepted words of the gaps, or null (a query to write: the page shows its reference). */
export type RightAnswer = string | string[] | null

export interface HomeReveal {
  allowed: boolean
  mode: RevealMode
  answers: Record<string, RightAnswer>
}

/** Asks the server whether this browser may see the right answers (0005). null: unknown test or an unreadable answer. Throws ApiError (`not-set-up` before 0005). */
export async function fetchReveal(code: string, token: string, f?: Fetch): Promise<HomeReveal | null> {
  const r = await rpc('home_answers_reveal', { p_code: code, p_token: token }, f)
  if (!isObj(r) || typeof r.allowed !== 'boolean' || !isRevealMode(r.mode)) return null
  const answers: Record<string, RightAnswer> = {}
  if (r.allowed && isObj(r.answers))
    for (const [k, v] of Object.entries(r.answers)) answers[k] = typeof v === 'string' ? v : Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null
  return { allowed: r.allowed, mode: r.mode, answers }
}
