// "Fix the query" in a live lesson (plan items x<n>): the rules both sides share. Pure.
// The phone checks the answer itself and, when the rows match, sends the existing vote RPC with the letter A under the step's key
// (no new server function): the teacher counts the A votes of that key as "solved". A wrong Check sends nothing.
import { compareResults, describeVerdict, type ResultData } from './check'
import type { DeviceAnswers } from './lessonScores'

export interface FixQuestion {
  /** x1, x2: the plan item and the room's question key */
  id: string
  topic: string
  question: string
  /** the broken query the editor opens with */
  start: string
  hint: string
  /** whether the order of the rows counts */
  ordered: boolean
  /** the rows the repaired query gives */
  expected: ResultData
}

/** The letter a phone sends when its query is right. */
export const SOLVED_LETTER = 'A'

/** The number of a fix step's key (`x2` → 2); null for any other key. */
export function fixNumber(key: string | null | undefined): number | null {
  const m = /^x(\d{1,4})$/.exec(key ?? '')
  return m && Number(m[1]) > 0 ? Number(m[1]) : null
}

/** The right query: the broken one with its one word replaced (the first time it appears). */
export const fixedQuery = (start: string, from: string, to: string): string => start.replace(new RegExp(`\\b${from}\\b`), to)

/** Phone keyboards turn quotes into typographic ones ("smart punctuation"): SQL needs the straight ones. */
export const straightQuotes = (sql: string): string => sql.replace(/[‘’‛′]/g, "'").replace(/[“”‟″]/g, '"')

const bare = (sql: string): string => sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''")

/** Why a text is not run on the phone, or null: it must be one SELECT (the phone's own tables stay as they are). */
export function fixRefusal(sql: string): string | null {
  const code = bare(straightQuotes(sql)).trim().replace(/;[\s;]*$/, '')
  if (!code) return 'Type a query first.'
  if (!/^\(*\s*(?:select|with)\b/i.test(code)) return 'Only a SELECT query runs here.'
  if (code.includes(';')) return 'One query at a time: remove the text after the first ";".'
  return null
}

/** T-SQL spellings DuckDB does not read by itself: only then does the phone download the T-SQL translator. */
export const needsTranslator = (sql: string): boolean => /\btop\b\s*\(?\s*\d|\[[^\]\n]*\]|\bN'|\b(?:isnull|len|getdate|charindex|datepart|dateadd|datediff)\s*\(/i.test(sql)

export type FixVerdict = { ok: true } | { ok: false; text: string }

const squash = (sql: string) => sql.replace(/\s+/g, ' ').trim().toLowerCase()

export function checkFix(got: ResultData, q: FixQuestion, sql: string): FixVerdict {
  const v = compareResults(got, q.expected, q.ordered)
  if (v.ok) return { ok: true }
  return { ok: false, text: squash(sql) === squash(q.start) ? 'This is still the starting query. Change one word.' : describeVerdict(v).title }
}

// ------------------------------------------------------------------ what the phone keeps

export interface FixDraft {
  sql: string
  solved: boolean
}

/** The drafts of one room: `{ code, steps: { x1: {sql, solved} } }`; another room's drafts are not this room's. */
export function readDraft(raw: string | null, code: string, key: string): FixDraft | null {
  try {
    const p = raw ? JSON.parse(raw) : null
    const d = p && p.code === code ? p.steps?.[key] : null
    return d && typeof d.sql === 'string' ? { sql: d.sql, solved: d.solved === true } : null
  } catch {
    return null
  }
}

export function writeDraft(raw: string | null, code: string, key: string, draft: FixDraft): string {
  let steps: Record<string, FixDraft> = {}
  try {
    const p = raw ? JSON.parse(raw) : null
    if (p && p.code === code && p.steps && typeof p.steps === 'object') steps = p.steps
  } catch {
    /* start again */
  }
  return JSON.stringify({ code, steps: { ...steps, [key]: draft } })
}

// ------------------------------------------------------------------ the teacher's counter

export interface FixSolved {
  solved: number
  /** the nicknames in the room; null when the room does not ask for them */
  total: number | null
  /** the nicknames of the first three who solved it, in order */
  first: string[]
}

/**
 * `countA`: the room's count of A votes on the step (every phone). `devices`: the phones that gave a nickname, with their votes; null
 * when that cannot be read. Two phones with one nickname are two people ("Ana", "Ana (2)"), as on the results slide.
 */
export function fixSolved(key: string, devices: readonly DeviceAnswers[] | null, countA: number): FixSolved {
  const names = new Set<string>()
  const solvers: { name: string; at: number; device: number }[] = []
  for (const d of [...(devices ?? [])].sort((a, b) => a.joined - b.joined || a.device - b.device)) {
    let name = d.number
    for (let n = 2; names.has(name); n++) name = `${d.number} (${n})`
    names.add(name)
    const vote = d.votes.find((v) => v.q === key && v.a === SOLVED_LETTER)
    if (vote) solvers.push({ name, at: vote.at, device: d.device })
  }
  solvers.sort((a, b) => a.at - b.at || a.device - b.device)
  const solved = Math.max(countA, solvers.length)
  return { solved, total: names.size ? Math.max(names.size, solved) : null, first: solvers.slice(0, 3).map((s) => s.name) }
}

export const solvedText = (s: Pick<FixSolved, 'solved' | 'total'>): string => `Solved: ${s.solved.toLocaleString('en-US')}${s.total === null ? '' : ` of ${s.total.toLocaleString('en-US')}`}`
