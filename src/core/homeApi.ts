// The fetch calls of the homework test: the six functions of supabase/0004_homework.sql through the same `rpc` as phone voting
// (plain fetch, 8 s timeout). Every answer from the server is checked for its shape before the screens use it.
import { ApiError, rpc } from './voteApi'

type Fetch = typeof fetch

export const HOME_LIMITS = { browsers: 500, retries: 20, testDays: 30, maxDays: 90, sqlChars: 4000, nameChars: 60, titleChars: 80, perHour: 30 } as const

export type HomeAnswer = string | string[] | { sql: string; hash: string }
export type HomeKey = { kind: 'choice'; right: string } | { kind: 'tap' | 'type'; accept: string[][] } | { kind: 'write'; hash: string }
export type SubmitError = 'closed' | 'unknown' | 'full' | 'bad' | 'limit'
export type SubmitResult = { ok: true; correct: boolean; first: boolean; retries: number; right?: string | string[] } | { ok: false; error: SubmitError }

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
}

/** What anyone with the code sees; null for an unknown code. */
export async function testStatus(code: string, f?: Fetch): Promise<TestStatus | null> {
  const r = await rpc('home_status', { p_code: code }, f)
  if (!isObj(r)) return null
  if (typeof r.title !== 'string' || typeof r.set !== 'string') return null
  return { title: r.title, set: r.set, closed: r.closed === true, closesAt: typeof r.closes_at === 'string' ? r.closes_at : '' }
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
  const right = typeof r.right === 'string' ? r.right : Array.isArray(r.right) && r.right.every((x) => typeof x === 'string') ? (r.right as string[]) : undefined
  return { ok: true, correct: r.correct, first: r.first, retries: r.retries, right }
}

export interface QuestionStats {
  q_key: string
  n: number
  right: number
  share: number | null
  top_wrong: { answer: string; count: number; example: string }[]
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
  rows: { name: string; student: string; q_key: string; answer: string; correct: boolean; at: string; retries: number }[]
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
