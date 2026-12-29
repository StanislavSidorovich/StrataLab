// The bonus block of the exam prep page: what the course slides do not have. It is on the page, and nowhere in the course's
// counts, tests, class page, lesson or mock exams; solved tasks and old links survive the move.
import { describe, expect, it } from 'vitest'
import { ALL_SECTIONS, PAGE_SECTIONS, PAGE_TASKS, SECTIONS, SECTION_TASKS } from '../src/data/examPrep'
import { BONUS } from '../src/data/examPrep/s09-bonus'
import { DEEP_BONUS, DEEP_THEORY, deepStepById, deepTheoryOf } from '../src/data/deepTheory'
import { continueTarget } from '../src/core/practiceSteps'
import { nextTask, practiceCounts, practiceSections, practiceView, type PracticeProgress } from '../src/core/sqlPractice'
import { sectionLabel, taskNumber, tasksOf } from '../src/data/practiceBook'
import dbms from '../src/data/examBanks/dbms.bank.json'
import slides from '../src/data/examBanks/dbms-slides.bank.json'
import open from '../src/data/examBanks/dbms-open.bank.json'

const NOT_TAUGHT = /TRY\s*\/\s*CATCH|BEGIN TRY|BEGIN CATCH|ERROR_(NUMBER|MESSAGE|LINE)|XACT_ABORT/i
const progress = (solved: string[]) => ({ solved, known: [], peeked: [], hints: {}, drafts: {}, solvedAt: {}, failedAt: {}, warm: {} }) as unknown as PracticeProgress
const core = PAGE_TASKS.filter((s) => !s.bonus).flatMap((s) => s.taskIds)
const view = (hash: string) => practiceView(hash, PAGE_TASKS, SECTION_TASKS)

describe('the bonus block', () => {
  it('is the last topic of the page, labelled B, and no course section', () => {
    expect(PAGE_SECTIONS.at(-1)).toBe(BONUS)
    expect(SECTIONS).not.toContain(BONUS)
    expect(ALL_SECTIONS.at(-1)).toBe(BONUS)
    expect(sectionLabel(BONUS)).toBe('B')
    expect(taskNumber(BONUS, tasksOf(BONUS)[0])).toBe('B.1')
    expect(BONUS.lead).toBe("Not in this year's slides. Skip it before the exam, useful at work.")
  })

  it('keeps the ids, so what was solved or linked before is still found', () => {
    expect(tasksOf(BONUS).map((t) => t.id)).toEqual(['ex7-try'])
    expect(view('#practice=exam&task=ex7-try')).toEqual({ topic: 'bonus', task: 'ex7-try' })
    expect(view('#practice=exam&at=procedures-vars&deeper=procedures-2-try-catch')).toEqual({ topic: 'bonus', task: null })
    expect(deepStepById('procedures-2-try-catch')?.section).toBe(DEEP_BONUS)
    expect(deepTheoryOf('bonus')).toBe(DEEP_BONUS)
  })

  it('is not counted: not in the totals, the sections done, Continue or Next', () => {
    const all = progress(core)
    expect(practiceCounts(PAGE_TASKS, all)).toEqual({ solved: core.length, known: 0, left: 0 })
    expect(practiceCounts(PAGE_TASKS, progress([...core, 'ex7-try'])).solved).toBe(core.length)
    expect(nextTask(PAGE_TASKS, all)).toBeNull()
    expect(continueTarget(PAGE_TASKS, core)?.kind).toBe('review')
    expect(practiceSections(PAGE_TASKS, all).total).toBe(PAGE_TASKS.filter((s) => !s.bonus && s.taskIds.length).length)
  })

  it('leaves the course without error handling the slides do not have', () => {
    expect(JSON.stringify([SECTIONS.map((s) => s.blocks.map((b) => (b.kind === 'task' ? { ...b, then: undefined } : b))), SECTIONS.map((s) => s.why), DEEP_THEORY])).not.toMatch(NOT_TAUGHT)
    expect(JSON.stringify([dbms, slides, open])).not.toMatch(NOT_TAUGHT)
  })
})
