// Answer times on the teacher's laptop (v0.103.0): from the vote count it already polls.
import { describe, expect, it } from 'vitest'
import { averageSeconds, emptyTiming, medianSeconds, questionSeconds, questionTimes, medians, quizTimeText, readTiming, timingEnd, timingPoll, timingReveal, type Timing } from '../src/core/lessonTiming'
import { scoresCsv } from '../src/core/lessonScores'

const walk = (polls: [now: number, total: number][], t: Timing = emptyTiming()) => polls.reduce((a, [now, total]) => timingPoll(a, 'K', 'w1', total, true, now), t)

describe('timing', () => {
  it('times each new vote from the opening, and takes the median', () => {
    const t = walk([[1000, 0], [3000, 1], [5000, 1], [11_000, 3]])
    expect(t.steps.w1).toEqual({ opened: 1000, seen: [3000, 11_000, 11_000] })
    expect(medianSeconds(t.steps.w1)).toBe(10)
    expect(medians(t, ['w1', 'w2'])).toEqual({ w1: 10 })
  })
  it('adds nothing after Reveal, on a closed step, or with zero votes', () => {
    const t = timingReveal(walk([[1000, 0], [3000, 1]]), 'K', 'w1', 4000)
    expect(walk([[9000, 5]], t)).toBe(t)
    expect(timingPoll(emptyTiming('K'), 'K', 'w2', 4, false, 1).steps).toEqual({})
    expect(medianSeconds(walk([[1000, 0]]).steps.w1)).toBeNull()
  })
  it('counts a question revealed before any poll saw it, with no answer time', () => {
    const t = timingReveal(walk([[1000, 0]]), 'K', 'w2', 2000)
    expect(t.steps.w2).toEqual({ opened: 2000, revealed: 2000, seen: [] })
    expect(quizTimeText(timingEnd(t, 'K', 5000), ['w1', 'w2'])).toBe('2 questions in 4 s')
    expect(walk([[9000, 3]], timingReveal(t, 'K', 'w1', 3000)).steps.w1.seen).toEqual([])
  })
  it('does not time votes that were there before it looked; another room starts again', () => {
    const t = walk([[1000, 2], [5000, 3]])
    expect(medianSeconds(t.steps.w1)).toBe(4)
    expect(timingPoll(t, 'OTHER', 'w3', 0, true, 1).steps).toEqual({ w3: { opened: 1, seen: [] } })
  })
  it('survives a reload and ignores a broken record', () => {
    const t = walk([[1000, 1], [3000, 2]])
    expect(readTiming(JSON.stringify(t))).toEqual(t)
    expect(readTiming('{oops')).toEqual(emptyTiming())
  })
  it('the whole quiz: from the first question to Results, kept across a reload; opening a question again restarts nothing', () => {
    let t = walk([[1000, 0], [11_000, 2]])
    t = timingPoll(t, 'K', 'w2', 0, true, 600_000)
    t = timingPoll(t, 'K', 'w2', 1, true, 650_000)
    expect(quizTimeText(t, ['w1', 'w2'])).toBeNull() // not at Results yet
    t = timingEnd(t, 'K', 1_121_000)
    expect(timingEnd(t, 'K', 9_999_999)).toBe(t)
    expect(quizTimeText(readTiming(JSON.stringify(t)), ['w1', 'w2', 'w3'])).toBe('2 questions in 18 min 40 s · median 10 s per answer')
    const on = timingPoll(t, 'K', 'w3', 0, true, 1_200_000)
    expect(on.ended).toBeUndefined()
    expect(timingEnd(on, 'K', 1_300_000).steps.w1.opened).toBe(1000)
    expect(quizTimeText(timingEnd(walk([[0, 0]]), 'K', 40_000), ['w1'])).toBe('1 question in 40 s')
    expect(timingEnd(emptyTiming('K'), 'K', 1)).toEqual(emptyTiming('K'))
  })
  it('the scores CSV gets a last "Median s" row only when something was timed', () => {
    const items = [{ step: 1, key: 'w1', text: 'q' }, { step: 2, key: 'w2', text: 'q' }]
    expect(scoresCsv(items, [], 'nickname')).not.toContain('Median')
    expect(scoresCsv(items, [], 'nickname', { w2: 12 }).trim().split('\r\n').at(-1)).toBe('"Median s";"";"";"";"";"";"12"')
  })
})

describe('time on screen per question (v0.109.0)', () => {
  it('is opening to Reveal, only for revealed questions, never negative, no NaN on an empty quiz', () => {
    let t = walk([[1000, 0]])
    expect(questionSeconds(t.steps.w1)).toBeNull()
    t = timingReveal(t, 'K', 'w1', 46_000)
    t = timingReveal(t, 'K', 'w2', 2000) // revealed before any poll: 0 s
    expect(questionTimes(t, ['w1', 'w2', 'w3'])).toEqual({ w1: 45, w2: 0 })
    expect(averageSeconds(questionTimes(t, ['w1', 'w2']))).toBe(23)
    expect(averageSeconds(questionTimes(emptyTiming('K'), ['w1']))).toBeNull()
    expect(questionSeconds({ opened: 5000, revealed: 1000, seen: [] })).toBe(0)
  })
  it('the scores CSV gets "Question s" and "Average question s" rows after the median row', () => {
    const items = [{ key: 'w1', step: 1 }, { key: 'w2', step: 2 }] as never
    const last = scoresCsv(items, [], 'nickname', { w2: 12 }, null, { w1: 40, w2: 20 }).trim().split('\r\n').slice(-3)
    expect(last).toEqual(['"Median s";"";"";"";"";"";"12"', '"Question s";"";"";"";"";"40";"20"', '"Average question s";"30";"";"";"";"";""'])
    expect(scoresCsv(items, [], 'nickname', {}, null, {}).trim().split('\r\n')).toHaveLength(1)
  })
})
