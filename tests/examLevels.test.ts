// Difficulty levels of the exam prep tasks (the rule and the list: docs/exam-levels-2026-12-11.md).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SECTIONS } from '../src/data/examPrep'
import { SECTIONS as SQL_SECTIONS } from '../src/data/sqlPractice'
import { LEVEL_NAMES, levelLabel, tasksOf } from '../src/data/practiceBook'

const tasks = SECTIONS.flatMap(tasksOf)

describe('exam practice levels', () => {
  it('gives every task a level, and every Exam+ task, only those, a short trap line', () => {
    for (const t of tasks) {
      expect(t.level, t.id).toBeDefined()
      expect(!!t.trap, `${t.id}: trap goes with Exam+`).toBe(t.level === 'exam')
      expect((t.trap ?? '').length, `${t.id}: trap too long`).toBeLessThanOrEqual(40)
    }
  })

  it('has the review list in step with the book', () => {
    const doc = readFileSync('docs/exam-levels-2026-12-11.md', 'utf8')
    for (const t of tasks) {
      const row = doc.split('\n').find((l) => l.startsWith(`| \`${t.id}\` |`))
      expect(row, t.id).toContain(`| ${LEVEL_NAMES[t.level!]} | ${t.trap ?? ''}`)
    }
  })

  it('leaves the SQL for Analysis book without levels', () => {
    expect(SQL_SECTIONS.flatMap(tasksOf).filter((t) => t.level || t.trap)).toEqual([])
  })

  it('names a level, with its trap', () => {
    expect(levelLabel({ level: 'core' })).toBe('Core')
    expect(levelLabel({ level: 'exam', trap: 'watch for NULL' })).toBe('Exam+: watch for NULL')
  })
})
