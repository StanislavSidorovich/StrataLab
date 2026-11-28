// How a student's query result is turned into one comparable fingerprint (homework test, question kind `write`). The lecturer's browser
// runs the reference query when the test is made and stores the hash; the student's browser hashes its own result and sends it; the
// server only compares the two hashes (supabase/0004_homework.sql). Pure: no DuckDB, no fetch.
//
// Rules: column NAMES do not matter (only the number of columns and their order); a number, or text that is a plain number
// (DECIMAL arrives as text), is rounded to 2 decimals; other text is trimmed (case is kept); NULL is its own sign, different from
// an empty text; rows are sorted unless the question says the order matters (`ordered`); only the first 1000 rows are read.
import { readsOnly } from './plan'

export const HOME_ROW_LIMIT = 1000
export const HOME_QUERY_TIMEOUT_MS = 10_000

export type HomeCell = string | number | boolean | bigint | null | undefined

const NUMBER_TEXT = /^[+-]?\d+(?:\.\d+)?$/

/** One value as a token: `N` (NULL), `n<number>`, `b<0|1>` or `s<text>`; the tag keeps 1 (number) apart from '1x' and NULL from 'N'. */
export function normalizeCell(v: HomeCell): string {
  if (v === null || v === undefined) return 'N'
  if (typeof v === 'boolean') return v ? 'b1' : 'b0'
  let num: number | null = null
  if (typeof v === 'number') num = v
  else if (typeof v === 'bigint') num = Number(v)
  else if (NUMBER_TEXT.test(v.trim())) num = Number(v.trim())
  if (num !== null && Number.isFinite(num)) {
    const r = Math.round((num + Number.EPSILON * Math.sign(num)) * 100) / 100
    return 'n' + String(r === 0 ? 0 : r)
  }
  return 's' + String(v).trim()
}

/** The text that is hashed: the column count, then one line per row (sorted unless `ordered`). */
export function normalizeResult(res: { header: readonly string[]; rows: readonly (readonly HomeCell[])[] }, ordered: boolean): string {
  const lines = res.rows.slice(0, HOME_ROW_LIMIT).map((r) => r.map(normalizeCell).join('\u001f'))
  if (!ordered) lines.sort()
  return `${res.header.length}\u001e${lines.join('\n')}`
}

/** SHA-256 as 64 lower-case hex characters. */
export async function sha256Hex(text: string, subtle: SubtleCrypto | null = globalThis.crypto?.subtle ?? null): Promise<string> {
  if (!subtle) throw new Error('This browser cannot compute the check (no crypto.subtle). Open the page over https.')
  const buf = await subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const resultHash = (res: Parameters<typeof normalizeResult>[0], ordered: boolean): Promise<string> => sha256Hex(normalizeResult(res, ordered))

/** SQL without comments and with string literals emptied, so a word inside them is not a use. */
const bare = (sql: string) => sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""')

/** Is the text only SELECT statements (WITH … SELECT included), none of which writes (INSERT, UPDATE, DROP, SELECT … INTO …)? Empty is not. */
export function onlySelect(sql: string): boolean {
  const statements = bare(sql).split(';').map((s) => s.trim()).filter(Boolean)
  if (statements.length === 0) return false
  return statements.every((s) => /^\(*\s*(select|with)\b/i.test(s) && !/\binto\b/i.test(s) && readsOnly(s))
}

/** Does the text name the Kaiyo dataset (`quaera.`)? The homework runs on the demo shop only: that dataset is large. */
export const namesKaiyo = (sql: string): boolean => /\bquaera\s*\./i.test(bare(sql))
