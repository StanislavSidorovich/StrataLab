// "Try it" answered by choosing: what is still missing, what is right, and the choices written in the chapters.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ShortChapter } from '../src/core/dmShort'
import { checkPicks, missingPicks, type PickPart } from '../src/core/shortPick'

const chapters = JSON.parse(readFileSync('src/data/dmShort/chapters.json', 'utf8')) as ShortChapter[]

const parts: PickPart[] = [
  { text: 'two groups', groups: [{ name: 'Phase', options: ['x', 'y'], right: ['x'] }, { name: 'Task', options: ['t', 'u'], right: ['u'] }] },
  { text: 'on paper' },
  { text: 'two fair answers', groups: [{ name: 'Answer', options: ['p', 'q', 'r'], right: ['p', 'q'] }] },
]

describe('the check', () => {
  it('says what still has no choice', () => {
    expect(missingPicks(parts, {})).toEqual(['a) phase', 'a) task', 'c)'])
    expect(missingPicks(parts, { '0.0': 'x', '2.0': 'r' })).toEqual(['a) task'])
    expect(missingPicks(parts, { '0.0': 'x', '0.1': 't', '2.0': 'r' })).toEqual([])
  })
  it('marks each part, and each group in it; a part on paper gets no mark', () => {
    expect(checkPicks(parts, { '0.0': 'x', '0.1': 't', '2.0': 'q' })).toEqual([{ right: false, groups: [true, false] }, null, { right: true, groups: [true] }])
    expect(checkPicks(parts, {})[0]).toEqual({ right: false, groups: [false, false] })
  })
})

describe('the choices of the chapters', () => {
  const picked = chapters.filter((c) => c.pick)
  it('are in the tasks answered from a fixed list', () => {
    expect(picked.map((c) => c.id)).toEqual(['intro', 'vis', 'prep', 'reduct', 'rfm', 'superv'])
  })
  it('match the written task, offer every right answer once and say why', () => {
    for (const c of picked) {
      for (const p of c.pick!.parts) {
        expect(c.question, c.id).toContain(p.text)
        if (!p.groups) continue
        expect(p.why, c.id).toBeTruthy()
        for (const g of p.groups) {
          expect(new Set(g.options).size).toBe(g.options.length)
          expect(g.right.length).toBeGreaterThan(0)
          for (const r of g.right) expect(g.options, `${c.id}: ${r}`).toContain(r)
          expect(g.options.length).toBeGreaterThan(g.right.length)
        }
      }
    }
  })
  it('gives chapter 1 a phase and a task for each case, with the help beside it', () => {
    const pick = chapters[0].pick!
    expect(pick.parts.map((p) => p.groups!.map((g) => g.right[0]))).toEqual([
      ['Data Understanding', 'Verify data quality'],
      ['Data Preparation', 'Format data'],
      ['Evaluation', 'Evaluate results'],
    ])
    for (const p of pick.parts) for (const o of p.groups!.flatMap((g) => g.options)) expect(pick.help!.html).toContain(o)
  })
})
