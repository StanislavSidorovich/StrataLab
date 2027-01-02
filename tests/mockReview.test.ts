// "What to review" on a mock result: grouping by topic and the practice links of each topic.
import { describe, expect, it } from 'vitest'
import { mappedDbmsTopics, reviewLinks, reviewTopics, SECTION_NAMES } from '../src/core/mockReview'
import type { ItemResult } from '../src/core/examBank'
import { SECTIONS } from '../src/data/examPrep'
import { practiceView } from '../src/core/sqlPractice'
import { sectionTasks, taskNumber, tasksOf } from '../src/data/practiceBook'
import { readdirSync, readFileSync } from 'node:fs'

const it_ = (id: string, topic: string, state: ItemResult['state'], earned: number, points = 1): ItemResult => ({ id, topic, state, earned, points })

describe('reviewTopics', () => {
  it('groups wrong, skipped and blank by topic, the most points lost first', () => {
    const r = reviewTopics([
      it_('a', 't1', 'wrong', -0.25),
      it_('b', 't1', 'right', 1),
      it_('c', 't2', 'blank', 0),
      it_('d', 't2', 'skipped', 0),
      it_('e', 't2', 'wrong', -0.25),
      it_('f', 't3', 'blank', 0, 3),
    ])
    expect(r.map((t) => t.topic)).toEqual(['t2', 't3', 't1'])
    expect(r[0]).toMatchObject({ wrong: 1, skipped: 1, blank: 1, missed: 3, lost: 3.25 })
    expect(r[2]).toMatchObject({ wrong: 1, missed: 1, lost: 1.25 })
  })
  it('lists every topic when nothing was answered, and nothing when everything was right', () => {
    expect(reviewTopics([it_('a', 't1', 'blank', 0), it_('b', 't2', 'blank', 0)]).map((t) => t.topic)).toEqual(['t1', 't2'])
    expect(reviewTopics([it_('a', 't1', 'right', 1)])).toEqual([])
    expect(reviewTopics([])).toEqual([])
  })
  it('does not count self-graded essays', () => {
    expect(reviewTopics([it_('a', 't1', 'graded', 0, 10)])).toEqual([])
  })
  it('rounds the lost points of fractional questions', () => {
    const r = reviewTopics(Array.from({ length: 3 }, (_, i) => it_(String(i), 't', 'wrong', -0.166667, 0.666667)))
    expect(r[0].lost).toBe(2.5)
  })
})

describe('reviewLinks', () => {
  it('gives the section and tasks of a DBMS topic', () => {
    const l = reviewLinks('dbms', 'sql-joins')
    expect(l[0]).toEqual({ label: 'Section 2: JOINs', href: '#practice=exam&section=joins' })
    expect(l.length).toBeGreaterThanOrEqual(3)
    expect(l[1].href).toMatch(/^#practice=exam&section=joins&t=\d+$/)
  })
  it('has no links for a topic with no mapping, a modeling topic, an inherited name or Data Mining', () => {
    expect(reviewLinks('dbms', 'mod-normalization-1nf-2nf')).toEqual([])
    expect(reviewLinks('dbms', 'no-such-topic')).toEqual([])
    expect(reviewLinks('dbms', 'constructor')).toEqual([])
    expect(reviewLinks('dm', 'clust-01')).toEqual([{ label: 'Study card and questions on this topic', href: '#course=dm&topic=clust-01' }])
    expect(reviewLinks('dm', 'clust-05')).toHaveLength(1)
    expect(reviewLinks('dm', 'a b')).toEqual([])
  })
  it('every mapped link points at a section, a task number and a title the practice page really has', () => {
    for (const m of mappedDbmsTopics()) {
      const s = SECTIONS.find((x) => x.id === m.section)
      expect(s, `${m.topic}: section ${m.section}`).toBeTruthy()
      expect(SECTION_NAMES[s!.id], s!.id).toEqual([s!.n, s!.title])
      const tasks = tasksOf(s!)
      for (const [n, title] of m.tasks) expect(tasks[n - 1]?.title, `${m.topic}: ${s!.id} task ${n}`).toBe(title)
      for (const l of reviewLinks('dbms', m.topic).slice(1)) expect(l.label).toContain(taskNumber(s!, tasks[Number(/t=(\d+)/.exec(l.href)![1]) - 1]))
      // the page opens the section and the task from the address
      const v = practiceView(reviewLinks('dbms', m.topic)[1].href, sectionTasks(SECTIONS))
      expect(v.topic).toBe(m.section)
      expect(v.task).toBeTruthy()
    }
  })
  it('every topic of the DBMS banks that asks about SQL has links', () => {
    const dir = 'src/data/examBanks'
    for (const f of readdirSync(dir).filter((x) => /^dbms.*\.bank\.json$/.test(x))) {
      const b = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as { topics: { id: string; part?: string }[] }
      for (const t of b.topics) if (t.part === 'sql') expect(reviewLinks('dbms', t.id).length, `${f}: ${t.id}`).toBeGreaterThan(1)
    }
  })
})

describe('a question with a second topic', () => {
  it('is listed under both topics when missed, under none when right', () => {
    const item = { id: 'q', topic: 'a', topics2: 'b', points: 1, earned: 0, state: 'wrong' as const }
    expect(reviewTopics([item]).map((t) => [t.topic, t.missed])).toEqual([['a', 1], ['b', 1]])
    expect(reviewTopics([{ ...item, earned: 1, state: 'right' }])).toEqual([])
  })
})
