// The lesson table of the Course coverage panel: sane numbers, one row per lesson, in order.
import { describe, expect, it } from 'vitest'
import { COURSE_COVERAGE, COVERAGE_DOC_URL } from '../src/data/examCoverage'

describe('the lesson coverage table', () => {
  it('has one row per lesson 9 to 13, in order, with a percentage from 0 to 100', () => {
    expect(COURSE_COVERAGE.map((l) => l.lesson)).toEqual([9, 10, 11, 12, 13])
    for (const l of COURSE_COVERAGE) {
      expect(l.topics.length).toBeGreaterThan(0)
      expect(l.percent).toBeGreaterThanOrEqual(0)
      expect(l.percent).toBeLessThanOrEqual(100)
    }
  })
  it('points to the doc that explains it', () => {
    expect(COVERAGE_DOC_URL).toMatch(/docs\/exam-coverage-2026-12-11\.md$/)
  })
})
