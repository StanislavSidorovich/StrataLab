// The "Why this topic" card's fold state: remembered per section, open when storage does not work.
import { describe, expect, it } from 'vitest'
import { readWhyHidden, whyKey, writeWhyHidden } from '../src/core/whyIntro'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const broken = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
}

describe('why card state', () => {
  it('has no choice until the learner makes one, then keeps it per section', () => {
    const s = memory()
    expect(readWhyHidden('why.joins', s)).toBeNull()
    writeWhyHidden('why.joins', true, s)
    expect(readWhyHidden('why.joins', s)).toBe(true)
    expect(readWhyHidden('why.procedures', s)).toBeNull()
    writeWhyHidden('why.joins', false, s)
    expect(readWhyHidden('why.joins', s)).toBe(false)
  })
  it('is simply open when storage is missing or throws', () => {
    expect(readWhyHidden('why.joins', null)).toBeNull()
    expect(readWhyHidden('why.joins', broken)).toBeNull()
    expect(() => writeWhyHidden('why.joins', true, broken)).not.toThrow()
    expect(() => writeWhyHidden('why.joins', true, null)).not.toThrow()
  })
  it('a part of a long section shares its section\'s key', () => {
    expect(whyKey({ id: 'procedures-vars', parent: 'procedures' })).toBe('why.procedures')
    expect(whyKey({ id: 'joins' })).toBe('why.joins')
  })
})

// ---- time and count, Inside links, "I know this"
import { readFileSync, readdirSync } from 'node:fs'
import { mergeBanks } from '../src/core/examBank'
import { insideTargets, skipTarget, whyEstimate, whyEstimateText } from '../src/core/whyIntro'
import { bothRight, quickCheck } from '../src/core/whyCheck'
import { SECTION_TESTS } from '../src/data/examPrep/sectionTests'
import { SUBSECTION_DEFS } from '../src/data/examPrep/subsectionDefs'
import { SECTIONS } from '../src/data/examPrep'

describe('the estimate: 3 min a Basic, 5 a Core, 8 an Exam+, rounded to 5', () => {
  it('adds the levels and rounds to the nearest 5', () => {
    expect(whyEstimate(['basic', 'basic', 'core', 'exam'])).toEqual({ minutes: 20, tasks: 4 }) // 3+3+5+8 = 19
    expect(whyEstimate(['basic', 'core'])).toEqual({ minutes: 10, tasks: 2 }) // 8 → 10
    expect(whyEstimate(Array(11).fill('core'))).toEqual({ minutes: 55, tasks: 11 })
  })
  it('never says under 5 minutes, counts a task with no level as Core, and has nothing for no task', () => {
    expect(whyEstimate(['basic'])).toEqual({ minutes: 5, tasks: 1 })
    expect(whyEstimate([undefined, 'whatever'])).toEqual({ minutes: 10, tasks: 2 })
    expect(whyEstimate([])).toEqual({ minutes: 0, tasks: 0 })
    expect(whyEstimateText([])).toBeNull()
  })
  it('reads as one line', () => {
    expect(whyEstimateText(['exam'])).toBe('≈ 10 min · 1 task')
    expect(whyEstimateText(['core', 'core', 'core'])).toBe('≈ 15 min · 3 tasks')
  })
})

describe('Inside links', () => {
  it('a cut section has one link per Inside item, to the first task of its part', () => {
    for (const id of Object.keys(SUBSECTION_DEFS)) {
      const why = SECTIONS.find((s) => s.id === id)!.why!
      const links = insideTargets(why.inside, SUBSECTION_DEFS[id])
      expect(links, id).toHaveLength(why.inside.length)
      expect(links.every(Boolean), id).toBe(true)
      expect(links[0]).toBe(SUBSECTION_DEFS[id][0].taskIds[0])
    }
  })
  it('a section that is not cut, or a list that does not match, has no links', () => {
    expect(insideTargets(['a', 'b'], undefined)).toEqual([undefined, undefined])
    expect(insideTargets(['a', 'b', 'c'], [{ taskIds: ['t1'] }, { taskIds: ['t2'] }])).toEqual([undefined, undefined, undefined])
  })
})

describe('where "I know this" goes', () => {
  const tasks = [{ id: 'a', level: 'basic' }, { id: 'b', level: 'core' }, { id: 'c', level: 'exam' }, { id: 'd', level: 'exam' }]
  it('both right: the first Exam+ task; otherwise task 1', () => {
    expect(skipTarget(tasks, true)).toBe('c')
    expect(skipTarget(tasks, false)).toBe('a')
  })
  it('no Exam+ task: the last task; no task: nowhere', () => {
    expect(skipTarget(tasks.slice(0, 2), true)).toBe('b')
    expect(skipTarget([], true)).toBeUndefined()
  })
})

describe('the two questions come from the section test', () => {
  const dir = 'src/data/examBanks'
  const bank = mergeBanks(readdirSync(dir).filter((f) => /^dbms(-.*)?\.bank\.json$/.test(f)).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))).bank
  it('every section with a test gives two pick-one questions with exactly one right option', () => {
    for (const id of Object.keys(SECTION_TESTS)) {
      const qs = quickCheck(bank, id)
      expect(qs, id).not.toBeNull()
      expect(qs, id).toHaveLength(2)
      for (const q of qs!) expect(q.options.filter((o) => o.right), `${id} ${q.id}`).toHaveLength(1)
      expect(new Set(qs!.map((q) => q.id)).size).toBe(2)
    }
  })
  it('a section with no test has no check, and the verdict needs both answers', () => {
    expect(quickCheck(bank, 'no-such-section')).toBeNull()
    const qs = quickCheck(bank, 'joins')!
    const right = qs.map((q) => q.options.findIndex((o) => o.right))
    expect(bothRight(qs, right)).toBe(true)
    expect(bothRight(qs, [right[0], undefined])).toBe(false)
    expect(bothRight(qs, [right[0], (right[1] + 1) % qs[1].options.length])).toBe(false)
  })
})
