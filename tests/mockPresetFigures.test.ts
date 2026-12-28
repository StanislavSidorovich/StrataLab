// Data Mining one-click papers hold questions with pictures: at least 1 in "Quick check", 2 in "Standard", fewer only when the
// chosen chapters have fewer.
import { inMock } from '../src/core/examBank'
import { describe, expect, it } from 'vitest'
import { drawPreset, presetUnits, PRESET_COUNT, PRESET_FIGURES } from '../src/core/mockPreset'
import { loadPublicBank } from '../src/data/examBanks'

const dm = (await loadPublicBank('dm'))!
const byId = new Map(dm.questions.map((x) => [x.id, x]))
const part = new Map(dm.topics.map((t) => [t.id, t.part]))
const figuresIn = (unit: string, quick: boolean) => dm.questions.filter((q) => q.figure && inMock(q) && q.kind === 'mcq' && part.get(q.topic) === unit && (!quick || q.level !== 'exam')).length
const units = presetUnits(dm).map((u) => u.id)

describe.each(['quick', 'standard'] as const)('%s', (preset) => {
  const check = (chosen: string[] | null, seed: number) => {
    const ids = drawPreset(dm, preset, chosen, seed)
    const want = Math.min(PRESET_FIGURES[preset]!, (chosen ?? units).reduce((n, u) => n + figuresIn(u, preset === 'quick'), 0))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => byId.get(id)!.figure).length, `${chosen} ${seed}`).toBeGreaterThanOrEqual(want)
    if (chosen) expect(ids.every((id) => chosen.includes(part.get(byId.get(id)!.topic)!))).toBe(true)
    if (preset === 'quick') expect(ids.every((id) => byId.get(id)!.level !== 'exam')).toBe(true)
    return ids
  }
  it('over all chapters, for many seeds, full size and the same paper for the same seed', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const ids = check(null, seed)
      expect(ids).toHaveLength(PRESET_COUNT[preset])
      expect(drawPreset(dm, preset, null, seed)).toEqual(ids)
    }
  })
  it('over one chapter and over pairs, also chapters with no picture', () => {
    for (const a of units) for (const b of units) for (let seed = 1; seed <= 5; seed++) check(a === b ? [a] : [a, b], seed)
  })
})

it('the bank has chapters with and without pictures, so both cases above are real', () => {
  const counts = units.map((u) => figuresIn(u, true))
  expect(counts.some((n) => n === 0)).toBe(true)
  expect(counts.some((n) => n >= 2)).toBe(true)
})
