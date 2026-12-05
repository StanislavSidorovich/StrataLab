// A vote with 2, 3 or 4 options: the count travels to the phones in the room's label (no migration), and a vote for a letter beyond
// the question's options is ignored by the results slide, the live bars and the scores CSV.
import { describe, expect, it } from 'vitest'
import { computeResults, type ResultItem } from '../src/core/lessonResults'
import { computeScores, scoresCsv, type ScoresData } from '../src/core/lessonScores'
import { countsInRange, labelWithOptions, letterInRange, optionCount, parseRoomState, splitLabel, teacherReduce, teacherStart, teacherView } from '../src/core/voting'

describe('option count: in the label and back', () => {
  it('2 and 3 options go in the label; 4, none or nonsense leave it as it was', () => {
    expect(labelWithOptions('Step 6 of 12', 3)).toBe('Step 6 of 12 · A–C')
    expect(labelWithOptions('Step 2 of 12', 2)).toBe('Step 2 of 12 · A–B')
    expect(labelWithOptions('Step 1 of 12', 4)).toBe('Step 1 of 12')
    expect(labelWithOptions('Step 1 of 12')).toBe('Step 1 of 12')
    for (const bad of [0, 1, 5, 2.5, NaN]) expect(labelWithOptions('Step 1 of 12', bad)).toBe('Step 1 of 12')
  })

  it('the phone reads the count and shows the label without it', () => {
    for (const n of [2, 3, 4]) expect(splitLabel(labelWithOptions('Step 6 of 12', n))).toEqual({ label: 'Step 6 of 12', options: n })
  })

  it('a label without a count (an older room, a built-in question, nothing) means A to D, never fewer', () => {
    expect(splitLabel('Question 2')).toEqual({ label: 'Question 2', options: 4 })
    expect(splitLabel(null)).toEqual({ label: null, options: 4 })
    expect(splitLabel(undefined)).toEqual({ label: null, options: 4 })
    // only the exact suffix counts: anything else is a label like any other
    expect(splitLabel('Step 1 · A–D').options).toBe(4)
    expect(splitLabel('Step 1 · A–A').options).toBe(4)
    expect(splitLabel('A–C in the middle').options).toBe(4)
  })

  it('a label that would pass the server\'s 80 characters keeps no count (the phone then shows A to D)', () => {
    const long = 'x'.repeat(76)
    expect(labelWithOptions(long, 3)).toBe(long)
    expect(labelWithOptions('x'.repeat(74), 3)).toHaveLength(80)
  })

  it('the room state passes the label through as the server gives it (the phone splits it)', () => {
    const r = parseRoomState({ q_key: 'p:jorge:1', q_label: 'Step 6 of 12 · A–C', open: true, counts: { A: 1, B: 0, C: 2, D: 0 } })
    expect(splitLabel(r!.q_label)).toEqual({ label: 'Step 6 of 12', options: 3 })
  })

  it('optionCount and letterInRange', () => {
    expect([2, 3, 4, undefined, 1, 7].map(optionCount)).toEqual([2, 3, 4, 4, 4, 4])
    expect(letterInRange('C', 3)).toBe(true)
    expect(letterInRange('D', 3)).toBe(false)
    expect(letterInRange('C', 2)).toBe(false)
    expect(letterInRange('D', undefined)).toBe(true)
  })
})

