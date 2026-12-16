import { describe, expect, test } from 'vitest'
import { classFromHash, classHash, classSteps, classTaskFromHash, classTheory } from '../src/core/classLesson'
import { hashWithoutPractice, practiceFromHash } from '../src/core/sqlPractice'
import { PAGE_SECTIONS } from '../src/data/examPrep'
import { CLASS_PARTS } from '../src/data/examPrep/classLesson'
import { tasksOf, type PracticeTaskCell } from '../src/data/practiceBook'

describe('class mode', () => {
  test('the flag is read only on an exam practice address, whatever else is there', () => {
    expect(classFromHash('#practice=exam&class=1')).toBe(true)
    expect(classFromHash('#utm=x&practice=exam&class=1&t=3')).toBe(true)
    expect(classFromHash('#practice=exam')).toBe(false)
    expect(classFromHash('#practice=sql&class=1')).toBe(false)
    expect(classFromHash('#practice=exam&class=10')).toBe(false)
    expect(classFromHash('')).toBe(false)
    expect(classTaskFromHash(classHash(7))).toBe(7)
    expect(classTaskFromHash('#practice=exam&class=1')).toBeNull()
    expect(practiceFromHash(classHash(1))?.kind).toBe('exam')
    expect(hashWithoutPractice(classHash(2))).toBe('')
  })

  test('the lesson names parts the page has', () => {
    for (const id of CLASS_PARTS) expect(PAGE_SECTIONS.map((s) => s.id)).toContain(id)
    expect(CLASS_PARTS.length).toBeGreaterThan(0)
  })

  test('every task of the parts once, Basic before Core before Exam+, the parts’ order within a level', () => {
    const parts = CLASS_PARTS.map((id) => PAGE_SECTIONS.find((s) => s.id === id)!)
    const all = parts.flatMap((s) => tasksOf(s))
    const steps = classSteps(CLASS_PARTS, PAGE_SECTIONS)
    const tasks = steps.map((s) => s.section.blocks[s.task] as PracticeTaskCell)
    expect(tasks.map((t) => t.id).sort()).toEqual(all.map((t) => t.id).sort())
    const rank = { basic: 0, core: 1, exam: 2 }
    const ranks = tasks.map((t) => rank[t.level ?? 'core'])
    expect(ranks).toEqual([...ranks].sort())
    for (const level of ['basic', 'core', 'exam']) expect(tasks.filter((t) => t.level === level).map((t) => t.id)).toEqual(all.filter((t) => t.level === level).map((t) => t.id))
    expect(classSteps([...CLASS_PARTS, CLASS_PARTS[0], 'gone'], PAGE_SECTIONS)).toHaveLength(steps.length)
    expect(classSteps([], PAGE_SECTIONS)).toEqual([])
  })

  test('every step’s theory card has a note and a worked example', () => {
    const steps = classSteps(CLASS_PARTS, PAGE_SECTIONS)
    for (let i = 0; i < steps.length; i++) {
      const kinds = classTheory(steps, i).map((c) => c.section.blocks[c.index].kind)
      expect(kinds).toContain('note')
      expect(kinds).toContain('example')
    }
    expect(classTheory(steps, steps.length)).toEqual([])
  })
})
