// "One by one" on the practice pages: what a step holds, where a section opens, its address, and the tip about solving a couple before moving on.
import { describe, expect, it } from 'vitest'
import { readMode, saveMode, solvedIn, startTask, stepsOf, lockInTip } from '../src/core/practiceSteps'
import { hashWithStep, hashWithoutPractice, practiceFromHash, practiceView, stepFromHash } from '../src/core/sqlPractice'
import { SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'

const blocks = (s: string) => s.split(' ').map((kind) => ({ kind }))

describe('the steps of a section', () => {
  it('gives each task the note and example before it', () => {
    expect(stepsOf(blocks('note example task note example task'))).toEqual([
      { task: 2, theory: [0, 1] },
      { task: 5, theory: [3, 4] },
    ])
  })
  it('keeps the same theory for a task with nothing new before it', () => {
    expect(stepsOf(blocks('note example task task task')).map((s) => s.theory)).toEqual([[0, 1], [0, 1], [0, 1]])
  })
  it('works with a task first, a trailing note, and no tasks at all', () => {
    expect(stepsOf(blocks('task note'))).toEqual([{ task: 0, theory: [1] }])
    expect(stepsOf(blocks('note tables'))).toEqual([])
    expect(stepsOf([])).toEqual([])
  })
  it('has one step for every task of the exam page, each with something to read', () => {
    for (const s of SECTIONS) {
      const steps = stepsOf(s.blocks)
      expect(steps.map((x) => s.blocks[x.task]), s.id).toEqual(tasksOf(s))
      for (const x of steps) expect(x.theory.length, s.id).toBeGreaterThan(0)
      // nothing after the last task: the card beside a task is one run of blocks
      if (steps.length) expect(s.blocks[s.blocks.length - 1].kind, s.id).toBe('task')
    }
  })
})

describe('where a section opens', () => {
  const ids = ['a', 'b', 'c']
  it('is the task left earlier, else the first unsolved, else the first', () => {
    expect(startTask(ids, ['a'], 'c')).toBe('c')
    expect(startTask(ids, ['a'])).toBe('b')
    expect(startTask(ids, ids)).toBe('a')
    expect(startTask(ids, [], 'gone')).toBe('a')
    expect(startTask([], [])).toBeNull()
  })
  it('counts a solved task once, and none from elsewhere', () => {
    expect(solvedIn(ids, ['a', 'a', 'z'])).toBe(1)
  })
})

describe('the address of a step', () => {
  const topics = [
    { id: 'library', taskIds: [] },
    { id: 'joins', taskIds: ['j1', 'j2', 'j3'] },
  ]
  it('names the section and the number of the task', () => {
    expect(hashWithStep('#practice=exam&at=joins&task=j2&x=1', 'joins', 2, 'exam')).toBe('#practice=exam&section=joins&t=2&x=1')
    expect(practiceView('#practice=exam&section=joins&t=2', topics)).toEqual({ topic: 'joins', task: 'j2', step: true })
    expect(practiceFromHash('#practice=exam&section=joins&t=2')).toEqual({ kind: 'exam', at: 'joins' })
    expect(hashWithoutPractice('#practice=exam&section=joins&t=2&a=1')).toBe('#a=1')
  })
  it('takes the nearest task for a number past either end, and no number as no choice', () => {
    expect(practiceView('#practice=exam&section=joins&t=99', topics).task).toBe('j3')
    expect(practiceView('#practice=exam&section=joins&t=0', topics).task).toBe('j1')
    for (const h of ['#practice=exam&section=joins', '#practice=exam&section=joins&t=x', '#practice=exam&section=joins&t=-1']) expect(practiceView(h, topics), h).toEqual({ topic: 'joins', task: null, step: true })
  })
  it('shows all topics for a section it does not have, and the section for one with no tasks', () => {
    expect(practiceView('#practice=exam&section=nowhere&t=1', topics)).toEqual({ topic: null, task: null })
    expect(practiceView('#practice=exam&section=library&t=1', topics)).toEqual({ topic: 'library', task: null })
  })
  it('leaves the old links as they were, and `section=` outside a practice page alone', () => {
    expect(practiceView('#practice=exam&at=joins', topics)).toEqual({ topic: 'joins', task: null })
    expect(practiceView('#practice=exam&task=j3', topics)).toEqual({ topic: 'joins', task: 'j3' })
    expect(stepFromHash('#section=joins&t=1')).toBeNull()
    expect(hashWithoutPractice('#section=joins&t=1')).toBe('#section=joins&t=1')
  })
})

describe('the tip about solving a couple before moving on', () => {
  const joins = ['j1', 'j2', 'j3']

  it('shows with fewer than two solved, counting them', () => {
    expect(lockInTip(joins, [], false)).toEqual({ need: 2, done: 0 })
    expect(lockInTip(joins, ['j1'], false)).toEqual({ need: 2, done: 1 })
    expect(lockInTip(joins, ['j1', 'j3'], false)).toBeNull()
  })
  it('does not count solved tasks of other sections', () => {
    expect(lockInTip(joins, ['x1', 'x2', 'x3'], false)).toEqual({ need: 2, done: 0 })
  })
  it('asks only for what a short section has', () => {
    expect(lockInTip(['g1'], [], false)).toEqual({ need: 1, done: 0 })
    expect(lockInTip(['g1'], ['g1'], false)).toBeNull()
  })
  it('is hidden for a known section and for one with no tasks', () => {
    expect(lockInTip(joins, [], true)).toBeNull()
    expect(lockInTip([], [], false)).toBeNull()
  })
})

describe('what is remembered, with no storage', () => {
  it('starts one by one on the SQL Server book and as a list elsewhere, and saving does not throw', () => {
    // node has no localStorage here: the same as a browser that blocks it
    expect(readMode('exam')).toBe('step')
    expect(readMode('sql')).toBe('list')
    expect(readMode('python')).toBe('list')
    expect(() => saveMode('exam', 'list')).not.toThrow()
  })
})
