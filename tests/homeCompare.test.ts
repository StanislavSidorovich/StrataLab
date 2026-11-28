import { describe, expect, it } from 'vitest'
import { compareRows, describeDiff } from '../src/core/homeCompare'
import { closesAtFor, linksFile } from '../src/core/homeLink'

const T = (header: string[], rows: (string | number | null)[][]) => ({ header, rows })
const exp = T(['id', 'name'], [[1, 'Al'], [2, 'Bo'], [3, null]])
const say = (m: ReturnType<typeof T>, ordered = true) => describeDiff(m, exp, compareRows(m, exp, ordered))

describe('comparing a result with the expected one', () => {
  it('says nothing when they match, whatever the column names and number format', () => {
    const d = compareRows(T(['A', 'B'], [['1.00', 'Al'], [2, 'Bo'], [3, null]]), exp, true)
    expect(d.same).toBe(true)
    expect(say(T(['x', 'y'], exp.rows as never))).toBe('')
  })
  it('counts extra and missing rows', () => {
    expect(say(T(['id', 'name'], [[1, 'Al'], [2, 'Bo'], [3, null], [4, 'Cy'], [5, 'Di']]))).toBe('2 rows in your result should not be there.')
    expect(say(T(['id', 'name'], [[1, 'Al']]))).toBe('2 rows are missing.')
    expect(say(T(['id', 'name'], [[1, 'Al'], [9, 'Zed'], [3, null]]))).toBe('1 row in your result should not be there; 1 row is missing.')
  })
  it('a repeated row is extra, a result with another number of columns is said so, an empty one too', () => {
    expect(say(T(['id', 'name'], [[1, 'Al'], [1, 'Al'], [2, 'Bo'], [3, null]]))).toBe('1 row in your result should not be there.')
    expect(say(T(['id'], [[1], [2], [3]]))).toBe('Your result has 1 column, the expected one has 2.')
    expect(say(T(['id', 'name'], []))).toBe('Your result is empty: expected 3 rows.')
  })
  it('names an order-only difference when the order matters, and ignores it when not', () => {
    const swapped = T(['id', 'name'], [[2, 'Bo'], [1, 'Al'], [3, null]])
    expect(say(swapped, true)).toMatch(/another order/)
    expect(say(swapped, false)).toBe('')
  })
})

describe('the last day of a test', () => {
  const now = new Date(2026, 10, 28, 12, 0).getTime()
  it('is the end of that day, in the future, at most 90 days ahead', () => {
    expect(closesAtFor('2026-12-28', now)?.getHours()).toBe(23)
    expect(closesAtFor('2026-11-28', now)).not.toBeNull() // today 23:59 is still ahead
    expect(closesAtFor('2026-11-27', now)).toBeNull()
    expect(closesAtFor('', now)).toBeNull()
    expect(closesAtFor('not a date', now)).toBeNull()
    const far = closesAtFor('2030-01-01', now)!
    expect(far.getTime()).toBeLessThanOrEqual(now + 90 * 86400_000)
  })
})

describe('the file with both links', () => {
  it('escapes the title and holds both links', () => {
    const f = linksFile('A <b>"test"</b>', 'https://lab.quaera.app/#home=K7M2P', 'https://lab.quaera.app/#home=K7M2P&key=abc')
    expect(f).toContain('A &lt;b&gt;&quot;test&quot;&lt;/b&gt;')
    expect(f).toContain('#home=K7M2P&amp;key=abc')
    expect(f).not.toContain('<b>')
  })
})
