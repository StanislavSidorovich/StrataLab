// What a student meets first in a trigger project: the level a step opens on, the rules named as they are numbered on screen.
import { describe, expect, it } from 'vitest'
import { openLevel, type Level } from '../src/core/projectLevels'
import { andList, ruleNames } from '../src/core/projectSteps'
import { usesExists } from '../src/core/triggerProject'
import type { ProjectStep } from '../src/data/triggerProject/types'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const ALL: Level[] = ['see', 'tiles', 'type', 'lines', 'blank']
const passed = (from: 'own' | 'solution' | 'given', level?: Level) => ({ passed: { code: 'x', from, ...(level ? { level } : {}) } })

describe('the level a step opens on', () => {
  it('is See for who has done nothing in it', () => {
    expect(openLevel(ALL, undefined, true)).toBe('see')
    expect(openLevel(ALL, {}, true)).toBe('see')
    expect(openLevel(ALL, { folded: [1], guess: [true], quiz: [0] }, true)).toBe('see')
  })
  it('is See too when Start from here only put ready code in', () => {
    expect(openLevel(ALL, passed('given'), true)).toBe('see')
  })
  it('keeps what was picked, the draft and own code of before', () => {
    expect(openLevel(ALL, { level: 'lines', draft: 'x' }, true)).toBe('lines')
    expect(openLevel(ALL, { draft: '' }, true)).toBe('blank')
    expect(openLevel(ALL, passed('own'), true)).toBe('blank')
    expect(openLevel(ALL, passed('solution'), true)).toBe('blank')
    expect(openLevel(ALL, { ...passed('given'), draft: 'mine' }, true)).toBe('blank')
    expect(openLevel(ALL, passed('own', 'tiles'), true)).toBe('see')
  })
  it('is the editor in a step without blanks', () => {
    expect(openLevel(['blank'], undefined, false)).toBe('blank')
  })
})

describe('rules named as the page numbers them', () => {
  const rules = KAYAKS.steps.filter((s) => !s.read)
  const of = (...n: number[]) => ruleNames(KAYAKS.steps, n.map((i) => rules[i - 1]))
  it('one, several in a row, with a gap', () => {
    expect(of(1)).toBe('Rule 1')
    expect(of(2, 3, 4, 5)).toBe('Rules 2, 3, 4 and 5')
    expect(of(2, 4)).toBe('Rules 2 and 4')
    expect(andList(['6f', '6h'])).toBe('6f and 6h')
  })
})

describe('EXISTS beside "Build the condition first"', () => {
  const solved = (code: string) => usesExists({ solution: [code] } as unknown as ProjectStep)
  it('is named only when the code of the rule has it, not a comment or a text', () => {
    expect(solved('IF EXISTS (SELECT 1 FROM inserted) ROLLBACK;')).toBe(true)
    expect(solved('WHERE not exists (SELECT 1)')).toBe(true)
    expect(solved("-- no EXISTS here\nSELECT 'exists'")).toBe(false)
  })
  it('no rule of River Kayaks is solved with it', () => {
    expect(KAYAKS.steps.filter((s) => !s.read).filter(usesExists)).toEqual([])
  })
})
