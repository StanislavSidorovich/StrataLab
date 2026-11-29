// What the homework test keeps in the student's browser (`lab.home.<CODE>`): a random token, the name, the answers given and what
// the server said about each, and a queue of answers that could not be sent yet. Also the sending itself: one answer goes out, the
// server judges, and without the server's word nothing is shown as right or wrong (the answer waits in the queue). Pure apart from
// the injected store and fetch. A store that throws (blocked localStorage) keeps everything in memory for this page load.
import { ApiError } from './voteApi'
import { joinTest, submitAnswer, type HomeAnswer, type SubmitError } from './homeApi'
import { newToken, type Store } from './voteStorage'

export const HOME_KEY_PREFIX = 'lab.home.'
export const HOME_TESTS_KEY = 'lab.homeTests'

export interface LocalAnswer {
  /** the last answer sent (what the screen shows again) */
  answer: HomeAnswer
  /** the query text of the last attempt, for "Open my queries in Lab" */
  sql: string
  /** the server's verdict on the last attempt */
  correct: boolean
  /** true when that attempt is the one that counts */
  counted: boolean
  retries: number
  /** write: the page's reason for a wrong answer that matched a trap or only differs in order (kept so a reload shows it again) */
  why?: string
}

export interface QueuedAnswer {
  q: string
  answer: HomeAnswer
  sql: string
}

export interface HomeLocal {
  token: string
  name: string
  /** the server knows this browser (home_join went through) */
  joined: boolean
  answers: Record<string, LocalAnswer>
  /** the verdict of the answer that counts, per question (never changed by a retry) */
  first: Record<string, boolean>
  queue: QueuedAnswer[]
  flags: Record<string, boolean>
  startedAt: number
}

export const freshLocal = (make: () => string = newToken, now = Date.now()): HomeLocal => ({ token: make(), name: '', joined: false, answers: {}, first: {}, queue: [], flags: {}, startedAt: now })

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const okAnswer = (a: unknown): a is HomeAnswer => typeof a === 'string' || (Array.isArray(a) && a.every((x) => typeof x === 'string')) || (isObj(a) && typeof a.sql === 'string' && typeof a.hash === 'string')

/** Reads the saved text defensively: anything damaged is dropped, a missing or bad token is made again. */
export function parseLocal(text: string | null, make: () => string = newToken): HomeLocal {
  const out = freshLocal(make)
  if (!text) return out
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return out
  }
  if (!isObj(raw)) return out
  if (typeof raw.token === 'string' && UUID.test(raw.token)) out.token = raw.token
  else return out
  if (typeof raw.name === 'string') out.name = raw.name.slice(0, 60)
  out.joined = raw.joined === true
  if (typeof raw.startedAt === 'number') out.startedAt = raw.startedAt
  if (isObj(raw.answers))
    for (const [k, v] of Object.entries(raw.answers))
      if (isObj(v) && okAnswer(v.answer) && typeof v.correct === 'boolean')
        out.answers[k] = { answer: v.answer, sql: typeof v.sql === 'string' ? v.sql : '', correct: v.correct, counted: v.counted === true, retries: typeof v.retries === 'number' ? v.retries : 0, ...(typeof v.why === 'string' && v.why ? { why: v.why.slice(0, 600) } : {}) }
  if (isObj(raw.first)) for (const [k, v] of Object.entries(raw.first)) if (typeof v === 'boolean') out.first[k] = v
  if (Array.isArray(raw.queue)) for (const q of raw.queue) if (isObj(q) && typeof q.q === 'string' && okAnswer(q.answer)) out.queue.push({ q: q.q, answer: q.answer, sql: typeof q.sql === 'string' ? q.sql : '' })
  if (isObj(raw.flags)) for (const [k, v] of Object.entries(raw.flags)) if (v === true) out.flags[k] = true
  return out
}

export const loadLocal = (store: Store, code: string): HomeLocal => parseLocal(store.get(HOME_KEY_PREFIX + code))
/** false when the browser would not keep it (it is then held in memory for this page load only) */
export const saveLocal = (store: Store, code: string, l: HomeLocal): boolean => store.set(HOME_KEY_PREFIX + code, JSON.stringify(l))

