import { describe, expect, it } from 'vitest'
import { lastLabel, parseLast, parseProgress, recordAnswer, solvedIds, startIndex } from '../src/core/dmProgress'

describe('Data Mining course progress', () => {
  it('keeps the first try: right stays right, wrong becomes corrected only by a later right', () => {
    let p = recordAnswer({}, 'q1', true)
    expect(p.q1).toBe('r')
    p = recordAnswer(p, 'q1', false)
    expect(p.q1).toBe('r')
    let w = recordAnswer({}, 'q2', false)
    expect(w.q2).toBe('w')
    w = recordAnswer(w, 'q2', false)
    expect(w.q2).toBe('w')
    w = recordAnswer(w, 'q2', true)
    expect(w.q2).toBe('c')
    expect(solvedIds({ ...p, ...w }).sort()).toEqual(['q1', 'q2'])
  })
  it('counts a repeated Check once: the same object comes back', () => {
    const p = recordAnswer({}, 'q1', true)
    expect(recordAnswer(p, 'q1', true)).toBe(p)
  })
  it('reads what was saved defensively', () => {
    expect(parseProgress(null)).toEqual({})
    expect(parseProgress('not json')).toEqual({})
    expect(parseProgress('[1,2]')).toEqual({})
    expect(parseProgress('{"a":"r","b":"x","c":3,"d":"w"}')).toEqual({ a: 'r', d: 'w' })
  })
  it('opens a topic on the first question not answered correctly, else the first; none without questions', () => {
    expect(startIndex([], {})).toBeNull()
    expect(startIndex(['a', 'b', 'c'], {})).toBe(0)
    expect(startIndex(['a', 'b', 'c'], { a: 'r', b: 'w' })).toBe(1)
    expect(startIndex(['a', 'b'], { a: 'r', b: 'c' })).toBe(0)
  })
  it('words the menu line from the last topic and the progress', () => {
    const last = parseLast('{"topic":"clust-01","title":"K-means","ids":["a","b","c"]}')
    expect(lastLabel('Data Mining', last, { a: 'r', b: 'w' })).toBe('Data Mining · K-means 1/3')
    expect(lastLabel('Data Mining', parseLast('{"topic":null,"title":"","ids":[]}'), {})).toBe('Data Mining')
    expect(lastLabel('Data Mining', null, {})).toBe('Data Mining')
    expect(parseLast('{"topic":"a b"}')?.topic).toBeNull()
    expect(parseLast('garbage')).toBeNull()
  })
})
