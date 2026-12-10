import { describe, expect, it } from 'vitest'
import { emptyProgress, hasWork, readProgress, startOver, type PracticeProgress } from '../src/core/sqlPractice'
import { defaultZoom, zoomLabel } from '../src/core/practiceZoom'

const sections = [
  { id: 'one', taskIds: ['a', 'b'] },
  { id: 'two', taskIds: ['c'] },
]
const worked: PracticeProgress = {
  ...emptyProgress(),
  solved: ['a', 'c'],
  known: ['one', 'two'],
  peeked: ['b', 'c'],
  hints: { a: 1, c: 2 },
  drafts: { a: 'SELECT 1', c: 'SELECT 3' },
  solvedAt: { a: 1, c: 3 },
  failedAt: { b: 2, c: 4 },
  warm: { one: { day: 'd', ids: [] }, two: { day: 'd', ids: ['a'] } },
  warmFolded: ['two'],
  hideKnown: true,
}

describe('Start over', () => {
  it('clears one topic and leaves the others', () => {
    const p = startOver(worked, [sections[0]])
    expect(p).toMatchObject({ solved: ['c'], known: ['two'], peeked: ['c'], hints: { c: 2 }, drafts: { c: 'SELECT 3' }, solvedAt: { c: 3 }, failedAt: { c: 4 } })
    expect(Object.keys(p.warm)).toEqual(['two'])
  })

  it('clears all topics, keeping how the page looks', () => {
    expect(startOver(worked, sections)).toEqual({ ...emptyProgress(), hideKnown: true, warmFolded: ['two'] })
  })

  it('knows when there is nothing to clear', () => {
    expect(hasWork(sections, emptyProgress())).toBe(false)
    expect(hasWork(sections, readProgress(null))).toBe(false)
    expect(hasWork(sections, startOver(worked, sections))).toBe(false)
    expect(hasWork([sections[1]], startOver(worked, [sections[1]]))).toBe(false)
    expect(hasWork(sections, startOver(worked, [sections[1]]))).toBe(true)
  })

  it('counts an answer emptied by hand, and a known mark', () => {
    expect(hasWork(sections, { ...emptyProgress(), drafts: { a: '' } })).toBe(true)
    expect(hasWork([sections[1]], { ...emptyProgress(), known: ['two'] })).toBe(true)
  })
})

describe('default text size', () => {
  it('is 125% on a practice page and 100% elsewhere', () => {
    expect(zoomLabel(defaultZoom(true))).toBe('125%')
    expect(zoomLabel(defaultZoom(false))).toBe('100%')
  })
})
