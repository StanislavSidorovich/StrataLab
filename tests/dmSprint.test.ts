import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { clock, factsFor, freshSprint, markFact, parseSprint, readSprint, repeatThese, sprintKey, sprintQueue, sprintSummary, writeSprint, type SprintState } from '../src/core/sprint'
import { CARD_TOPIC } from '../src/data/dmCards'

const raw = JSON.parse(readFileSync('src/data/dmSprint.json', 'utf8')) as { facts: Record<string, unknown>[] }
const fact = (id: string, tier = 1, more: object = {}) => ({ id, tier, topic: 'intro-07', title: id, fact: 'f', check: 'q', answer: 'a', ...more })
const KEY = sprintKey('dm')
const set = (...ids: string[]) => ids.map((id) => ({ id }))
const storage = (init?: string) => {
  let v: string | null = init ?? null
  return { getItem: (k: string) => (k === KEY ? v : null), setItem: (_: string, x: string) => void (v = x) }
}

describe('the facts file', () => {
  const { facts, problems } = parseSprint(raw)
  it('loads whole, every id once, and carries no editor notes', () => {
    expect(problems).toEqual([])
    expect(facts).toHaveLength(raw.facts.length)
    expect(raw.facts.filter((f) => 'evidence' in f)).toEqual([])
  })
  it('has no long dash', () => {
    expect(JSON.stringify(raw)).not.toMatch(/[\u2013\u2014]/)
  })
  // a card added after this build has no link on the screen; a file where no card is known is a wrong file
  it('names study cards', () => {
    expect(facts.filter((f) => CARD_TOPIC[f.topic]).length).toBeGreaterThan(facts.length / 2)
  })
  it('has the CRISP-DM phases in the shortest length', () => {
    expect(facts.find((f) => f.topic === 'intro-07')).toMatchObject({ tier: 1 })
  })
})

describe('the loader', () => {
  it('drops evidence and unknown fields', () => {
    const [f] = parseSprint({ facts: [fact('a', 1, { evidence: 'file p. 3', extra: 1 })] }).facts
    expect(Object.keys(f).sort()).toEqual(['answer', 'check', 'fact', 'id', 'tier', 'title', 'topic'])
  })
  it('keeps the file order inside a tier and filters by length', () => {
    const { facts } = parseSprint({ facts: [fact('c', 3), fact('a', 1), fact('b', 2), fact('d', 1)] })
    expect(facts.map((f) => f.id)).toEqual(['a', 'd', 'b', 'c'])
    expect(factsFor(facts, 30).map((f) => f.id)).toEqual(['a', 'd'])
    expect(factsFor(facts, 45).map((f) => f.id)).toEqual(['a', 'd', 'b'])
    expect(factsFor(facts, 60)).toHaveLength(4)
  })
  it('takes rows without a fact, and rows written as objects', () => {
    const { facts } = parseSprint({ facts: [fact('a', 1, { fact: undefined, rows: [['x', 2], ['group']] }), fact('b', 1, { rows: [{ name: 'n', value: 'v' }] })] })
    expect(facts[0].rows).toEqual([['x', '2'], ['group']])
    expect(facts[0].fact).toBeUndefined()
    expect(facts[1].rows).toEqual([['n', 'v']])
  })
  it('leaves out and names a broken entry and a repeated id', () => {
    const r = parseSprint({ facts: [fact('a'), fact('a'), fact('b', 4), fact('c', 1, { fact: '' }), null] })
    expect(r.facts.map((f) => f.id)).toEqual(['a'])
    expect(r.problems).toHaveLength(4)
    expect(parseSprint({}).facts).toEqual([])
    expect(parseSprint({ facts: [] })).toEqual({ facts: [], problems: [] })
  })
})

