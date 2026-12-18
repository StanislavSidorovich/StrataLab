// Student numbers and the scores CSV of lesson voting (src/core/lessonScores.ts), the phone's stored number (voteStorage) and the
// fetch calls (voteApi), without a server.
import { describe, expect, it, vi } from 'vitest'
import { ASK_MODE, cleanNickname, cleanStudentNumber, computeScores, isNickname, isStudentNumber, nicknameProblem, numberProblem, parseScores, scoresCsv, scoresFileName, topThree, type DeviceAnswers, type ScoresData } from '../src/core/lessonScores'
import type { ResultItem } from '../src/core/lessonResults'
import { loadNumber, numberFor, safeStore, saveNumber, NICKNAME_KEY, NUMBER_KEY } from '../src/core/voteStorage'
import { parseRoomState, teacherReduce, teacherStart } from '../src/core/voting'
import { checkNicknames, readScores, setAskNumber, setNickname, setNumber, ApiError } from '../src/core/voteApi'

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
    }, 'number')!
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
    const [a, b] = computeScores(ITEMS, data, 'number')
    expect(a).toMatchObject({ number: '20260001', steps: [true, false, true], correct: 2, answered: 3, seen: 3, pct: 67, devices: 1 })
    expect(b).toMatchObject({ number: '20260002', steps: [true, false, false], correct: 1, answered: 1, seen: 3, pct: 33 })
  })

  it('a fill with one gap wrong is wrong', () => {
    const [a] = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(1, '20260001', 0, [], [['f3', ['WHERE', 'GROUP BY'], 25]])] }, 'number')
    expect(a.steps[2]).toBe(false)
  })

  it('a late joiner: steps revealed before joining are blank and out of the denominator', () => {
    const [a] = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(1, '20260003', 12, [['d8', 'C', 15]])] }, 'number')
    expect(a).toMatchObject({ steps: [null, true, false], correct: 1, answered: 1, seen: 2, pct: 50 })
  })

  it('a step never revealed: answered counts, not answered is blank', () => {
    const open = { d7: T(10) }
    const [a, b] = computeScores(ITEMS, { askNumber: true, closed: open, devices: [dev(1, '20260001', 0, [['d8', 'C', 15]]), dev(2, '20260002', 0)] }, 'number')
    expect(a.steps).toEqual([false, true, null])
    expect(b).toMatchObject({ steps: [false, null, null], seen: 1, pct: 0 })
  })

  it('one number on two phones: one row, flagged, the later answer of a step counts', () => {
    const data: ScoresData = { askNumber: true, closed, devices: [dev(1, '20260001', 0, [['d7', 'A', 5], ['d8', 'C', 15]]), dev(2, '20260001', 3, [['d7', 'B', 7]])] }
    const rows = computeScores(ITEMS, data, 'number')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ steps: [true, true, false], devices: 2, answered: 2 })
  })

  it('nobody, or nothing seen: no rows / percent blank', () => {
    expect(computeScores(ITEMS, { askNumber: true, closed: {}, devices: [] }, 'number')).toEqual([])
    const [a] = computeScores(ITEMS, { askNumber: true, closed: {}, devices: [dev(1, '20260001', 0)] }, 'number')
    expect(a).toMatchObject({ seen: 0, pct: null, steps: [null, null, null] })
  })

  it('rows in order of arrival', () => {
    const rows = computeScores(ITEMS, { askNumber: true, closed, devices: [dev(2, '20260222', 4), dev(1, '20260111', 1)] }, 'number')
    expect(rows.map((r) => r.number)).toEqual(['20260111', '20260222'])
  })
})

