import { describe, expect, test } from 'vitest'
import { classFromHash, classHash, classHomework, classSteps, classTaskFromHash, classTheory } from '../src/core/classLesson'
import { hashWithoutPractice, practiceFromHash } from '../src/core/sqlPractice'
import { PAGE_SECTIONS } from '../src/data/examPrep'
import { CLASS_LEVELS, CLASS_PARTS } from '../src/data/examPrep/classLesson'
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

  test('the page shows Basic and Core only; the rest is counted per part as work for home', () => {
    const shown = classSteps(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS).map((s) => s.section.blocks[s.task] as PracticeTaskCell)
    const all = classSteps(CLASS_PARTS, PAGE_SECTIONS)
    expect(shown.every((t) => CLASS_LEVELS.includes(t.level ?? 'core'))).toBe(true)
    expect(shown).toHaveLength(8)
    expect(shown[0].level).toBe('basic')
    const home = classHomework(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS)
    expect(home.examOnly).toBe(true)
    expect(shown.length + home.parts.reduce((n, p) => n + p.count, 0)).toBe(all.length)
  })

  test('a part with none of the levels shows all its tasks; no parts, no steps', () => {
    const part = { id: 'p', blocks: [{ kind: 'note' }, { kind: 'task', level: 'exam' }, { kind: 'task', level: 'exam' }] }
    expect(classSteps(['p'], [part], ['basic', 'core'])).toHaveLength(2)
    expect(classHomework(['p'], [part], ['basic', 'core']).parts).toEqual([])
    expect(classSteps([], [part], ['basic'])).toEqual([])
    // a note above a task left out still comes with the next task shown
    const mixed = { id: 'm', blocks: [{ kind: 'note' }, { kind: 'task', level: 'exam' }, { kind: 'task', level: 'core' }] }
    expect(classSteps(['m'], [mixed], ['core'])[0].theory).toEqual([0])
  })

  test('every shown step’s theory card has a note; "Trigger rules" tasks have their own', () => {
    const steps = classSteps(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS)
    for (let i = 0; i < steps.length; i++) {
      const card = classTheory(steps, i).map((c) => c.section.blocks[c.index] as { kind: string; topic?: string; syntax?: string })
      expect(card.some((b) => b.kind === 'note' && b.syntax)).toBe(true)
      if (steps[i].section.id === 'procedures-trigger-rules') expect(card.map((b) => b.topic)).toEqual(['Trigger rules'])
      else expect(card.map((b) => b.kind)).toContain('example')
    }
    expect(classTheory(steps, steps.length)).toEqual([])
  })
})
