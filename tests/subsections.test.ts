// Sections 7 and 8 of the exam prep page are cut into parts (src/data/examPrep/subsectionDefs.ts): every task and step is in exactly one
// part, the section totals do not change, an old address lands on the same task, and an unknown part falls back to the section.
import { describe, expect, it } from 'vitest'
import { PAGE_SECTIONS, PAGE_TASKS, SECTIONS, SECTION_TASKS } from '../src/data/examPrep'
import { SUBSECTION_DEFS } from '../src/data/examPrep/subsectionDefs'
import { expandSubsections } from '../src/data/examPrep/subsections'
import { DEEP_THEORY, deepTheoryOf } from '../src/data/deepTheory'
import { deepStepForTask } from '../src/core/deeper'
import { practiceView } from '../src/core/sqlPractice'
import { sectionLabel, taskNumber, tasksOf, type PracticeSection } from '../src/data/practiceBook'

const parts = (id: string) => PAGE_SECTIONS.filter((s) => s.parent === id)

describe('subsections of the exam page', () => {
  it('only sections 7 and 8 are cut, into the planned parts', () => {
    expect(PAGE_SECTIONS.filter((s) => s.parent).map((s) => sectionLabel(s) + ' ' + s.title)).toEqual([
      '7.1 Variables, IF and loops',
      '7.2 Procedures and functions',
      '7.3 Trigger basics',
      '7.4 Trigger rules: ROLLBACK and constraints',
      '8.1 INSTEAD OF and old against new',
      '8.2 Summary tables, zero rows, nesting',
      '8.3 Cursors',
      '8.4 Views and WITH',
    ])
    expect(PAGE_SECTIONS.length).toBe(SECTIONS.length - 2 + 8 + 1) // and the bonus block
  })

  it('every task is in exactly one part, in the section it was, and the totals do not change', () => {
    for (const s of SECTIONS) {
      const own = tasksOf(s).map((t) => t.id)
      const mine = s.id in SUBSECTION_DEFS ? parts(s.id) : PAGE_SECTIONS.filter((p) => p.id === s.id)
      const all = mine.flatMap((p) => tasksOf(p).map((t) => t.id))
      expect(all.slice().sort(), s.id).toEqual(own.slice().sort())
    }
    expect(PAGE_TASKS.filter((s) => !s.bonus).reduce((n, s) => n + s.taskIds.length, 0)).toBe(SECTION_TASKS.reduce((n, s) => n + s.taskIds.length, 0))
    expect(PAGE_TASKS.filter((s) => s.parent === 'procedures').reduce((n, s) => n + s.taskIds.length, 0)).toBe(29)
    expect(PAGE_TASKS.filter((s) => s.parent === 'triggers-views').reduce((n, s) => n + s.taskIds.length, 0)).toBe(18)
  })

  it('the cut names real tasks, none twice, and keeps the order of the section inside a part', () => {
    for (const [id, cut] of Object.entries(SUBSECTION_DEFS)) {
      const section = SECTIONS.find((s) => s.id === id)!
      const ids = cut.flatMap((d) => d.taskIds)
      expect(new Set(ids).size, id).toBe(ids.length)
      const order = tasksOf(section).map((t) => t.id)
      for (const d of cut) expect(d.taskIds.map((t) => order.indexOf(t)), d.id).toEqual(d.taskIds.map((t) => order.indexOf(t)).sort((a, b) => a - b))
      expect(ids.sort()).toEqual(order.slice().sort())
    }
  })

  it('every step is in exactly one part, with the section minutes kept', () => {
    for (const [id, cut] of Object.entries(SUBSECTION_DEFS)) {
      const deep = DEEP_THEORY.find((d) => d.sectionId === id)!
      const ids = cut.flatMap((d) => d.stepIds)
      expect(ids.slice().sort()).toEqual(deep.steps.map((s) => s.id).sort())
      expect(cut.reduce((n, d) => n + d.minutes, 0)).toBe(deep.minutes)
      for (const d of cut) {
        const block = deepTheoryOf(d.id)!
        expect(block.steps.map((s) => s.id)).toEqual(d.stepIds)
        expect(block.steps.length, d.id).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('a task with an Exam+ trap finds its "Read why" step in its own part when its step is in the section', () => {
    for (const p of PAGE_SECTIONS.filter((s) => s.parent)) {
      const whole = deepTheoryOf(p.parent!)!
      for (const t of tasksOf(p).filter((x) => x.level === 'exam')) {
        const inSection = whole.steps.some((st) => st.mistakes?.some((m) => m.taskIds.includes(t.id)))
        if (inSection) expect(deepStepForTask(t.id, p.id), `${p.id} ${t.id}`).toBeDefined()
      }
    }
  })

  it('part notes and examples come with the next task; the ids are unique over the page', () => {
    const ids = PAGE_SECTIONS.flatMap((s) => s.blocks.flatMap((b) => ('id' in b ? [b.id] : [])))
    expect(new Set(ids).size).toBe(ids.length)
    const blocks = PAGE_SECTIONS.filter((s) => !s.bonus).reduce((n, s) => n + s.blocks.length, 0)
    expect(blocks).toBe(SECTIONS.reduce((n, s) => n + s.blocks.length, 0))
    // 7.4 has no note with a Try it: a part may have none
    const noTry = parts('procedures').some((p) => !p.blocks.some((b) => b.kind === 'note' && b.tryIt?.length))
    expect(noTry).toBe(true)
  })

  it('a task is numbered inside its part', () => {
    const p = parts('procedures')[1]
    expect(taskNumber(p, tasksOf(p)[0])).toBe('7.2.1')
    expect(taskNumber(SECTIONS[1], tasksOf(SECTIONS[1])[0])).toBe('1.1')
  })

  it('a section with no cut comes back as it is, and a part with no task is not lost', () => {
    const lone: PracticeSection = { id: 'x', n: 1, title: 'X', blocks: [] }
    expect(expandSubsections([lone], {})).toEqual([lone])
    expect(expandSubsections([lone], { x: [{ id: 'x-a', title: 'A', taskIds: [], stepIds: [], minutes: 1 }] }).map((s) => s.id)).toEqual(['x-a'])
  })
})

describe('addresses into the parts', () => {
  const view = (hash: string) => practiceView(hash, PAGE_TASKS, SECTION_TASKS)
  const home = (id: string) => PAGE_TASKS.find((s) => s.taskIds.includes(id))!.id

  it('the old step address lands on the same task, in its part', () => {
    const order = SECTION_TASKS.find((s) => s.id === 'procedures')!.taskIds
    order.forEach((id, i) => expect(view(`#practice=exam&section=procedures&t=${i + 1}`), id).toEqual({ topic: home(id), task: id, step: true }))
    const views = SECTION_TASKS.find((s) => s.id === 'triggers-views')!.taskIds
    views.forEach((id, i) => expect(view(`#practice=exam&section=triggers-views&t=${i + 1}`), id).toEqual({ topic: home(id), task: id, step: true }))
  })

  it('a task link and a part link work, the section alone goes to its first part, an unknown part falls back to the section', () => {
    expect(view('#practice=exam&task=ex7-rollback')).toEqual({ topic: 'procedures-trigger-rules', task: 'ex7-rollback' })
    expect(view('#practice=exam&at=procedures-procs')).toEqual({ topic: 'procedures-procs', task: null })
    expect(view('#practice=exam&section=procedures-procs&t=2')).toEqual({ topic: 'procedures-procs', task: 'ex7-default-param', step: true })
    expect(view('#practice=exam&at=procedures')).toEqual({ topic: 'procedures-vars', task: null })
    expect(view('#practice=exam&at=triggers-views')).toEqual({ topic: 'triggers-views-instead', task: null })
    expect(view('#practice=exam&at=procedures-gone')).toEqual({ topic: 'procedures-vars', task: null })
    expect(view('#practice=exam&at=procedures-3')).toEqual({ topic: 'procedures-trigger-basics', task: null })
    expect(view('#practice=exam&section=triggers-views-nope')).toEqual({ topic: 'triggers-views-instead', task: null, step: true })
    expect(view('#practice=exam&at=nothing-here')).toEqual({ topic: null, task: null })
    expect(view('#practice=exam&at=joins')).toEqual({ topic: 'joins', task: null })
  })
})
