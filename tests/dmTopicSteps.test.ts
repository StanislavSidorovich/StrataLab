import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import bank from '../src/data/examBanks/dm.bank.json'
import { readCodeBook } from '../src/core/dmCode'
import { codeTasksOfTopic, firstCodeTopic, planTopic, topicOfCodeTask } from '../src/core/dmTopicSteps'

const DIR = 'src/data/dmCode'
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f, chapters: JSON.parse(readFileSync(join(DIR, f), 'utf8')) }))
const chapters = [...new Set(bank.topics.flatMap((t) => (t as { part?: string }).part ?? []))]
const book = readCodeBook(files, chapters)

describe('planTopic: In class / At home', () => {
  const q = (id: string, level: 'basic' | 'core' | 'exam') => ({ id, level })
  it('puts Basic and Core questions, Fix and Pick tasks and the calculation in class; Exam+ and Write at home', () => {
    const plan = planTopic(
      [q('q1', 'exam'), q('q2', 'basic'), q('q3', 'core')],
      [
        { id: 'c1', level: 'core', kind: 'write', chapter: 'x', t: 1 },
        { id: 'c2', level: 'basic', kind: 'fix', chapter: 'x', t: 2 },
      ],
      ['gen'],
    )
    expect(plan.steps.map((s) => s.id)).toEqual(['q2', 'q3', 'c2', 'gen', 'q1', 'c1'])
    expect(plan.inClass).toBe(4)
    expect(plan.steps.map((s) => s.group)).toEqual(['class', 'class', 'class', 'class', 'home', 'home'])
  })
  it('a task keeps its number whatever its group', () => {
    const plan = planTopic([q('q1', 'exam'), q('q2', 'basic')], [{ id: 'c1', level: 'basic', kind: 'pick', chapter: 'x', t: 3 }], ['g'])
    expect(Object.fromEntries(plan.steps.map((s) => [s.id, s.n]))).toEqual({ q1: 1, q2: 2, c1: 3, g: 4 })
    expect(plan.steps.find((s) => s.id === 'q1')!.q).toBe(1)
  })
  it('orders each kind simple to hard and keeps the file order of equals', () => {
    const plan = planTopic([q('a', 'core'), q('b', 'basic'), q('c', 'core')], [], [])
    expect(plan.steps.map((s) => s.id)).toEqual(['b', 'a', 'c'])
  })
  it('a topic with no tasks has no steps', () => {
    expect(planTopic([], [], [])).toEqual({ steps: [], inClass: 0 })
  })
  it('only home tasks: nothing in class', () => {
    const plan = planTopic([q('a', 'exam')], [], [])
    expect(plan.inClass).toBe(0)
    expect(plan.steps[0].group).toBe('home')
  })
})

describe('Code tasks by topic (real files)', () => {
  it('read without errors', () => expect(book.errors).toEqual([]))
  it('every Code task is found under its own topic, at its place in its chapter', () => {
    const found = bank.topics.flatMap((t) => codeTasksOfTopic(book.sections, t.id))
    const all = book.sections.flatMap((s) => s.blocks.filter((b) => b.kind === 'task'))
    expect(found.map((c) => c.id).sort()).toEqual(all.map((b) => (b as { id: string }).id).sort())
    for (const c of found) expect(topicOfCodeTask(book.sections, c.chapter, c.t)).toBe(bank.topics.find((t) => codeTasksOfTopic(book.sections, t.id).some((x) => x.id === c.id))!.id)
  })
  it('a task number or chapter that does not exist has no topic', () => {
    expect(topicOfCodeTask(book.sections, 'vis', 999)).toBeNull()
    expect(topicOfCodeTask(book.sections, 'nope', 1)).toBeNull()
    expect(firstCodeTopic(book.sections, 'nope')).toBeNull()
    expect(firstCodeTopic(book.sections, 'vis')).toBe('vis-01')
  })
  it('a topic with no tasks has none (theory only)', () => {
    expect(codeTasksOfTopic(book.sections, 'intro-01')).toEqual([])
  })
})