describe('the queue', () => {
  const facts = set('a', 'b', 'c')
  const run = (s: SprintState, ...marks: [string, boolean][]) => marks.reduce((x, [id, knew]) => markFact(x, id, knew), s)
  it('sends a repeated fact to the end until it is known', () => {
    let s = run(freshSprint(), ['a', false])
    expect(sprintQueue(s, facts)).toEqual(['b', 'c', 'a'])
    s = run(s, ['b', false], ['c', true])
    expect(sprintQueue(s, facts)).toEqual(['a', 'b'])
    s = run(s, ['a', false])
    expect(sprintQueue(s, facts)).toEqual(['b', 'a'])
    s = run(s, ['b', true], ['a', true])
    expect(sprintQueue(s, facts)).toEqual([])
    expect(sprintSummary(s, facts)).toEqual({ total: 3, known: 3, atOnce: 1, repeated: ['a', 'b'] })
  })
  it('counts a mark once', () => {
    const s = run(freshSprint(), ['a', true])
    expect(run(s, ['a', true])).toBe(s)
    expect(run(s, ['a', false])).toBe(s)
    expect(run(freshSprint(), ['a', false], ['a', false]).repeated).toEqual(['a'])
  })
  it('everything known at once, and everything repeated', () => {
    expect(sprintSummary(run(freshSprint(), ['a', true], ['b', true], ['c', true]), facts)).toMatchObject({ atOnce: 3, repeated: [] })
    const all = run(freshSprint(), ['a', false], ['b', false], ['c', false])
    expect(sprintQueue(all, facts)).toEqual(['a', 'b', 'c'])
    expect(sprintSummary(all, facts)).toMatchObject({ known: 0, atOnce: 0 })
  })
  it('asks the repeated ones once more', () => {
    const s = repeatThese(run(freshSprint(), ['a', false], ['b', true], ['c', true], ['a', true]), facts)
    expect(sprintQueue(s, facts)).toEqual(['a'])
    expect(sprintSummary(s, facts).atOnce).toBe(2)
  })
  it('takes a fact added or removed since the save', () => {
    const s = run(freshSprint(), ['a', false], ['b', true], ['gone', true], ['gone-2', false])
    expect(sprintQueue(s, set('a', 'b', 'new'))).toEqual(['new', 'a'])
    expect(sprintSummary(s, set('a', 'b', 'new'))).toEqual({ total: 3, known: 1, atOnce: 1, repeated: ['a'] })
  })
})

describe('what is remembered', () => {
  it('keeps the Data Mining marks where they were', () => expect(KEY).toBe('stratalab.dm-sprint.v1'))
  it('goes through storage', () => {
    const st = storage()
    const s: SprintState = { minutes: 45, known: ['a'], repeated: ['b'], seconds: 75 }
    expect(writeSprint(st, KEY, s)).toBe(true)
    expect(readSprint(st, KEY)).toEqual(s)
  })
  it('starts fresh on nothing, junk or a blocked storage', () => {
    const blocked = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } }
    for (const s of [null, blocked, storage(), storage('{'), storage('null'), storage('[1]')]) expect(readSprint(s, KEY)).toEqual(freshSprint())
    expect(readSprint(storage('{"minutes":20,"known":[1,"a","a"],"seconds":-4}'), KEY)).toEqual({ ...freshSprint(), known: ['a'] })
    expect(writeSprint(blocked, KEY, freshSprint())).toBe(false)
    expect(writeSprint(null, KEY, freshSprint())).toBe(false)
  })
  it('shows the time', () => {
    expect([0, 65, 600, 3605].map(clock)).toEqual(['0:00', '1:05', '10:00', '1:00:05'])
  })
})

describe('the address', () => {
  it('opens the sprint and its print view', () => {
    expect(courseHash({ course: 'dm', sprint: true })).toBe('#course=dm&sprint=1')
    expect(courseFromHash('#course=dm&sprint=1')).toMatchObject({ sprint: true, topic: null })
    expect(courseFromHash(courseHash({ course: 'dm', sprint: true, print: 45 }))).toMatchObject({ sprint: true, print: 45 })
    expect(courseFromHash('#course=dm&sprint=1&print=7')!.print).toBeUndefined()
  })
})
