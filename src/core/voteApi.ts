// The fetch calls of phone voting: plain `fetch` to Supabase's `/rest/v1/rpc/<function>`, no supabase-js, an 8 s timeout, errors
// sorted into the few kinds the screens speak about. The functions are in supabase/0001_lesson_voting.sql.
import type { Letter } from './lesson'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './voteConfig'
import { parseFillRows, type FillRow } from './lessonFill'
import { parseNumberResult, parseScores, type NumberResult, type ScoresData } from './lessonScores'
import { REQUEST_TIMEOUT_MS, parseRoomState, parseSummary, type Counts, type RoomState } from './voting'

export type ApiErrorKind = 'network' | 'not-set-up' | 'busy' | 'server'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  constructor(kind: ApiErrorKind, message?: string) {
    super(message ?? kind)
    this.kind = kind
  }
}

type Fetch = typeof fetch

/** Calls one SQL function and gives its JSON result. 404 (the function is not there yet) is `not-set-up`; no answer in time is `network`. */
export async function rpc(fn: string, args: Record<string, unknown>, f: Fetch = (...a) => fetch(...a), timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  let res: Response
  try {
    res = await f(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` },
      body: JSON.stringify(args),
      signal: ctl.signal,
    })
  } catch {
    throw new ApiError('network')
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 404) throw new ApiError('not-set-up')
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    if (/PGRST202|Could not find the function|42883/.test(body)) throw new ApiError('not-set-up')
    throw new ApiError('server', body.slice(0, 200))
  }
  try {
    return await res.json()
  } catch {
    throw new ApiError('server', 'unreadable answer')
  }
}

export interface CreatedRoom {
  code: string
  secret: string
}

export async function createRoom(f?: Fetch): Promise<CreatedRoom> {
  const r = (await rpc('lesson_create_room', {}, f)) as { code?: unknown; secret?: unknown; error?: unknown } | null
  if (r && r.error === 'busy') throw new ApiError('busy')
  if (!r || typeof r.code !== 'string' || typeof r.secret !== 'string') throw new ApiError('server', 'no room')
  return { code: r.code, secret: r.secret }
}

export const setQuestion = (code: string, secret: string, key: string | null, label: string | null, f?: Fetch) => rpc('lesson_set_question', { p_code: code, p_secret: secret, p_q_key: key, p_q_label: label }, f)

export const revealQuestion = (code: string, secret: string, key: string, f?: Fetch) => rpc('lesson_reveal', { p_code: code, p_secret: secret, p_q_key: key }, f)

export async function roomState(code: string, f?: Fetch): Promise<RoomState | null> {
  return parseRoomState(await rpc('lesson_room_state', { p_code: code }, f))
}

/** Counts of every question the room has had votes on; null when the function is not in the project yet (0002 not run). */
export async function roomSummary(code: string, f?: Fetch): Promise<Record<string, Counts> | null> {
  try {
    return parseSummary(await rpc('lesson_room_summary', { p_code: code }, f)) ?? {}
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'not-set-up') return null
    throw e
  }
}

/** The teacher's read of fill answers (0003): one row per distinct set of answers; `key` null reads every question. Throws not-set-up while 0003 has not been run. */
export async function fillRead(code: string, secret: string, key: string | null, f?: Fetch): Promise<FillRow[]> {
  const raw = await rpc('lesson_fill_read', { p_code: code, p_secret: secret, p_q_key: key }, f)
  if (raw === null) return [] // an unknown room or a wrong secret: the room poll tells the teacher
  return parseFillRows(raw) ?? []
}

/** A phone sends its answers to a fill question (0003). */
export async function castFill(code: string, key: string, token: string, answers: string[], f?: Fetch): Promise<CastResult | 'invalid'> {
  const r = await rpc('lesson_cast_fill', { p_code: code, p_q_key: key, p_token: token, p_answers: answers }, f)
  return r === 'ok' || r === 'closed' || r === 'room_full' || r === 'too_many_changes' || r === 'invalid' ? r : 'unknown'
}

export type CastResult = 'ok' | 'closed' | 'unknown' | 'room_full' | 'too_many_changes'

export async function castVote(code: string, key: string, token: string, letter: Letter, f?: Fetch): Promise<CastResult> {
  const r = await rpc('lesson_cast_vote', { p_code: code, p_q_key: key, p_token: token, p_letter: letter }, f)
  return r === 'ok' || r === 'closed' || r === 'room_full' || r === 'too_many_changes' ? r : 'unknown'
}

// ------------------------------------------------------------------ student numbers and nicknames (supabase/0007, 0008)

/** A phone gives its nickname for a room (0008). */
export async function setNickname(code: string, token: string, nickname: string, f?: Fetch): Promise<NumberResult> {
  return parseNumberResult(await rpc('lesson_set_nickname', { p_code: code, p_token: token, p_nickname: nickname }, f))
}

/** Throws not-set-up while 0008 has not been run (with it, the function just refuses the nulls). */
export async function checkNicknames(f?: Fetch): Promise<void> {
  await rpc('lesson_set_nickname', { p_code: null, p_token: null, p_nickname: null }, f)
}

/** The teacher turns "ask for student number" on for a room. Throws not-set-up while 0007 has not been run. */
export async function setAskNumber(code: string, secret: string, ask: boolean, f?: Fetch): Promise<boolean> {
  return (await rpc('lesson_set_ask_number', { p_code: code, p_secret: secret, p_ask: ask }, f)) === 'ok'
}

/** A phone gives its student number for a room. */
export async function setNumber(code: string, token: string, number: string, f?: Fetch): Promise<NumberResult> {
  return parseNumberResult(await rpc('lesson_set_number', { p_code: code, p_token: token, p_number: number }, f))
}

/** The teacher's scores read (needs the room's secret); null for an unknown room or a wrong secret. Throws not-set-up without 0007. */
export async function readScores(code: string, secret: string, f?: Fetch): Promise<ScoresData | null> {
  return parseScores(await rpc('lesson_scores', { p_code: code, p_secret: secret }, f))
}
