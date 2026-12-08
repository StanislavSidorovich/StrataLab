// A quiz ended early, the hardest questions' order, the podium and the presenter timer (src/core/lessonQuiz.ts).
import { describe, expect, it } from 'vitest'
import { countedItems, emptyQuiz, hardestFirst, podiumColumns, quizForRoom, quizRevealed, readPreset, readQuizStore, scoredOutOf, timerPause, timerReset, timerSeconds, timerStart, timerView } from '../src/core/lessonQuiz'
import { computeResults, type ResultItem } from '../src/core/lessonResults'
import { computeScores, scoresCsv, topThree, type DeviceAnswers, type ScoresData } from '../src/core/lessonScores'

const ITEMS: ResultItem[] = [1, 2, 3, 4].map((n) => ({ step: n, key: `d${n}`, text: `q${n}`, right: 'A' }))
const phone = (device: number, name: string, joined: number, answers: string): DeviceAnswers => ({
  device,
  number: name,
  joined,
  votes: [...answers].flatMap((a, i) => (a === '-' ? [] : [{ q: `d${i + 1}`, a: a as 'A', at: joined + i + device }])),
  fills: [],
})
const ENDED = { code: 'K7M2P', revealed: ['d1', 'd2'], ended: true }

describe('which questions count', () => {
  it('all of them while the quiz was not ended, as before', () => {
    expect(countedItems(ITEMS, emptyQuiz(), {}).map((i) => i.key)).toEqual(['d1', 'd2', 'd3', 'd4'])
  })
  it('after an early end only the revealed ones, here or in the room', () => {
    expect(countedItems(ITEMS, ENDED, null).map((i) => i.key)).toEqual(['d1', 'd2'])
    expect(countedItems(ITEMS, ENDED, { d4: 5 }).map((i) => i.key)).toEqual(['d1', 'd2', 'd4'])
    expect(countedItems(ITEMS, { ...ENDED, revealed: [] }, {})).toEqual([])
  })
  it('a question shown but not revealed is left out of every score, the top 3 and the CSV, even when phones answered it', () => {
    const data: ScoresData = { askNumber: true, closed: { d1: 100, d2: 200 }, devices: [phone(1, 'Ana', 10, 'AAA'), phone(2, 'Bo', 20, 'ABA'), phone(3, 'Late', 150, '-A')] }
    const items = countedItems(ITEMS, ENDED, data.closed)
    const rows = computeScores(items, data, 'nickname')
    expect(rows.map((r) => [r.number, r.correct, r.seen, r.pct])).toEqual([['Ana', 2, 2, 100], ['Bo', 1, 2, 50], ['Late', 1, 1, 100]])
    expect(scoredOutOf(rows)).toBe(2)
    expect(topThree(rows)[0]).toMatchObject({ place: 1, correct: 2, names: ['Ana'] })
    const csv = scoresCsv(items, rows, 'nickname')
    expect(csv).toContain('"Step 2 (d2)"')
    expect(csv).not.toContain('d3')
    expect(csv).toContain('"Late";"1";"1";"1";"100";"";"1"')
  })
  it('nothing revealed: no questions, no NaN', () => {
    const rows = computeScores([], { askNumber: true, closed: {}, devices: [phone(1, 'Ana', 1, 'A')] }, 'nickname')
    expect(rows[0]).toMatchObject({ correct: 0, seen: 0, pct: null })
    expect(scoredOutOf(rows)).toBe(0)
    expect(topThree(rows)).toEqual([])
  })
})

describe('the record kept for the lesson', () => {
  it('carries reveals made before the room into it, and starts empty for another room', () => {
    const hands = quizRevealed(emptyQuiz(), 'd1')
    expect(quizForRoom(hands, 'K7M2P')).toEqual({ code: 'K7M2P', revealed: ['d1'], ended: false })
    expect(quizForRoom(ENDED, 'AB234')).toEqual(emptyQuiz('AB234'))
    expect(quizForRoom(ENDED, null)).toBe(ENDED) // the room is not picked up yet after a reload
    expect(quizForRoom(ENDED, 'K7M2P')).toBe(ENDED)
    expect(quizRevealed(ENDED, 'd1')).toBe(ENDED)
  })
  it('reads back safely', () => {
    expect(readQuizStore(JSON.stringify({ 'plan:d1': ENDED }))).toEqual({ 'plan:d1': ENDED })
    for (const bad of [null, '', 'x', '[]', '{"a":1}', '{"a":{"code":1}}']) expect(readQuizStore(bad)).toEqual({})
  })
})

