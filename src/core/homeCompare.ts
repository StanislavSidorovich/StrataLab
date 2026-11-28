// Student's result against the expected one, in words (the "Difference" line under a write-the-query answer). Pure.
import { normalizeCell, type HomeCell } from './homeNormalize'

export interface Table {
  header: readonly string[]
  rows: readonly (readonly HomeCell[])[]
  more?: boolean
}

export interface RowDiff {
  /** rows of the student's result that are not in the expected one (as many times as they are extra) */
  extra: number
  /** expected rows the student's result lacks */
  missing: number
  sameColumns: boolean
  /** the same rows, in another order (only said when the order matters) */
  orderOnly: boolean
  same: boolean
}

const key = (r: readonly HomeCell[]) => r.map(normalizeCell).join('\u001f')

export function compareRows(mine: Table, expected: Table, ordered: boolean): RowDiff {
  const sameColumns = mine.header.length === expected.header.length
  const pool = new Map<string, number>()
  for (const r of expected.rows) pool.set(key(r), (pool.get(key(r)) ?? 0) + 1)
  let extra = 0
  for (const r of mine.rows) {
    const k = key(r)
    const n = pool.get(k) ?? 0
    if (n > 0) pool.set(k, n - 1)
    else extra++
  }
  let missing = 0
  for (const n of pool.values()) missing += n
  const sameRows = sameColumns && extra === 0 && missing === 0
  const orderOnly = sameRows && ordered && mine.rows.some((r, i) => key(r) !== key(expected.rows[i]))
  return { extra, missing, sameColumns, orderOnly, same: sameRows && !orderOnly }
}

const rows = (n: number) => `${n.toLocaleString('en-US')} row${n === 1 ? '' : 's'}`

/** One or two sentences about the difference; '' when there is none. */
export function describeDiff(mine: Table, expected: Table, d: RowDiff): string {
  if (d.same) return ''
  if (!d.sameColumns) return `Your result has ${mine.header.length} column${mine.header.length === 1 ? '' : 's'}, the expected one has ${expected.header.length}.`
  if (d.orderOnly) return 'The rows are the same, but in another order. The question says how they must be sorted.'
  const parts: string[] = []
  if (d.extra > 0) parts.push(`${rows(d.extra)} in your result should not be there`)
  if (d.missing > 0) parts.push(`${rows(d.missing)} ${d.missing === 1 ? 'is' : 'are'} missing`)
  if (mine.rows.length === 0) return `Your result is empty: expected ${rows(expected.rows.length)}.`
  return parts.join('; ') + '.'
}
