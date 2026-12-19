import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { CLASS_TEST_MIN, buildClassTest, classPool, dmClassFromHash, dmClassHash, dmClassQuizHash, groupOfTask, planClass, taskKind, topicsOfGroup } from '../src/core/dmClass'
import { readCodeBook } from '../src/core/dmCode'
import { courseFromHash } from '../src/core/courseLink'
import { isRight, scorePaper, type ExamBank } from '../src/core/examBank'
import { DM_CLASS_GROUPS, DM_CLASS_KINDS, DM_CLASS_TEST_SIZE, DM_GROUPS } from '../src/data/dmClass'
import { tasksOf } from '../src/data/practiceBook'

const DIR = 'src/data/dmCode'
const ORDER = ['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv']
const { sections, errors } = readCodeBook(
  readdirSync(DIR).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${DIR}/${name}`, 'utf8')) })),
  ORDER,
)
const bank = JSON.parse(readFileSync('src/data/examBanks/dm.bank.json', 'utf8')) as ExamBank
const all = sections.flatMap((s) => tasksOf(s))

describe('the class config', () => {
  test('the task files read without errors', () => expect(errors).toEqual([]))

  test('every configured group has tasks, questions of its own and a name', () => {
    expect(DM_CLASS_GROUPS.length).toBeGreaterThan(0)
    for (const g of DM_CLASS_GROUPS) {
      expect(all.some((t) => groupOfTask(t.id) === g), `tasks of ${g}`).toBe(true)
      expect(topicsOfGroup(bank, g).length, `bank topics of ${g}`).toBeGreaterThan(0)
      expect(DM_GROUPS[g], `a name for ${g}`).toBeTruthy()
    }
    expect(planClass(sections, DM_CLASS_GROUPS, DM_CLASS_KINDS).unknown).toEqual([])
  })

  test('the class has tasks to do and a test worth giving', () => {
    const plan = planClass(sections, DM_CLASS_GROUPS, DM_CLASS_KINDS)
    expect(plan.ids.length).toBeGreaterThan(0)
    expect(classPool(bank, DM_CLASS_GROUPS).length).toBeGreaterThanOrEqual(CLASS_TEST_MIN)
    expect(buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE)).not.toBeNull()
  })

  test('every group name is a real group of the task files', () => {
    const real = new Set(all.map((t) => groupOfTask(t.id)))
    for (const g of Object.keys(DM_GROUPS)) expect(real.has(g), g).toBe(true)
  })
})

describe('which tasks', () => {
  test('a task is fix, pick or write by its shape', () => {
    const kinds = new Set(all.map(taskKind))
    expect([...kinds].sort()).toEqual(['fix', 'pick', 'write'])
    for (const t of all) expect(taskKind(t)).toBe(t.choice ? 'pick' : t.start ? 'fix' : 'write')
  })

  test('class = fix and pick, home = write, each task once, nothing lost', () => {
    const plan = planClass(sections, ['kmeans', 'hier'], ['fix', 'pick'])
    const mine = all.filter((t) => ['kmeans', 'hier'].includes(groupOfTask(t.id)!))
    const home = plan.groups.flatMap((g) => g.home.map((h) => h.task.id))
    expect([...plan.ids, ...home].sort()).toEqual(mine.map((t) => t.id).sort())
    expect(plan.ids.every((id) => taskKind(mine.find((t) => t.id === id)!) !== 'write')).toBe(true)
    expect(home.every((id) => taskKind(mine.find((t) => t.id === id)!) === 'write')).toBe(true)
    expect(new Set(plan.ids).size).toBe(plan.ids.length)
    // the tasks come after their notes and examples, each shown once
    expect(plan.blocks.filter((b) => b.kind === 'task')).toHaveLength(plan.ids.length)
    expect(new Set(plan.blocks).size).toBe(plan.blocks.length)
  })

  test('a home task’s address is its place in the Code tab', () => {
    const plan = planClass(sections, ['kmeans'], ['fix', 'pick'])
    for (const h of plan.groups[0].home) {
      const s = sections.find((x) => x.id === `code-${h.chapter}`)!
      expect(tasksOf(s)[h.t - 1] ?? null, `${h.task.id}`).not.toBeNull()
      const steps = s.blocks.filter((b) => b.kind === 'task')
      expect(steps[h.t - 1]).toBe(h.task)
    }
  })

  test('an unknown group is reported and skipped, a group named twice counts once, no group no tasks', () => {
    const plan = planClass(sections, ['kmeans', 'nonsense', 'kmeans'], ['fix', 'pick'])
    expect(plan.unknown).toEqual(['nonsense'])
    expect(plan.groups.map((g) => g.id)).toEqual(['kmeans'])
    expect(planClass(sections, [], ['fix', 'pick']).ids).toEqual([])
    expect(planClass([], ['kmeans'], ['fix']).unknown).toEqual(['kmeans'])
  })

  test('a kind with no task leaves no empty group of tasks: the group has home work only', () => {
    // 'som' has no fix task in the files that is also a pick: ask for a kind nothing has
    const plan = planClass(sections, ['som'], [])
    expect(plan.ids).toEqual([])
    expect(plan.blocks).toEqual([])
    expect(plan.groups[0].home.length).toBeGreaterThan(0)
  })
})

describe('the address', () => {
  test('class and test addresses round-trip, and the course parser still takes the others', () => {
    expect(dmClassFromHash(dmClassHash())).toEqual({ t: null, quiz: false, seed: null })
    expect(dmClassFromHash(dmClassHash(3))).toEqual({ t: 3, quiz: false, seed: null })
    expect(dmClassFromHash(dmClassQuizHash(7))).toEqual({ t: null, quiz: true, seed: 7 })
    expect(dmClassFromHash('#course=dm&class=1&t=0&seed=x')).toEqual({ t: null, quiz: false, seed: null })
    expect(dmClassFromHash('#course=dm')).toBeNull()
    expect(dmClassFromHash('#course=dm&class=2')).toBeNull()
    expect(dmClassFromHash('#course=pandas&class=1')).toBeNull()
    expect(dmClassFromHash('#practice=exam&class=1')).toBeNull()
    expect(courseFromHash(dmClassHash(2))?.course).toBe('dm')
    expect(courseFromHash(dmClassQuizHash(2))?.course).toBe('dm')
  })
})

describe('the class test', () => {
  const test1 = buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE, 1)!
  test('only questions of the class topics, only markable ones, no question twice, same seed same paper', () => {
    const topics = new Set(DM_CLASS_GROUPS.flatMap((g) => topicsOfGroup(bank, g)))
    const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
    const ids = test1.paper.items.map((i) => i.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(ids.length).toBeLessThanOrEqual(DM_CLASS_TEST_SIZE)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) {
      const q = byId.get(id)!
      expect(topics.has(q.topic), id).toBe(true)
      expect(q.kind === 'tf' || q.kind === 'mcq').toBe(true)
    }
    expect(buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE, 1)!.paper).toEqual(test1.paper)
    expect(buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE, 2)!.paper.items.map((i) => i.id)).not.toEqual(ids)
    expect(test1.another).toBe(dmClassQuizHash(2))
    expect(test1.back?.href).toBe(dmClassHash())
  })

  test('it scores like the other tests: one point each, no penalty, "what to review" can name topics', () => {
    const wrong: Record<string, number | boolean> = {}
    const result = scorePaper(bank, test1.paper, wrong, {}, test1.penalty)
    expect(result.max).toBe(test1.paper.items.length)
    expect(result.total).toBe(0)
    const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
    const right: Record<string, number | boolean> = {}
    for (const it of test1.paper.items) {
      const q = byId.get(it.id)!
      right[it.id] = q.kind === 'tf' ? q.answer! : it.order.findIndex((oi) => q.options![oi].right)
    }
    expect(scorePaper(bank, test1.paper, right, {}, test1.penalty).total).toBe(test1.paper.items.length)
    expect(test1.paper.items.every((it) => isRight(byId.get(it.id)!, it, right[it.id]))).toBe(true)
  })

  test('unknown groups are left out; nothing known or too few questions gives no test', () => {
    expect(buildClassTest(bank, ['kmeans', 'nonsense'], DM_GROUPS, 10)!.paper.items.length).toBeGreaterThan(0)
    expect(buildClassTest(bank, ['nonsense'], DM_GROUPS, 10)).toBeNull()
    expect(buildClassTest(bank, [], DM_GROUPS, 10)).toBeNull()
    const thin = { ...bank, questions: bank.questions.filter((q) => !q.topic.startsWith('kmeans')) }
    expect(buildClassTest(thin, ['kmeans'], DM_GROUPS, 10)).toBeNull()
  })

  test('fewer questions than the size is said', () => {
    const big = buildClassTest(bank, ['kmeans'], DM_GROUPS, 500)!
    expect(big.note).toMatch(/^Only \d+ questions/)
    expect(big.paper.items.length).toBe(classPool(bank, ['kmeans']).length)
  })
})