describe('scoresCsv', () => {
  it('BOM, semicolons, quoted, CRLF, a column per step, the flag last', () => {
    const rows = computeScores(ITEMS, { askNumber: true, closed: { d7: T(10), d8: T(20), f3: T(30) }, devices: [dev(1, '20260001', 0, [['d7', 'B', 5]]), dev(2, '20260001', 1), dev(3, '20260003', 12)] }, 'number')
    const csv = scoresCsv(ITEMS, rows, 'number')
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
    expect(numberFor(s, 'K7M2P', 'number')).toBeNull()
    saveNumber(s, 'K7M2P', '20260259', 'number')
    expect(numberFor(s, 'K7M2P', 'number')).toBe('20260259')
    expect(numberFor(s, 'ABCDE', 'number')).toBeNull()
    expect(loadNumber(s, 'number').last).toBe('20260259')
    saveNumber(s, 'K7M2P', '123', 'number') // not a number: not kept
    expect(numberFor(s, 'K7M2P', 'number')).toBe('20260259')
    s.set(NUMBER_KEY, '{"room":"K7M2P","number":"99999999"}')
    expect(numberFor(s, 'K7M2P', 'number')).toBeNull()
    s.set(NUMBER_KEY, 'not json')
    expect(loadNumber(s, 'number')).toEqual({ room: null, number: null, last: null })
  })
  it('a browser that throws on storage keeps it for the page', () => {
    const s = safeStore(() => {
      throw new Error('blocked')
    })
    saveNumber(s, 'K7M2P', '20260259', 'number')
    expect(numberFor(s, 'K7M2P', 'number')).toBe('20260259')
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

describe('the nickname', () => {
  it('is what phones are asked for by default', () => {
    expect(ASK_MODE).toBe('nickname')
  })
  it('trimmed, spaces collapsed, 1 to 20 characters', () => {
    expect(cleanNickname('  Ana \t  Maria\n')).toBe('Ana Maria')
    for (const ok of ['A', 'Ana', '20260259', 'x'.repeat(20), '🦊'.repeat(20), '  ' + 'y'.repeat(20) + '  ']) expect(isNickname(ok), ok).toBe(true)
    for (const bad of ['', '   ', '​​', '‍', '‮', 'x'.repeat(21)]) expect(isNickname(bad), JSON.stringify(bad)).toBe(false)
  })
  it('says what is wrong, nothing for an empty field', () => {
    expect(nicknameProblem('')).toBeNull()
    expect(nicknameProblem('   ')).toBe('Type a nickname.')
    expect(nicknameProblem('x'.repeat(23))).toBe('20 characters at most, you have 23.')
    expect(nicknameProblem('Ana')).toBeNull()
  })
  it('the phone keeps it apart from a student number, and without storage', () => {
    const m = new Map<string, string>([[NUMBER_KEY, '{"room":"K7M2P","number":"20260259","last":"20260259"}']])
    const s = safeStore(() => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }))
    expect(loadNumber(s).last).toBeNull() // an old student number is never filled in as a nickname
    saveNumber(s, 'K7M2P', 'Ana')
    expect(numberFor(s, 'K7M2P')).toBe('Ana')
    saveNumber(s, 'K7M2P', '   ')
    expect(numberFor(s, 'K7M2P')).toBe('Ana')
    expect(m.has(NICKNAME_KEY)).toBe(true)
    const blocked = safeStore(() => {
      throw new Error('blocked')
    })
    saveNumber(blocked, 'K7M2P', 'Ana')
    expect(numberFor(blocked, 'K7M2P')).toBe('Ana')
  })
  it('the calls: the nickname function, and a project without 0008 is not set up', async () => {
    const f = vi.fn().mockResolvedValue(new Response('"ok"', { status: 200 }))
    expect(await setNickname('K7M2P', 't', 'Ana', f)).toBe('ok')
    expect(f.mock.calls[0][0]).toMatch(/rpc\/lesson_set_nickname$/)
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ p_code: 'K7M2P', p_token: 't', p_nickname: 'Ana' })
    await expect(checkNicknames(vi.fn().mockResolvedValue(new Response('{"code":"PGRST202"}', { status: 404 })))).rejects.toMatchObject({ kind: 'not-set-up' })
    await expect(checkNicknames(vi.fn().mockResolvedValue(new Response('"invalid"', { status: 200 })))).resolves.toBeUndefined()
  })
})

