// Student numbers and the scores CSV of lesson voting (src/core/lessonScores.ts), the phone's stored number (voteStorage) and the
// fetch calls (voteApi), without a server.
import { describe, expect, it, vi } from 'vitest'
import { cleanStudentNumber, computeScores, isStudentNumber, numberProblem, parseScores, scoresCsv, scoresFileName, type ScoresData } from '../src/core/lessonScores'
import type { ResultItem } from '../src/core/lessonResults'
import { loadNumber, numberFor, safeStore, saveNumber, NUMBER_KEY } from '../src/core/voteStorage'
import { parseRoomState, teacherReduce, teacherStart } from '../src/core/voting'
import { readScores, setAskNumber, setNumber, ApiError } from '../src/core/voteApi'

const ITEMS: ResultItem[] = [
  { step: 2, key: 'd7', text: 'q1', right: 'B' },
  { step: 3, key: 'd8', text: 'q2', right: 'C' },
  { step: 4, key: 'f3', text: 'fill', fill: [['WHERE'], ['ORDER BY']] },
]
const T = (min: number) => Date.UTC(2026, 11, 9, 13, 30 + min)
const iso = (min: number) => new Date(T(min)).toISOString()

describe('the student number', () => {
  it('accepts 8 digits starting with 20, spaces dropped', () => {
    expect(isStudentNumber('20260259')).toBe(true)
    expect(isStudentNumber(' 2026 0259 ')).toBe(true)
    expect(cleanStudentNumber(' 2026 0259 ')).toBe('20260259')
    for (const bad of ['', '2026025', '202602591', '19260259', '2026O259', '2026-0259', 'abc']) expect(isStudentNumber(bad), bad).toBe(false)
  })
  it('says what is wrong while typing, nothing for an empty field', () => {
    expect(numberProblem('')).toBeNull()
    expect(numberProblem('2026')).toBe('8 digits, you have 4.')
    expect(numberProblem('1234')).toMatch(/starts with 20/)
    expect(numberProblem('2026-02')).toBe('Digits only.')
    expect(numberProblem('2026 0259')).toBeNull()
  })
})

describe('parseScores', () => {
  it('null for a wrong secret or junk; bad rows dropped', () => {
    expect(parseScores(null)).toBeNull()
    expect(parseScores([])).toBeNull()
    const d = parseScores({
      ask_number: true,
      closed: [{ q: 'd7', at: iso(5) }, { q: 7 }],
      students: [
        { device: 1, number: '20260259', joined: iso(0), votes: [{ q: 'd7', a: 'b', at: iso(1) }, { q: 'd8', a: 'X', at: iso(2) }], fills: [{ q: 'f3', a: ['where', 'order by'], at: iso(3) }, { q: 'f3', a: [1] }] },
        { device: 2, number: 'not-a-number', joined: iso(0), votes: [], fills: [] },
      ],
    })!
    expect(d.askNumber).toBe(true)
    expect(d.closed).toEqual({ d7: T(5) })
    expect(d.devices).toHaveLength(1)
    expect(d.devices[0].votes).toEqual([{ q: 'd7', a: 'B', at: T(1) }])
    expect(d.devices[0].fills).toEqual([{ q: 'f3', a: ['where', 'order by'], at: T(3) }])
  })
})

const dev = (device: number, number: string, joinedMin: number, votes: [string, string, number][] = [], fills: [string, string[], number][] = []) => ({
  device,
  number,
  joined: T(joinedMin),
  votes: votes.map(([q, a, m]) => ({ q, a: a as 'A', at: T(m) })),
  fills: fills.map(([q, a, m]) => ({ q, a, at: T(m) })),
})

describe('computeScores', () => {
  const closed = { d7: T(10), d8: T(20), f3: T(30) }

  it('a student who was there all along: right, wrong, fill fully right; a seen step without an answer is 0', () => {
    const data: ScoresData = { askNumber: true, closed, devices: [dev(1, '20260001', 0, [['d7', 'B', 5], ['d8', 'A', 15]], [['f3', ['where', 'ORDER  BY'], 25]]), dev(2, '20260002', 0, [['d7', 'B', 5]])] }
    const [a, b] = computeScores(ITEMS, data)
    expect(a).toMatchObject({ number: '20260001', steps: [true, false, true], correct: 2, answered: 3, seen: 3, pct: 67, devices: 1 })
    expect(b).toMatchObject({ number: '20260002', steps: [true, false, false], correct: 1, answered: 1, seen: 3, pct: 33 })
  })

  it('a fill with one gap wrong is wrong', () => {
    const [a] = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(1, '20260001', 0, [], [['f3', ['WHERE', 'GROUP BY'], 25]])] })
    expect(a.steps[2]).toBe(false)
  })

  it('a late joiner: steps revealed before joining are blank and out of the denominator', () => {
    const [a] = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(1, '20260003', 12, [['d8', 'C', 15]])] })
    expect(a).toMatchObject({ steps: [null, true, false], correct: 1, answered: 1, seen: 2, pct: 50 })
  })

  it('a step never revealed: answered counts, not answered is blank', () => {
    const open = { d7: T(10) }
    const [a, b] = computeScores(ITEMS, { askNumber: true, closed: open, devices: [dev(1, '20260001', 0, [['d8', 'C', 15]]), dev(2, '20260002', 0)] })
    expect(a.steps).toEqual([false, true, null])
    expect(b).toMatchObject({ steps: [false, null, null], seen: 1, pct: 0 })
  })

  it('one number on two phones: one row, flagged, the later answer of a step counts', () => {
    const data: ScoresData = { askNumber: true, closed, devices: [dev(1, '20260001', 0, [['d7', 'A', 5], ['d8', 'C', 15]]), dev(2, '20260001', 3, [['d7', 'B', 7]])] }
    const rows = computeScores(ITEMS, data)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ steps: [true, true, false], devices: 2, answered: 2 })
  })

  it('nobody, or nothing seen: no rows / percent blank', () => {
    expect(computeScores(ITEMS, { askNumber: true, closed: {}, devices: [] })).toEqual([])
    const [a] = computeScores(ITEMS, { askNumber: true, closed: {}, devices: [dev(1, '20260001', 0)] })
    expect(a).toMatchObject({ seen: 0, pct: null, steps: [null, null, null] })
  })

  it('rows in order of arrival', () => {
    const rows = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(2, '20260222', 4), dev(1, '20260111', 1)] })
    expect(rows.map((r) => r.number)).toEqual(['20260111', '20260222'])
  })
})