describe('option count: votes beyond the options are ignored', () => {
  it('countsInRange zeroes the letters past the count, keeps the shape', () => {
    expect(countsInRange({ A: 1, B: 2, C: 3, D: 4 }, 2)).toEqual({ A: 1, B: 2, C: 0, D: 0 })
    expect(countsInRange({ A: 1, B: 2, C: 3, D: 4 }, 4)).toEqual({ A: 1, B: 2, C: 3, D: 4 })
  })

  it('the live bars on the projector: a D on a 3-option question is not counted', () => {
    const live = teacherReduce(teacherReduce(teacherStart(), { t: 'created', code: 'K7M2P', secret: '123e4567-e89b-42d3-a456-426614174000' }), {
      t: 'poll',
      room: { q_key: 'p:jorge:1', q_label: 'Step 6 of 12 · A–C', open: true, counts: { A: 2, B: 0, C: 1, D: 3 }, total: 6 },
    })
    const v = teacherView(live, { key: 'p:jorge:1', label: 'Step 6 of 12 · A–C', options: 3 })
    expect(v.total).toBe(3)
    expect(v.shares!.map((s) => s.count)).toEqual([2, 0, 1, 0])
    expect(v.shares!.map((s) => s.pct)).toEqual([67, 0, 33, 0])
    // only out-of-range votes: no bars, as with no votes
    const onlyD = teacherReduce(live, { t: 'poll', room: { q_key: 'p:jorge:1', q_label: 'x', open: true, counts: { A: 0, B: 0, C: 0, D: 2 }, total: 2 } })
    expect(teacherView(onlyD, { key: 'p:jorge:1', label: 'x', options: 3 })).toMatchObject({ total: 0, shares: null })
  })

  const ITEMS: ResultItem[] = [
    { step: 1, key: 'p:demo:1', text: 'three', right: 'C', options: 3 },
    { step: 2, key: 'p:demo:2', text: 'two', right: 'B', options: 2 },
    { step: 3, key: 'p:demo:3', text: 'four', right: 'D', options: 4 },
  ]

  it('the results slide: phones and typed hands both lose the letters past the count', () => {
    const rows = computeResults(ITEMS, { 'p:demo:1': { A: 1, B: 0, C: 3, D: 4 }, 'p:demo:2': { A: 0, B: 0, C: 2, D: 1 }, 'p:demo:3': { A: 1, B: 0, C: 0, D: 1 } }, { 'p:demo:2': ['1', '3', '0', '9'] })
    expect(rows[0]).toMatchObject({ total: 4, rightPct: 75, source: 'phones', counts: { A: 1, B: 0, C: 3, D: 0 } })
    // phones voted only past the count: nothing counted from them, the hands win
    expect(rows[1]).toMatchObject({ total: 4, rightPct: 75, source: 'hands' })
    expect(rows[2]).toMatchObject({ total: 2, rightPct: 50 })
  })

  const T = (min: number) => Date.UTC(2026, 11, 9, 13, 30 + min)
  const dev = (device: number, number: string, votes: [string, 'A' | 'B' | 'C' | 'D', number][]) => ({ device, number, joined: T(0), votes: votes.map(([q, a, at]) => ({ q, a, at: T(at) })), fills: [] })

  it('scores: a letter past the count is as if never sent (not answered, and not a right or wrong answer)', () => {
    const data: ScoresData = {
      askNumber: true,
      closed: { 'p:demo:1': T(10), 'p:demo:2': T(20), 'p:demo:3': T(30) },
      devices: [
        // right on the 3-option step, a crafted C on the 2-option step, D on the 4-option step (right)
        dev(1, '20260001', [['p:demo:1', 'C', 5], ['p:demo:2', 'C', 15], ['p:demo:3', 'D', 25]]),
        // a valid B and then a stale D later: the B stands
        dev(2, '20260002', [['p:demo:1', 'B', 5], ['p:demo:1', 'D', 6], ['p:demo:2', 'B', 15]]),
      ],
    }
    const [a, b] = computeScores(ITEMS, data)
    expect(a).toMatchObject({ steps: [true, false, true], answered: 2, correct: 2, seen: 3 })
    expect(b).toMatchObject({ steps: [false, true, false], answered: 2, correct: 1, seen: 3 })
    // the CSV keeps its shape: one column per step
    const csv = scoresCsv(ITEMS, [a, b]).replace('﻿', '').trim().split('\r\n')
    expect(csv[0]).toBe('"Student number";"Correct";"Answered";"Seen";"Percent";"Step 1 (p:demo:1)";"Step 2 (p:demo:2)";"Step 3 (p:demo:3)";"Same number on 2+ phones"')
    expect(csv[1]).toBe('"20260001";"2";"2";"3";"67";"1";"0";"1";""')
  })
})
