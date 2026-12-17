import { describe, expect, it } from 'vitest'
import { expectedKind } from '../src/core/taskType'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'
import { taskType } from '../src/core/taskType'

describe('expectedKind', () => {
  it('classifies the cases', () => {
    expect(expectedKind({})).toBe('none')
    expect(expectedKind({ start: 'x', expected: {} })).toBe('given')
    expect(expectedKind({ start: 'x', then: 'y' })).toBe('skip')
    expect(expectedKind({ start: 'x', writes: [] })).toBe('skip')
    expect(expectedKind({ start: 'x' })).toBe('computed')
  })
  it('every Fix task of the exam page shows rows (given or computed from its solution) or is checked by table state', () => {
    const fixes = SECTIONS.flatMap((s) => tasksOf(s)).filter((t) => taskType(t) === 'fix')
    expect(fixes.length).toBeGreaterThan(0)
    for (const t of fixes) {
      const kind = expectedKind(t)
      expect(['given', 'computed', 'skip'], t.id).toContain(kind)
      if (kind === 'computed') expect(typeof t.solution === 'string' && t.solution.trim().length > 0, `${t.id} has a solution`).toBe(true)
      if (kind === 'skip') expect(!!(t.then || t.writes || t.prints), t.id).toBe(true)
    }
  })
})