describe('the hardest questions', () => {
  const c = (A: number, B: number) => ({ A, B, C: 0, D: 0 })
  it('worst first, then more voters, then plan order; no votes last', () => {
    const rows = computeResults([...ITEMS, { step: 5, key: 'd5', text: 'q5', right: 'A' }], { d2: c(1, 1), d3: c(0, 3), d4: c(2, 2), d5: c(4, 0) }, null)
    expect(hardestFirst(rows).map((r) => r.key)).toEqual(['d3', 'd4', 'd2', 'd5', 'd1'])
  })
  it('all right, all wrong, nobody', () => {
    expect(hardestFirst(computeResults(ITEMS.slice(0, 2), { d1: c(1, 0), d2: c(0, 1) }, null)).map((r) => r.rightPct)).toEqual([0, 100])
    expect(hardestFirst(computeResults(ITEMS, {}, null)).map((r) => [r.step, r.rightPct])).toEqual([[1, null], [2, null], [3, null], [4, null]])
  })
})

describe('the podium', () => {
  it('2nd left, 1st middle, 3rd right; a shared place leaves the next one empty', () => {
    // two phones with the same times and answers: they share 1st
    const data: ScoresData = { askNumber: true, closed: {}, devices: [phone(1, 'Ana', 10, 'AA'), { ...phone(1, 'Bo', 10, 'AA'), device: 2 }, phone(3, 'Cy', 10, 'AB')] }
    const places = topThree(computeScores(ITEMS, data, 'nickname'))
    expect(podiumColumns(places).map((p) => [p.place, p.at?.names ?? null])).toEqual([[2, null], [1, ['Ana', 'Bo']], [3, ['Cy']]])
  })
  it('one student', () => {
    const places = topThree(computeScores(ITEMS, { askNumber: true, closed: {}, devices: [phone(1, 'Ana', 10, 'A')] }, 'nickname'))
    expect(podiumColumns(places).map((p) => p.at?.names ?? null)).toEqual([null, ['Ana'], null])
  })
})

describe('the presenter timer', () => {
  it('takes the kept preset, else the question length', () => {
    expect(readPreset('60')).toBe(60)
    for (const bad of [null, '', '61', 'auto', ' 60']) expect(readPreset(bad)).toBeNull()
    expect([timerSeconds(null, 'short'), timerSeconds(null, undefined), timerSeconds(null, 'long'), timerSeconds(30, 'long')]).toEqual([20, 45, 90, 30])
  })
  it('counts down, turns amber at 10 s and red at 0, then counts on', () => {
    const t = timerStart(timerReset(), 1000)
    expect(timerView(timerReset(), 30, 999_999)).toEqual({ text: '30 s', tone: 'plain' })
    expect(timerView(t, 30, 1000 + 19_000)).toEqual({ text: '11 s', tone: 'plain' })
    expect(timerView(t, 30, 1000 + 20_000)).toEqual({ text: '10 s', tone: 'amber' })
    expect(timerView(t, 30, 1000 + 30_000)).toEqual({ text: '0 s', tone: 'red' })
    expect(timerView(t, 30, 1000 + 35_400)).toEqual({ text: '+5 s', tone: 'red' })
  })
  it('pauses and goes on; start twice and pause twice change nothing', () => {
    const paused = timerPause(timerStart(timerReset(), 0), 5000)
    expect(timerPause(paused, 90_000)).toBe(paused)
    expect(timerView(paused, 30, 90_000).text).toBe('25 s')
    const on = timerStart(paused, 100_000)
    expect(timerStart(on, 105_000)).toBe(on)
    expect(timerView(on, 30, 105_000).text).toBe('20 s')
  })
})