export type Outcome = { kind: 'result' } | { kind: 'queued' } | { kind: 'refused'; error: SubmitError } | { kind: 'not-set-up' }

type Fetch = typeof fetch

function enqueue(l: HomeLocal, q: string, answer: HomeAnswer, sql: string): HomeLocal {
  // one waiting answer per question, the first one: it is the one that counts when it is finally sent
  return l.queue.some((x) => x.q === q) ? l : { ...l, queue: [...l.queue, { q, answer, sql }] }
}

/** Joins when the server has not seen this browser yet; a failure is not an error here (home_submit joins too). */
async function ensureJoined(code: string, l: HomeLocal, f?: Fetch): Promise<HomeLocal> {
  if (l.joined) return l
  try {
    const r = await joinTest(code, l.token, l.name, f)
    return r === 'ok' ? { ...l, joined: true } : l
  } catch {
    return l
  }
}

/**
 * Sends one answer. The result is stored with the server's verdict; with no reply (network, a server error) the answer is queued and
 * nothing is said about right or wrong. A refusal from the server (closed, unknown, full, limit) is passed on and not queued.
 */
export async function sendAnswer(code: string, l0: HomeLocal, q: string, answer: HomeAnswer, sql: string, f?: Fetch): Promise<{ local: HomeLocal; outcome: Outcome }> {
  let l = await ensureJoined(code, l0, f)
  try {
    const r = await submitAnswer(code, l.token, q, answer, f)
    if (!r.ok) return { local: { ...l, queue: l.queue.filter((x) => x.q !== q) }, outcome: { kind: 'refused', error: r.error } }
    l = { ...l, joined: true, queue: l.queue.filter((x) => x.q !== q), answers: { ...l.answers, [q]: { answer, sql, correct: r.correct, counted: r.first, retries: r.retries } } }
    if (r.first) l = { ...l, first: { ...l.first, [q]: r.correct } }
    return { local: l, outcome: { kind: 'result' } }
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'not-set-up') return { local: l, outcome: { kind: 'not-set-up' } }
    return { local: enqueue(l, q, answer, sql), outcome: { kind: 'queued' } }
  }
}

/** Sends the waiting answers in order; stops at the first one that gets no reply. `closed` when the server says the test is over. */
export async function flushQueue(code: string, l0: HomeLocal, f?: Fetch): Promise<{ local: HomeLocal; closed: boolean; sent: number }> {
  let l = l0
  let sent = 0
  for (const w of l0.queue) {
    const { local, outcome } = await sendAnswer(code, l, w.q, w.answer, w.sql, f)
    l = local
    if (outcome.kind === 'queued' || outcome.kind === 'not-set-up') break
    if (outcome.kind === 'refused' && (outcome.error === 'closed' || outcome.error === 'unknown')) return { local: { ...l, queue: [] }, closed: true, sent }
    sent++
  }
  return { local: l, closed: false, sent }
}

// ----------------------------------------------------------------------------------------------- the lecturer's list of tests

export interface MyTest {
  code: string
  secret: string
  title: string
  set: string
  createdAt: number
  closesAt: string
}

export function loadMyTests(store: Store): MyTest[] {
  try {
    const raw = JSON.parse(store.get(HOME_TESTS_KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .filter((t): t is MyTest => isObj(t) && typeof t.code === 'string' && typeof t.secret === 'string' && typeof t.title === 'string' && typeof t.set === 'string')
      .map((t) => ({ code: t.code, secret: t.secret, title: t.title, set: t.set, createdAt: typeof t.createdAt === 'number' ? t.createdAt : 0, closesAt: typeof t.closesAt === 'string' ? t.closesAt : '' }))
  } catch {
    return []
  }
}

/** Remembers a test (newest first, one per code, at most 50). false when the browser would not keep it. */
export function rememberTest(store: Store, t: MyTest): boolean {
  const list = [t, ...loadMyTests(store).filter((x) => x.code !== t.code)].slice(0, 50)
  return store.set(HOME_TESTS_KEY, JSON.stringify(list))
}