describe('nicknames in the scores', () => {
  const closed = { d7: T(10), d8: T(20), f3: T(30) }
  const data = (...devices: ScoresData['devices']): ScoresData => ({ askNumber: true, closed, devices })

  it('one name on two phones is two people; case and a typed "(2)" do not merge either', () => {
    const rows = computeScores(ITEMS, data(dev(1, 'Ana', 0, [['d7', 'B', 5]]), dev(2, 'Ana (2)', 1), dev(3, 'Ana', 2), dev(4, 'ana', 3)))
    expect(rows.map((r) => [r.number, r.correct, r.devices])).toEqual([['Ana', 1, 1], ['Ana (2)', 0, 1], ['Ana (3)', 0, 1], ['ana', 0, 1]])
  })
  it('parseScores keeps nicknames and drops invisible ones', () => {
    const d = parseScores({ ask_number: true, students: [{ number: ' Ana ' }, { number: '​' }, { number: 'x'.repeat(40) }] })!
    expect(d.devices.map((x) => x.number)).toEqual(['Ana'])
  })
  it('the CSV says Nickname, has no same-number column, and defuses a formula', () => {
    const lines = scoresCsv(ITEMS, computeScores(ITEMS, data(dev(1, '=1+1', 0, [['d7', 'B', 5]])))).slice(1).split('\r\n')
    expect(lines[0]).toBe('"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 2 (d7)";"Step 3 (d8)";"Step 4 (f3)"')
    expect(lines[1]).toBe('"\'=1+1";"1";"1";"3";"33";"1";"0";"0"')
  })

  it('the CSV with nobody is its heading; a non-ASCII name stays as typed; a question closed without votes still has its time', () => {
    expect(scoresCsv(ITEMS, [])).toBe('\uFEFF"Nickname";"Correct";"Answered";"Seen";"Percent";"Step 2 (d7)";"Step 3 (d8)";"Step 4 (f3)"\r\n')
    const rows = computeScores(ITEMS, data(dev(1, 'João Ñ 🚀', 0, [['d7', 'B', 5]])))
    // d8 was revealed with no vote: no median for it, 0 for who saw it, its time on screen kept
    const lines = scoresCsv(ITEMS, rows, 'nickname', { d7: 12 }, null, { d7: 30, d8: 41 }).slice(1).split('\r\n')
    expect(lines.slice(1)).toEqual([
      '"João Ñ 🚀";"1";"1";"3";"33";"1";"0";"0"',
      '"Median s";"";"";"";"";"12";"";""',
      '"Question s";"";"";"";"";"30";"41";""',
      '"Average question s";"36";"";"";"";"";"";""',
      '',
    ])
  })

  const top = (...devices: ScoresData['devices']) => topThree(computeScores(ITEMS, data(...devices))).map((p) => [p.place, p.names.join('+'), p.correct])

  it('top 3: nobody, or nobody with a right answer, is an empty list', () => {
    expect(top()).toEqual([])
    expect(top(dev(1, 'Ana', 0, [['d7', 'A', 5]]))).toEqual([])
  })
  it('by correct answers, three places at most', () => {
    const all: [string, string, number][] = [['d7', 'B', 5], ['d8', 'C', 15]]
    expect(top(dev(1, 'D', 0), dev(2, 'C', 0, [['d7', 'B', 5]]), dev(3, 'B', 0, all), dev(4, 'A', 0, all, [['f3', ['where', 'order by'], 25]]), dev(5, 'E', 1, [['d7', 'B', 9]]))).toEqual([
      [1, 'A', 3],
      [2, 'B', 2],
      [3, 'C', 1], // E has one right too, answered later than C
    ])
  })
  it('equal on correct and the same steps answered: the faster total first, equal times tied', () => {
    expect(top(dev(1, 'Slow', 0, [['d7', 'B', 9]]), dev(2, 'Fast', 0, [['d7', 'B', 2]]), dev(3, 'Also', 0, [['d7', 'B', 2]]))).toEqual([
      [1, 'Fast+Also', 1],
      [3, 'Slow', 1],
    ])
  })
  it('equal on correct but different steps answered: still ranked, by response time on the right answers', () => {
    expect(top(dev(1, 'Ana', 0, [['d7', 'B', 9]]), dev(2, 'Ben', 0, [['d7', 'B', 2], ['d8', 'A', 12]]))).toEqual([[1, 'Ben', 1], [2, 'Ana', 1]])
  })
})

