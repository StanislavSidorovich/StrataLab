// The rules of "Go deeper" that need no browser (src/core/deeper.ts).
import { describe, expect, it } from 'vitest'
import { DEEPER_SEEN_KEY, deepStepForTask, deepSummary, markDeeperSeen, opensFirst, readDeeperSeen } from '../src/core/deeper'
import { DEEP_THEORY, deepTheoryOf } from '../src/data/deepTheory'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'

const memory = (start?: string) => {
  const m = new Map<string, string>(start ? [[DEEPER_SEEN_KEY, start]] : [])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('first visit', () => {
  it('opens a hard section once, and never a normal one', () => {
    const hard = deepTheoryOf('triggers-views')!
    const normal = deepTheoryOf('subqueries')!
    expect(hard.hard).toBe(true)
    expect(normal.hard).toBe(false)
    expect(opensFirst(hard, [])).toBe(true)
    expect(opensFirst(hard, ['triggers-views'])).toBe(false)
    expect(opensFirst(normal, [])).toBe(false)
  })
  it('remembers the sections seen, and survives bad or missing storage', () => {
    const s = memory()
    expect(readDeeperSeen(s)).toEqual([])
    markDeeperSeen('joins', s)
    markDeeperSeen('joins', s)
    markDeeperSeen('change', s)
    expect(readDeeperSeen(s)).toEqual(['joins', 'change'])
    expect(readDeeperSeen(memory('not json'))).toEqual([])
    expect(readDeeperSeen(memory('{"a":1}'))).toEqual([])
    expect(readDeeperSeen(null)).toEqual([])
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readDeeperSeen(broken)).toEqual([])
    expect(() => markDeeperSeen('joins', broken)).not.toThrow()
  })
})

describe('Read why', () => {
  it('finds the step that lists a task, in the task\'s own section', () => {
    expect(deepStepForTask('ex7-no-before', 'procedures')?.section.steps[deepStepForTask('ex7-no-before', 'procedures')!.index].mistakes?.some((m) => m.taskIds.includes('ex7-no-before'))).toBe(true)
    expect(deepStepForTask('ex7-no-before', 'joins')).toBeUndefined()
    expect(deepStepForTask('ex1-no-city', 'nowhere')).toBeUndefined()
  })
  it('exists for the new trigger traps, and for most Exam+ tasks', () => {
    for (const id of ['ex7-no-before', 'ex7-read-only', 'ex7-empty-update']) expect(deepStepForTask(id, 'procedures'), id).toBeDefined()
    for (const id of ['ex8-identity-instead', 'ex8-summary-counts']) expect(deepStepForTask(id, 'triggers-views'), id).toBeDefined()
    expect(deepStepForTask('ex8-scope-identity', 'triggers-views')).toBeDefined()
    const exam = SECTIONS.flatMap((s) => tasksOf(s).filter((t) => t.level === 'exam').map((t) => ({ s: s.id, id: t.id })))
    const linked = exam.filter((t) => deepStepForTask(t.id, t.s))
    expect(linked.length / exam.length).toBeGreaterThan(0.5)
  })
})

describe('the summary line', () => {
  it('counts steps and minutes', () => {
    expect(DEEP_THEORY.map(deepSummary).every((s) => /^\d+ steps · \d+ min$/.test(s))).toBe(true)
  })
})
