import { describe, expect, it } from 'vitest'
import { readProjectFile } from '../src/core/projectFile'
import { missingEnd, clock, markAt, minutesOf, percent, scaleOf, splitSetup, timelineQueries, timelineRows } from '../src/core/projectTimeline'
import type { StepTimeline } from '../src/data/triggerProject/types'
import { tinyProject } from './helpers/tinyProject'

const config: StepTimeline = { table: 'loans', id: 'loan_id', name: 'Loan', start: 'out_at', end: 'back_at', status: 'state', plan: 'due_at', where: 'loan_id < 10', marks: [{ table: 'notes', ref: 'loan_id', time: 'written', label: 'note' }] }

describe('the time line of a step', () => {
  it('reads a date with a time, and nothing else', () => {
    expect(clock(minutesOf('2026-12-10 09:05:00')!)).toBe('09:05')
    expect(minutesOf(null)).toBeNull()
    expect(minutesOf('soon')).toBeNull()
  })

  it('asks for the rows and the marks, with the condition of the rule', () => {
    const [bars, marks] = timelineQueries(config)
    expect(bars).toContain('FROM loans WHERE loan_id < 10 ORDER BY loan_id')
    expect(marks).toContain('FROM notes')
    expect(timelineQueries({ table: 't', id: 'i', name: 'T', start: 's' })[0]).toContain('NULL, CONVERT')
  })

  it('groups the rows, keeps a missing start, and leaves out a mark with no row', () => {
    const rows = timelineRows(config, [
      [[1, 'open', '2026-01-05 10:00', null, null, 'open'], [2, 'back', '2026-01-05 08:00', '2026-01-05 09:00', null, 'back'], [3, 'open', null, null, '2026-01-05 15:00', 'open']],
      [[1, '2026-01-05 10:05'], [9, '2026-01-05 10:05'], [2, null]],
    ])
    expect(rows.map((r) => r.ref)).toEqual(['1', '3', '2'])
    expect(rows[0].marks).toHaveLength(1)
    expect(rows[1].start).toBeNull()
    const scale = scaleOf(rows, [minutesOf('2026-01-05 17:10')!])
    expect([clock(scale.from), clock(scale.to)]).toEqual(['08:00', '18:00'])
    expect(percent(scale, scale.from)).toBe(0)
  })

  it('has a scale even with no times', () => {
    expect(scaleOf([]).hours).toHaveLength(2)
  })

  it('keeps a mark a minute before the start visibly before it', () => {
    const scale = { from: 0, to: 600, hours: [] }
    expect(markAt(scale, 299, 300)).toBeLessThan(percent(scale, 300) - 1)
    expect(markAt(scale, 300, 300)).toBe(percent(scale, 300))
    expect(markAt(scale, 301, 300)).toBeGreaterThan(percent(scale, 300) + 1)
  })

  it('splits a setup into tables and rows, a `;` in a text included', () => {
    const { tables, rows, count } = splitSetup("-- the tables\nCREATE TABLE a (x int);\nCREATE TABLE b (y int);\nINSERT INTO a VALUES ('1;2')")
    expect(count).toBe(2)
    expect(tables).toContain('CREATE TABLE b')
    expect(rows).toBe("INSERT INTO a VALUES ('1;2');")
  })
})

describe('the new fields of a project file', () => {
  const file = () => tinyProject() as unknown as Record<string, any>
  const read = (f: unknown) => readProjectFile(JSON.stringify(f))

  it('opens a file without them, and with them', () => {
    expect(read(file()).ok).toBe(true)
    const f = file()
    const step = f.project.steps.find((s: any) => !s.read)
    step.timeline = config
    step.show = { loans: { columns: ['loan_id'], where: 'loan_id < 10' } }
    step.about = { loans: 'Loans of this rule.' }
    step.cases[0].situation = [{ ref: '1', time: '2026-01-05 10:00', have: 'a', tries: 'b', rule: 'c', ok: true }]
    f.project.source = 'Made up.'
    Object.values<any>(f.lessons)[0].story = { pairs: [['a loan', 'a visit']], ask: 'What changes?', answer: 'The names.' }
    expect(read(f)).toMatchObject({ ok: true })
  })

  it('says what is wrong with them', () => {
    const f = file()
    const step = f.project.steps.find((s: any) => !s.read)
    step.cases[0].situation = [{ have: 'a' }]
    step.timeline = { table: 'loans' }
    const got = read(f)
    expect(got.ok).toBe(false)
    if (!got.ok) expect(got.errors.join()).toMatch(/situation.*tries.*timeline|timeline/)
  })
})

describe('a row without an end', () => {
  const row = { start: 600, end: null, status: 'Open' }
  it('is still going or lost by its status, and unknown without one', () => {
    expect(missingEnd(row, 'Open')).toBe('going')
    expect(missingEnd({ ...row, status: 'Done' }, 'Open')).toBe('lost')
    expect(missingEnd({ ...row, status: null }, 'Open')).toBeNull()
    expect(missingEnd(row, undefined)).toBeNull()
    expect(missingEnd({ ...row, end: 660 }, 'Open')).toBeNull()
    expect(missingEnd({ ...row, start: null }, 'Open')).toBeNull()
  })
})
