// The answer page after Reveal fits one projector screen (v0.95.2): the steps it takes down and the "+N more rows" line under a cut result.
import { describe, expect, it } from 'vitest'
import { ANSWER_FIT_STEPS, PICK_ROWS, moreRowsText, queryDiff } from '../src/core/lesson'

describe('lesson answer page: one screen after Reveal', () => {
  it('steps first cut rows, then text, never below 0.78 or under 2 rows, never above what a pick fetches', () => {
    expect(ANSWER_FIT_STEPS[0]).toEqual({ scale: 1.25, rows: 5 })
    expect(ANSWER_FIT_STEPS.find((s) => s.scale === 1)).toEqual({ scale: 1, rows: 5 }) // the old first step is still on the way down
    for (const [i, s] of ANSWER_FIT_STEPS.entries()) {
      expect(s.scale).toBeGreaterThanOrEqual(0.78)
      expect(s.rows).toBeGreaterThanOrEqual(2)
      expect(s.rows).toBeLessThanOrEqual(PICK_ROWS)
      if (i > 0) {
        const prev = ANSWER_FIT_STEPS[i - 1]
        expect(s.scale <= prev.scale && s.rows <= prev.rows).toBe(true)
        expect(s.scale < prev.scale || s.rows < prev.rows).toBe(true) // every step gives some height back
      }
    }
  })

  it('says how many rows are left out', () => {
    expect(moreRowsText(14, 5)).toBe('+9 more rows')
    expect(moreRowsText(4, 3)).toBe('+1 more row')
    expect(moreRowsText(5, 5)).toBeNull()
    expect(moreRowsText(0, 0)).toBeNull()
    expect(moreRowsText(2, 5)).toBeNull() // fewer rows than room
    expect(moreRowsText(1200, 5)).toBe('+1,195 more rows')
  })

  it('a run that stopped counting says so', () => {
    expect(moreRowsText(100, 5, true)).toBe('+95+ more rows')
    expect(moreRowsText(5, 5, true)).toBe('more rows not counted')
    expect(moreRowsText(6, 5, true)).toBe('+1+ more rows')
  })
})

describe('lesson answer page: a wrong whole query shows how it differs from the right one', () => {
  const right = "SELECT r.tier, SUM(s.units) AS units\nFROM quaera.fact_sellout AS s\nJOIN quaera.dim_region AS r ON r.region_id = s.region_id\nWHERE p.division = 'Pharma'\nGROUP BY r.tier\nORDER BY r.tier;"
  it('a missing line is "removed", a changed line is one of each', () => {
    expect(queryDiff(right, right.replace('GROUP BY r.tier\n', ''))).toEqual({ added: [], removed: ['GROUP BY r.tier'] })
    expect(queryDiff(right, right.replace('ON r.region_id = s.region_id', 'ON r.region_id = s.customer_id'))).toEqual({
      added: ['JOIN quaera.dim_region AS r ON r.region_id = s.customer_id'],
      removed: ['JOIN quaera.dim_region AS r ON r.region_id = s.region_id'],
    })
  })
  it('spacing and the final ; do not count', () => {
    expect(queryDiff(right, right.replace('ORDER BY r.tier;', '  ORDER  BY r.tier') + '\n')).toBeNull()
  })
  it('the whole query instead: a short right query, or more than 4 lines differ', () => {
    expect(queryDiff('SELECT 1\nFROM t', 'SELECT 2\nFROM t')).toBeNull()
    expect(queryDiff(right, 'SELECT a\nFROM b\nWHERE c\nGROUP BY d\nORDER BY e')).toBeNull()
  })
})
