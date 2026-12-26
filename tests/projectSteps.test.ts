import { describe, expect, it } from 'vitest'
import { openingId, ruleNumber, stepGroups } from '../src/core/projectSteps'
import type { ProjectStep } from '../src/data/triggerProject/types'

const read = (id: string): ProjectStep => ({ id, title: id, rule: '', tables: [], trigger: '', solution: [], cases: [], wrong: [], read: { blocks: [], quiz: [{ question: 'q', options: ['a'], answer: 0, why: '' }] } }) as unknown as ProjectStep
const rule = (id: string): ProjectStep => ({ id, title: id, rule: '', tables: [], trigger: id, solution: [], cases: [], wrong: [] })
const steps = [read('a'), read('b'), rule('r1'), rule('r2'), read('z')]
const all = () => true

describe('the groups of the tabs', () => {
  it('splits by the kind of the step', () => {
    expect(stepGroups(steps).map((g) => [g.id, g.steps.map((s) => s.id)])).toEqual([['start', ['a', 'b']], ['rules', ['r1', 'r2']], ['finish', ['z']]])
  })
  it('leaves an empty group out', () => {
    expect(stepGroups([rule('r1')]).map((g) => g.id)).toEqual(['rules'])
    expect(stepGroups([read('a')]).map((g) => g.id)).toEqual(['start'])
    expect(stepGroups([])).toEqual([])
  })
  it('numbers the rules only', () => {
    expect(steps.map((s) => ruleNumber(steps, s))).toEqual([0, 0, 1, 2, 0])
  })
})

describe('the step the page opens on', () => {
  it('starts a first visit at the beginning', () => expect(openingId(steps, all, {}, null)).toBe('a'))
  it('takes a learner back to the rule they were on', () => expect(openingId(steps, all, { r2: { draft: 'x' } }, 'r2')).toBe('r2'))
  it('goes to a rule, not an introduction, once one is started', () => expect(openingId(steps, all, { r2: { draft: 'x' } }, null)).toBe('r1'))
  it('ignores a kept id of a step that is gone', () => expect(openingId(steps, all, {}, 'gone')).toBe('a'))
  it('goes past the rules when all are passed', () => {
    const passed = { passed: { code: 'x', from: 'own' as const } }
    expect(openingId(steps, all, { r1: passed, r2: passed }, null)).toBe('a')
  })
})
