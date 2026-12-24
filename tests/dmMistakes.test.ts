import { describe, expect, it } from 'vitest'
import { MISTAKES_HASH, MOCKS_KEPT, applyMock, mistakeIds, mockKey, parseMocks, withMock } from '../src/core/dmMistakes'
import { parseProgress, recordAnswer, type DmProgress } from '../src/core/dmProgress'
import { courseFromHash } from '../src/core/courseLink'

const topics = [{ ids: ['a1', 'a2'] }, { ids: ['b1', 'b2', 'b3'] }, { ids: ['c1'] }, { ids: [] }]

describe('mistakeIds', () => {
  it('is empty with no progress', () => expect(mistakeIds({}, topics)).toEqual([]))
  it('lists only the w questions: most-wrong topic first, ties in course order, bank order inside', () => {
    const p: DmProgress = { a1: 'w', a2: 'r', b3: 'w', b1: 'w', b2: 'c', c1: 'w' }
    expect(mistakeIds(p, topics)).toEqual(['b1', 'b3', 'a1', 'c1'])
  })
  it('drops a saved id the bank no longer has', () => expect(mistakeIds({ gone: 'w', c1: 'w' }, topics)).toEqual(['c1']))
  it('loses a question put right', () => {
    const p = recordAnswer({ c1: 'w' }, 'c1', true)
    expect(p.c1).toBe('c')
    expect(mistakeIds(p, topics)).toEqual([])
  })
})

describe('applyMock', () => {
  const items = [
    { id: 'new-wrong', state: 'wrong' },
    { id: 'was-r', state: 'wrong' },
    { id: 'was-c', state: 'wrong' },
    { id: 'was-w', state: 'right' },
    { id: 'new-right', state: 'right' },
    { id: 'blank', state: 'blank' },
    { id: 'skipped', state: 'skipped' },
    { id: 'essay', state: 'graded' },
  ]
  const before: DmProgress = { 'was-r': 'r', 'was-c': 'c', 'was-w': 'w', blank: 'r' }
  it('marks wrong answers w even where they were right, puts a w right, leaves the unanswered alone', () => {
    expect(applyMock(before, items)).toEqual({ 'new-wrong': 'w', 'was-r': 'w', 'was-c': 'w', 'was-w': 'c', 'new-right': 'r', blank: 'r' })
  })
  it('a retry of the wrong ones never marks wrong', () => {
    expect(applyMock(before, items, true)).toEqual({ 'was-r': 'r', 'was-c': 'c', 'was-w': 'c', 'new-right': 'r', blank: 'r' })
  })
  it('returns the same object when nothing changes', () => {
    const p: DmProgress = { x: 'w', y: 'r' }
    expect(applyMock(p, [{ id: 'x', state: 'wrong' }, { id: 'y', state: 'right' }])).toBe(p)
  })
  it('keeps what an older Lab saved readable', () => {
    expect(applyMock(parseProgress('{"a":"r","b":"c"}'), [{ id: 'b', state: 'wrong' }])).toEqual({ a: 'r', b: 'w' })
  })
})

describe('recorded mocks', () => {
  it('parses defensively', () => {
    for (const bad of [null, undefined, '', '{', '{"a":1}', '3']) expect(parseMocks(bad)).toEqual([])
    expect(parseMocks('["a",1,null]')).toEqual(['a'])
  })
  it('keeps one entry per attempt and only the last ones', () => {
    expect(withMock(['a', 'b'], 'a')).toEqual(['b', 'a'])
    const many = Array.from({ length: MOCKS_KEPT }, (_, i) => `k${i}`)
    expect(withMock(many, 'new')).toHaveLength(MOCKS_KEPT)
    expect(withMock(many, 'new').at(-1)).toBe('new')
  })
  it('tells two starts of one paper apart', () => expect(mockKey({ examId: 'e', seed: 1, startedAt: 5 })).not.toBe(mockKey({ examId: 'e', seed: 1, startedAt: 6 })))
})

describe('the address', () => {
  it('is read back', () => expect(courseFromHash(MISTAKES_HASH)).toMatchObject({ course: 'dm', topic: null, mistakes: true }))
  it('keeps the question on screen', () => expect(courseFromHash(`${MISTAKES_HASH}&at=dm-x-1`)).toMatchObject({ mistakes: true, at: 'dm-x-1' }))
  it('is not one for other courses or other values', () => {
    expect(courseFromHash('#course=dbms&mistakes=1')).toBeNull()
    expect(courseFromHash('#course=dm&mistakes=0')?.mistakes).toBeUndefined()
    expect(courseFromHash('#course=dm&mistakes=1&at=<x>')?.at).toBeUndefined()
  })
})
