// A link to one task of a practice page (`#practice=exam&task=<id>`) and the "Fix the query" cell's own rule.
import { describe, expect, it } from 'vitest'
import { hashWithPractice, hashWithView, hashWithoutPractice, linkedTaskFromHash, practiceFromHash, practiceView, sameQuery, topicNeighbours } from '../src/core/sqlPractice'

describe('the address of one task', () => {
  it('names the task of a practice page', () => {
    expect(linkedTaskFromHash('#practice=exam&task=ex1-fix-distinct')).toBe('ex1-fix-distinct')
    expect(practiceFromHash('#practice=exam&task=ex1-fix-distinct')?.kind).toBe('exam')
    expect(linkedTaskFromHash('#task=ex1-fix-distinct&practice=EXAM')).toBe('ex1-fix-distinct')
  })
  it('is nothing without a task, with an odd value, or outside a practice page', () => {
    for (const h of ['#practice=exam', '#practice=exam&task=', '#practice=exam&task=%22<x>', '#task=top-customers', '#lesson=sql&task=3', '']) expect(linkedTaskFromHash(h), h).toBeNull()
  })
  it('goes with the practice address, and a task without one is left alone', () => {
    expect(hashWithoutPractice('#practice=exam&task=ex1-like&a=1')).toBe('#a=1')
    expect(hashWithPractice('#practice=exam&task=ex1-like', 'joins', 'exam')).toBe('#practice=exam&at=joins')
    expect(hashWithoutPractice('#lesson=sql&task=3')).toBe('#lesson=sql&task=3')
    expect(hashWithoutPractice('#task=top-customers')).toBe('#task=top-customers')
  })
})

describe('the starting query, unchanged or not', () => {
  const start = 'SELECT city\nFROM exam.members\nORDER BY city;'
  it('ignores spacing, case and a closing ; or GO', () => {
    for (const s of [start, 'select city from exam.members order by city', `${start}\nGO\n`, 'SELECT city FROM exam.members ORDER BY city ;;  go ;']) expect(sameQuery(s, start), s).toBe(true)
  })
  it('sees a real change', () => {
    for (const s of ['SELECT DISTINCT city FROM exam.members ORDER BY city;', '', 'SELECT city FROM exam.members ORDER BY city DESC']) expect(sameQuery(s, start), s).toBe(false)
  })
})

const topics = [
  { id: 'library', taskIds: [] },
  { id: 'joins', taskIds: ['ex2-inner', 'ex2-fix-left-join'] },
  { id: 'group-by', taskIds: ['ex4-count'] },
]

describe('one topic or all of them, from the address', () => {
  const all = { topic: null, task: null }
  it('shows all topics by default', () => {
    expect(practiceView('#practice=exam', topics)).toEqual(all)
  })
  it('shows the topic named by at=, one with no tasks too', () => {
    expect(practiceView('#practice=exam&at=joins', topics)).toEqual({ topic: 'joins', task: null })
    expect(practiceView('#practice=exam&at=JOINS', topics)).toEqual({ topic: 'joins', task: null })
    expect(practiceView('#practice=exam&at=library', topics)).toEqual({ topic: 'library', task: null })
  })
  it('opens the topic of a linked task, whatever at= says', () => {
    expect(practiceView('#practice=exam&task=ex2-fix-left-join', topics)).toEqual({ topic: 'joins', task: 'ex2-fix-left-join' })
    expect(practiceView('#practice=exam&at=group-by&task=ex2-inner', topics)).toEqual({ topic: 'joins', task: 'ex2-inner' })
  })
  it('falls back to all topics for an id the page does not have', () => {
    for (const h of ['#practice=exam&at=nothing', '#practice=exam&task=no-such-task', '#practice=exam&at=', '#practice=exam&at=%3Cx%3E', '#at=joins']) expect(practiceView(h, topics), h).toEqual(all)
  })
  it('keeps a good at= beside an unknown task', () => {
    expect(practiceView('#practice=exam&at=joins&task=gone', topics)).toEqual({ topic: 'joins', task: null })
  })
  it('writes the view back to the address, keeping what else it carries', () => {
    expect(hashWithView('#practice=exam&at=joins&a=1', all, 'exam')).toBe('#practice=exam&a=1')
    expect(hashWithView('#practice=exam', { topic: 'joins', task: null }, 'exam')).toBe('#practice=exam&at=joins')
    expect(hashWithView('#practice=exam&task=ex2-inner&a=1', { topic: 'joins', task: 'ex2-inner' }, 'exam')).toBe('#practice=exam&at=joins&task=ex2-inner&a=1')
    // what it writes reads back as the same view
    for (const v of [all, { topic: 'joins', task: null }, { topic: 'joins', task: 'ex2-inner' }]) expect(practiceView(hashWithView('', v, 'exam'), topics)).toEqual(v)
  })
  it('knows the topic before and after', () => {
    const ids = topics.map((t) => t.id)
    expect(topicNeighbours(ids, 'library')).toEqual({ prev: null, next: 'joins' })
    expect(topicNeighbours(ids, 'joins')).toEqual({ prev: 'library', next: 'group-by' })
    expect(topicNeighbours(ids, 'group-by')).toEqual({ prev: 'joins', next: null })
    expect(topicNeighbours(ids, 'gone')).toEqual({ prev: null, next: null })
  })
})
