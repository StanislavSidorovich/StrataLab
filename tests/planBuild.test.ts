// "Build a quiz" makes the whole plan (v0.98.1): src/core/planBuild.ts
import { describe, expect, it } from 'vitest'
import { PLAN_MAX, planKey, PLAN_PRESETS, parsePlan, type PlanItem } from '../src/core/lesson'
import { buildWhole, foreignSources, lessonsText, planLine, sourceOf } from '../src/core/planBuild'

const shop = parsePlan(PLAN_PRESETS.shop).items
const P = (n: number): PlanItem => ({ kind: 'p', pack: 'mf', n })
const mf = { id: 'mf', title: 'Music Festivals' }

describe('planBuild', () => {
  it('knows the source of each item; slides belong to none', () => {
    expect(sourceOf({ kind: 'd', n: 1 })).toBe('shop')
    expect(sourceOf({ kind: 'f', n: 1 })).toBe('shop')
    expect(sourceOf({ kind: 'w', n: 1 })).toBe('kaiyo')
    expect(sourceOf({ kind: 't', set: 'where', n: 1 })).toBe('tasks')
    expect(sourceOf(P(2))).toBe('p:mf')
    expect(sourceOf({ kind: 's' })).toBeNull()
    expect(sourceOf({ kind: 'r' })).toBeNull()
  })

  it('builds the whole plan: s, the questions, r; nothing of the old plan stays', () => {
    const prev: PlanItem[] = [{ kind: 's' }, { kind: 'd', n: 1 }, { kind: 'f', n: 1 }, P(1), { kind: 'r' }]
    const out = buildWhole(prev, [P(2), P(3)], PLAN_MAX)
    expect(out.map(planKey)).toEqual(['s', 'p:mf:2', 'p:mf:3', 'r'])
  })

  it('fills to the cap when the build needs more than PLAN_MAX', () => {
    const many = Array.from({ length: 30 }, (_, i) => P(i + 1))
    const out = buildWhole([], many, PLAN_MAX)
    expect(out).toHaveLength(PLAN_MAX)
    expect(out[0].kind).toBe('s')
    expect(out[out.length - 1].kind).toBe('r')
  })

  it('no built question: the plan is unchanged (a copy)', () => {
    const prev: PlanItem[] = [{ kind: 's' }, { kind: 'd', n: 1 }, { kind: 'r' }]
    const out = buildWhole(prev, [], PLAN_MAX)
    expect(out).toEqual(prev)
    expect(out).not.toBe(prev)
  })

  it('Undo is the previous array: restoring it gives the old plan back, pack items included', () => {
    const prev: PlanItem[] = [{ kind: 's' }, { kind: 'd', n: 1 }, P(1), { kind: 'r' }]
    const built = buildWhole(prev, [P(2)], PLAN_MAX)
    expect(built.map(planKey)).toEqual(['s', 'p:mf:2', 'r'])
    expect(prev.map(planKey)).toEqual(['s', 'd1', 'p:mf:1', 'r'])
  })

  it('finds the other sources, once each, in order', () => {
    expect(foreignSources(shop, new Set(['p:mf']))).toEqual(['shop'])
    expect(foreignSources([{ kind: 'w', n: 1 }, { kind: 'd', n: 1 }, { kind: 'w', n: 2 }, P(1)], new Set(['p:mf']))).toEqual(['kaiyo', 'shop'])
    expect(foreignSources([{ kind: 's' }, P(1), { kind: 'r' }], new Set(['p:mf']))).toEqual([])
  })

  it('says it in words', () => {
    expect(lessonsText(['shop'], mf)).toBe('the Demo shop lesson')
    expect(lessonsText(['shop', 'kaiyo'], mf)).toBe('the Demo shop and Kaiyo Trading lessons')
  })

  it('the plan line names its source', () => {
    const minutes = () => 15
    expect(planLine([{ kind: 's' }, P(1), P(2), { kind: 'r' }], mf, minutes)).toBe('Music Festivals quiz · 2 questions · ≈15 min')
    expect(planLine(shop, mf, minutes)).toMatch(/^Demo shop · \d+ steps · ≈15 min$/)
    expect(planLine([{ kind: 'd', n: 1 }, P(1)], mf, minutes)).toMatch(/^Mixed plan: Demo shop, Music Festivals · 2 items/)
    expect(planLine([], mf, minutes)).toBe('')
  })
})