describe('scoresCsv', () => {
  it('BOM, semicolons, quoted, CRLF, a column per step, the flag last', () => {
    const rows = computeScores(ITEMS, { askNumber: true, closed: { d7: T(10), d8: T(20), f3: T(30) }, devices: [dev(1, '20260001', 0, [['d7', 'B', 5]]), dev(2, '20260001', 1), dev(3, '20260003', 12)] })
    const csv = scoresCsv(ITEMS, rows)
    expect(csv.startsWith('﻿')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('"Student number";"Correct";"Answered";"Seen";"Percent";"Step 2 (d7)";"Step 3 (d8)";"Step 4 (f3)";"Same number on 2+ phones"')
    expect(lines[1]).toBe('"20260001";"1";"1";"3";"33";"1";"0";"0";"yes (2)"')
    expect(lines[2]).toBe('"20260003";"0";"0";"2";"0";"";"0";"0";""')
    expect(lines[3]).toBe('')
  })
  it('a file name with the room and the day', () => {
    expect(scoresFileName('K7M2P', new Date(T(0)))).toBe('lesson-K7M2P-scores-2026-12-09.csv')
  })
})

describe('the phone keeps its number', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return safeStore(() => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }))
  }
  it('per room; the last number fills the next room in; junk ignored', () => {
    const s = mem()
    expect(numberFor(s, 'K7M2P')).toBeNull()
    saveNumber(s, 'K7M2P', '20260259')
    expect(numberFor(s, 'K7M2P')).toBe('20260259')
    expect(numberFor(s, 'ABCDE')).toBeNull()
    expect(loadNumber(s).last).toBe('20260259')
    saveNumber(s, 'K7M2P', '123') // not a number: not kept
    expect(numberFor(s, 'K7M2P')).toBe('20260259')
    s.set(NUMBER_KEY, '{"room":"K7M2P","number":"99999999"}')
    expect(numberFor(s, 'K7M2P')).toBeNull()
    s.set(NUMBER_KEY, 'not json')
    expect(loadNumber(s)).toEqual({ room: null, number: null, last: null })
  })
  it('a browser that throws on storage keeps it for the page', () => {
    const s = safeStore(() => {
      throw new Error('blocked')
    })
    saveNumber(s, 'K7M2P', '20260259')
    expect(numberFor(s, 'K7M2P')).toBe('20260259')
  })
})

describe('the room says it asks', () => {
  it('parseRoomState: askNumber only when the server says true (absent before 0007)', () => {
    expect(parseRoomState({ q_key: null, counts: {}, ask_number: true })?.askNumber).toBe(true)
    expect(parseRoomState({ q_key: null, counts: {} })?.askNumber).toBeUndefined()
  })
  it('the teacher state follows the poll', () => {
    let s = teacherReduce(teacherStart(), { t: 'resume', code: 'K7M2P', secret: '00000000-0000-4000-8000-000000000001' })
    s = teacherReduce(s, { t: 'poll', room: parseRoomState({ q_key: 'd7', open: true, counts: {}, ask_number: true }) })
    expect(s.askNumber).toBe(true)
    s = teacherReduce(s, { t: 'poll', room: parseRoomState({ q_key: 'd7', open: true, counts: {} }) })
    expect(s.askNumber).toBe(false)
  })
})

describe('voteApi: the number calls', () => {
  const reply = (status: number, body: unknown) => new Response(status === 200 ? JSON.stringify(body) : String(body), { status })
  it('setNumber passes the server word through; unknown words are "unknown"', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, 'locked'))
    expect(await setNumber('K7M2P', 't', '20260259', f)).toBe('locked')
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ p_code: 'K7M2P', p_token: 't', p_number: '20260259' })
    expect(await setNumber('K7M2P', 't', '20260259', vi.fn().mockResolvedValue(reply(200, 'what')))).toBe('unknown')
  })
  it('without 0007: not-set-up, which the screens turn into "anonymous"', async () => {
    const missing = vi.fn().mockResolvedValue(reply(404, '{"code":"PGRST202"}'))
    await expect(setAskNumber('K7M2P', 's', true, missing)).rejects.toMatchObject({ kind: 'not-set-up' })
    await expect(readScores('K7M2P', 's', missing)).rejects.toBeInstanceOf(ApiError)
  })
  it('readScores: null for a wrong secret', async () => {
    expect(await readScores('K7M2P', 's', vi.fn().mockResolvedValue(reply(200, null)))).toBeNull()
    expect(await setAskNumber('K7M2P', 's', true, vi.fn().mockResolvedValue(reply(200, 'ok')))).toBe(true)
  })
})
