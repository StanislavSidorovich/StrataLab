// The chapter overviews of the Data Mining course (src/data/dmWhy.ts): one for every chapter, half a line for every topic, no
// long dashes, and every number they show computed again from the tables and the bank.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { PART_NAMES } from '../src/core/dmCourse'
import { loadPublicBank } from '../src/data/examBanks'
import { DM_EXAM_FACTS, DM_TOPIC_ANSWERS, DM_WHY } from '../src/data/dmWhy'

const bank = (await loadPublicBank('dm'))!
const parts = [...new Set(bank.topics.map((t) => t.part!))]
const texts = [DM_EXAM_FACTS, ...Object.values(DM_WHY).flatMap((w) => Object.values(w)), ...Object.values(DM_TOPIC_ANSWERS)]

const raw = readFileSync('public/datasets/dm/project/customers_raw.csv', 'utf8').trim().split(/\r?\n/)
const head = raw[0].split(',')
const rows = raw.slice(1)
const unique = [...new Set(rows)]
const column = (name: string) => unique.map((r) => r.split(',')[head.indexOf(name)])
const commas = (n: number) => n.toLocaleString('en-US')

describe('coverage of the course', () => {
  it('has an overview for every chapter and no other', () => {
    expect(Object.keys(DM_WHY).sort()).toEqual([...parts].sort())
    for (const p of parts) expect(PART_NAMES[p], p).toBeTruthy()
  })
  it('has half a line for every topic of the bank and no other', () => {
    expect(Object.keys(DM_TOPIC_ANSWERS).sort()).toEqual(bank.topics.map((t) => t.id).sort())
    for (const [id, line] of Object.entries(DM_TOPIC_ANSWERS)) expect(line.length, id).toBeLessThanOrEqual(52)
  })
  it('uses no long dashes', () => {
    for (const t of texts) expect(t).not.toMatch(/[–—]/)
  })
})

describe('numbers in the texts', () => {
  it('the table: rows, goods, repeats and rows with a gap', () => {
    expect(DM_WHY.intro.problem).toContain(`${rows.length} rows`)
    expect(head.filter((h) => h !== 'Channel' && h !== 'Region')).toHaveLength(6)
    expect(DM_WHY.intro.problem).toContain('six kinds of goods')
    expect(DM_WHY.som.problem).toContain('Six spend columns')
    expect(rows.length - unique.length).toBe(2)
    expect(DM_WHY.prep.problem).toContain(`${rows.length - unique.length} repeated rows`)
    const gaps = unique.filter((r) => r.split(',').some((v) => v === '' || v === '?')).length
    expect(DM_WHY.prep.problem).toContain(`${gaps} of ${unique.length} customers`)
  })
  it('detergents and paper: the median and the largest', () => {
    const v = column('Detergents_Paper').filter((x) => x !== '' && x !== '?').map(Number).sort((a, b) => a - b)
    const median = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2
    expect(DM_WHY.vis.problem).toContain(`spends ${commas(median)} a year`)
    expect(DM_WHY.vis.problem).toContain(commas(v[v.length - 1]))
  })
  it('the exam: questions, minutes, the mark and the penalty of the bank', () => {
    const e = bank.exams.find((x) => x.id === 'dm-2026')!
    const n = (e.draw ?? []).reduce((s, g) => s + g.count, 0)
    const out = Math.round((e.draw ?? []).reduce((s, g) => s + g.count * g.points, 0))
    expect(DM_EXAM_FACTS).toContain(`${n} questions in ${e.minutes} minutes, marked out of ${out}`)
    expect(e.penalty).toBe(0.25)
    expect(DM_EXAM_FACTS).toContain('a quarter')
  })
})

describe('the address', () => {
  it('goes there and back, and a topic or a test wins over it', () => {
    expect(courseHash({ course: 'dm', chapter: 'prep' })).toBe('#course=dm&chapter=prep')
    expect(courseFromHash('#course=dm&chapter=prep')?.chapter).toBe('prep')
    expect(courseFromHash('#course=dm&chapter=prep&topic=prep-05')).toMatchObject({ topic: 'prep-05' })
    expect(courseFromHash('#course=dm&chapter=prep&topic=prep-05')?.chapter).toBeUndefined()
    expect(courseFromHash('#course=dm&chapter=prep&test=prep')?.chapter).toBeUndefined()
    expect(courseFromHash('#course=dm&chapter=../x')?.chapter).toBeUndefined()
  })
})
