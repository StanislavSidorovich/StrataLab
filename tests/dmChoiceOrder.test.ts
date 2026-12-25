// The options of the Pick tasks (Code tab and Whole project): the files write the right one first, the page must not.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readCodeBook } from '../src/core/dmCode'
import { PROJECT_IDS } from '../src/core/dmProject'
import { tasksOf, type PracticeTaskCell } from '../src/data/practiceBook'

const CHAPTERS = ['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv']
const files = (dir: string) => readdirSync(dir).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) }))
const picks = (dir: string, order: string[]): PracticeTaskCell[] => readCodeBook(files(dir), order).sections.flatMap((s) => tasksOf(s)).filter((t) => t.choice)

describe.each([
  ['Code tab', 'src/data/dmCode', CHAPTERS],
  ['Whole project', 'src/data/dmProject', PROJECT_IDS],
])('%s Pick tasks', (_, dir, order) => {
  const tasks = picks(dir, order)
  it('keeps the same order on every read, with exactly one right option', () => {
    expect(tasks.length).toBeGreaterThan(5)
    expect(picks(dir, order).map((t) => t.choice)).toEqual(tasks.map((t) => t.choice))
    for (const t of tasks) expect(t.choice!.filter((o) => o.right), t.id).toHaveLength(1)
  })
  it('puts the right option at different places', () => {
    const places = new Set(tasks.map((t) => t.choice!.findIndex((o) => o.right)))
    for (const i of [0, 1, 2]) expect(places.has(i), `position ${i}`).toBe(true)
  })
  it('has no text that names an option by letter or place', () => {
    for (const t of tasks) {
      const text = [t.question, ...t.hints, t.why ?? '', ...t.choice!.map((o) => o.why)].join(' ')
      expect(text, t.id).not.toMatch(/\b([Oo]ption|[Aa]nswer) [A-D1-4]\b|\b(first|second|third|fourth|last) (option|answer|choice)\b|\([A-D]\)/)
    }
  })
})