describe('topThree tie-break by response time', () => {
  const its = [1, 2, 3].map((n) => ({ step: n, key: `t${n}`, text: `q${n}`, right: 'A' as const }))
  const dv = (device: number, name: string, joined: number, votes: [string, 'A' | 'B', number][]): DeviceAnswers => ({
    device, number: name, joined, votes: votes.map(([q, a, at]) => ({ q, a, at })), fills: [],
  })
  const top = (devices: DeviceAnswers[], opened?: Record<string, number>) =>
    topThree(computeScores(its, { askNumber: true, closed: { t1: 9e3, t2: 9e3, t3: 9e3 }, devices }, 'nickname', opened)).map((p) => [p.place, p.names])
  it('same steps: the faster mean goes first', () => {
    expect(top([dv(1, 'Slow', 0, [['t1', 'A', 50], ['t2', 'A', 150]]), dv(2, 'Fast', 0, [['t1', 'A', 10], ['t2', 'A', 120]])], { t1: 0, t2: 100 })).toEqual([[1, ['Fast']], [2, ['Slow']]])
  })
  it('different steps are compared by response time, not shared', () => {
    const d = [dv(1, 'Ana', 0, [['t1', 'A', 10], ['t2', 'A', 120]]), dv(2, 'Bo', 0, [['t1', 'A', 30], ['t3', 'A', 230]]), dv(3, 'Cy', 0, [['t2', 'A', 140], ['t3', 'A', 205]])]
    expect(top(d, { t1: 0, t2: 100, t3: 200 })).toEqual([[1, ['Ana']], [2, ['Cy']], [3, ['Bo']]]) // 15, 22.5, 30 ms
  })
  it('a late joiner is not slower for the step he missed', () => {
    const d = [dv(1, 'Early', 0, [['t1', 'A', 100], ['t2', 'A', 1100]]), dv(2, 'Late', 900, [['t2', 'A', 1020], ['t3', 'A', 2020]])]
    // both 2 correct; Late answered in 20 s each, Early in 100 and 100 (opened t1 0, t2 1000)
    expect(top(d, { t1: 0, t2: 1000, t3: 2000 })).toEqual([[1, ['Late']], [2, ['Early']]])
  })
  it('without the laptop times the earliest vote of the room opens the step', () => {
    expect(top([dv(1, 'A1', 0, [['t1', 'A', 1000]]), dv(2, 'B1', 0, [['t1', 'A', 1005]])])).toEqual([[1, ['A1']], [2, ['B1']]])
  })
  it('a changed answer counts at its own time (only the last one is stored)', () => {
    const changed = dv(1, 'Changed', 0, [['t1', 'A', 40]]) // first tried B at 5, final A at 40
    expect(top([changed, dv(2, 'Steady', 0, [['t1', 'A', 30]])], { t1: 0 })).toEqual([[1, ['Steady']], [2, ['Changed']]])
  })
  it('exactly equal means share the place; the next place follows', () => {
    const d = [dv(1, 'Ana', 0, [['t1', 'A', 10]]), dv(2, 'Bo', 0, [['t1', 'A', 10]]), dv(3, 'Cy', 0, [['t1', 'A', 11]])]
    expect(top(d, { t1: 0 })).toEqual([[1, ['Ana', 'Bo']], [3, ['Cy']]])
  })
  it('edges: nobody right, one person, a silent phone, two Anas', () => {
    expect(top([dv(1, 'Ana', 0, [['t1', 'B', 5]])], { t1: 0 })).toEqual([])
    expect(top([dv(1, 'Ana', 0, [['t1', 'A', 5]])], { t1: 0 })).toEqual([[1, ['Ana']]])
    expect(top([dv(1, 'Mute', 0, []), dv(2, 'Ana', 0, [['t1', 'A', 5]])], { t1: 0 })).toEqual([[1, ['Ana']]])
    expect(top([dv(1, 'Ana', 0, [['t1', 'A', 5]]), dv(2, 'Ana', 0, [['t1', 'A', 9]])], { t1: 0 })).toEqual([[1, ['Ana']], [2, ['Ana (2)']]])
  })
})
