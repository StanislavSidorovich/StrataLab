import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import bank from '../src/data/examBanks/dm.bank.json'
import { readCodeBook } from '../src/core/dmCode'
import { codeTasksOfTopic, cardTheory, exampleOfTopic, examplesOfTopic, firstCodeTopic, planTopic, projectStageOfTopic, theoryOfTask, topicOfCodeTask, yourTurnTask } from '../src/core/dmTopicSteps'
import { PROJECT_STAGES } from '../src/core/dmProject'
import { readTheoryOnly, writeTheoryOnly, THEORY_ONLY_KEY } from '../src/core/dmTheoryOnly'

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
    expect(plan.steps.map((s) => s.id)).toEqual(['c2', 'q2', 'q3', 'gen', 'q1', 'c1'])
    expect(plan.inClass).toBe(4)
    expect(plan.steps.map((s) => s.group)).toEqual(['class', 'class', 'class', 'class', 'home', 'home'])
  })
  it('the first Code task in class leads; the other Code tasks stay after the questions; a topic without code keeps its order', () => {
    const c = (id: string, level: 'basic' | 'core' | 'exam', kind: 'fix' | 'write') => ({ id, level, kind, chapter: 'x', t: 1 })
    const plan = planTopic([q('a', 'basic'), q('b', 'core')], [c('hard', 'core', 'fix'), c('easy', 'basic', 'fix'), c('own', 'basic', 'write')], ['g'])
    expect(plan.steps.map((s) => s.id)).toEqual(['easy', 'a', 'b', 'hard', 'g', 'own'])
    expect(plan.inClass).toBe(5)
    // only a write-it task: it is for home, so the questions still come first
    expect(planTopic([q('a', 'core')], [c('own', 'basic', 'write')], []).steps.map((s) => s.id)).toEqual(['a', 'own'])
    expect(planTopic([q('a', 'core')], [], ['g']).steps.map((s) => s.id)).toEqual(['a', 'g'])
  })
  it('a task keeps its number whatever its group', () => {
    const plan = planTopic([q('q1', 'exam'), q('q2', 'basic')], [{ id: 'c1', level: 'basic', kind: 'pick', chapter: 'x', t: 3 }], ['g'])
    expect(Object.fromEntries(plan.steps.map((s) => [s.id, s.n]))).toEqual({ q1: 1, q2: 2, c1: 1, g: 1 })
    expect(plan.steps.find((s) => s.id === 'q1')!.q).toBe(1)
  })
  it('numbers Code tasks and calculations in walking order, so their rows have no gaps', () => {
    const c = (id: string, level: 'basic' | 'exam', kind: 'fix' | 'write') => ({ id, level, kind, chapter: 'x', t: 1 })
    const plan = planTopic([q('a', 'basic')], [c('hard', 'exam', 'fix'), c('own', 'basic', 'write'), c('easy', 'basic', 'fix')], ['g', 'h'])
    expect(plan.steps.filter((s) => s.kind === 'code').map((s) => [s.id, s.n])).toEqual([['easy', 1], ['hard', 2], ['own', 3]])
    expect(plan.steps.filter((s) => s.kind === 'calc').map((s) => s.n)).toEqual([1, 2])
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

describe('what a task needs from the Code chapter (the study card)', () => {
  it('every Code task has an example to show, its note with it', () => {
    for (const t of bank.topics)
      for (const c of codeTasksOfTopic(book.sections, t.id)) {
        const theory = theoryOfTask(book.sections, c.id)
        expect(theory.some((x) => x.kind === 'example'), c.id).toBe(true)
      }
    expect(theoryOfTask(book.sections, 'dm-code-prep-02').map((x) => x.kind)).toEqual(['note', 'example'])
  })
  it('an unknown task has nothing', () => expect(theoryOfTask(book.sections, 'nope')).toEqual([]))
})

describe('project stage of a topic', () => {
  it('names only stages that exist, for every bank topic', () => {
    const stages = new Set(PROJECT_STAGES.map((s) => s.id))
    for (const t of bank.topics) {
      const s = projectStageOfTopic(t.id)
      if (s !== null) expect(stages.has(s), `${t.id} -> ${s}`).toBe(true)
    }
  })
  it('maps scaling to its own stage and a topic the project does not touch to none', () => {
    expect(projectStageOfTopic('prep-08')).toBe('scale')
    expect(projectStageOfTopic('kmeans-01')).toBe('kmeans')
    expect(projectStageOfTopic('assoc-02')).toBeNull()
  })
})

describe('Theory only, remembered', () => {
  const store = (initial?: string) => {
    const m = new Map<string, string>(initial ? [[THEORY_ONLY_KEY, initial]] : [])
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  it('is off by default and on only for the saved 1', () => {
    expect(readTheoryOnly(store())).toBe(false)
    expect(readTheoryOnly(store('1'))).toBe(true)
    expect(readTheoryOnly(store('yes'))).toBe(false)
  })
  it('saves and clears', () => {
    const s = store()
    expect(writeTheoryOnly(s, true)).toBe(true)
    expect(readTheoryOnly(s)).toBe(true)
    expect(writeTheoryOnly(s, false)).toBe(true)
    expect(readTheoryOnly(s)).toBe(false)
  })
  it('blocked storage never throws', () => {
    const bad = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
    expect(readTheoryOnly(bad)).toBe(false)
    expect(writeTheoryOnly(bad, true)).toBe(false)
    expect(readTheoryOnly(null)).toBe(false)
    expect(writeTheoryOnly(null, true)).toBe(false)
  })
})

describe('the card\'s code example and "Your turn"', () => {
  const codeTopics = bank.topics.map((t) => t.id).filter((id) => codeTasksOfTopic(book.sections, id).length > 0)
  it('every topic with Code tasks has an example', () => {
    expect(codeTopics.filter((id) => !exampleOfTopic(book.sections, id))).toEqual([])
  })
  it('takes the first example of the topic; a topic without one has none', () => {
    expect(exampleOfTopic(book.sections, 'vis-01')!.id).toBe('dm-code-vis-ex1')
    expect(exampleOfTopic(book.sections, 'prep-08')!.id).toBe('dm-code-prep-ex5')
    expect(exampleOfTopic(book.sections, 'intro-01')).toBeNull()
    expect(examplesOfTopic(book.sections, 'kmeans-01').map((e) => e.id)).toEqual(['dm-code-kmeans-01-exn1', 'dm-code-kmeans-ex1'])
    const onOld = cardTheory(book.sections, 'kmeans-01', 'dm-code-kmeans-01').filter((i) => i.kind === 'example')
    expect(onOld.map((i) => [i.key, !!i.folded])).toEqual([['dm-code-kmeans-01-exn1', false], ['dm-code-kmeans-ex1', true]])
  })
  it('an example without a task of its topic is still found', () => {
    const only = [{ id: 'code-vis', n: 2, title: 'V', blocks: [{ kind: 'example' as const, id: 'e1', topic: 'vis-09', title: 'E', code: '1' }] }]
    expect(codeTasksOfTopic(only, 'vis-09')).toEqual([])
    expect(exampleOfTopic(only, 'vis-09')!.id).toBe('e1')
  })
  it('opens the first Write task, else the first other, else none', () => {
    const c = (id: string, kind: 'write' | 'fix' | 'pick') => ({ id, kind, level: 'core' as const, chapter: 'x', t: 1 })
    expect(yourTurnTask([c('a', 'fix'), c('b', 'write'), c('d', 'write')])!.id).toBe('b')
    expect(yourTurnTask([c('a', 'pick'), c('b', 'fix')])!.id).toBe('a')
    expect(yourTurnTask([])).toBeNull()
  })
})
