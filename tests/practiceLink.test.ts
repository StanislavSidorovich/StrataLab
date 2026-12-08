// A link to one task of a practice page (`#practice=exam&task=<id>`) and the "Fix the query" cell's own rule.
import { describe, expect, it } from 'vitest'
import { hashWithPractice, hashWithoutPractice, linkedTaskFromHash, practiceFromHash, sameQuery } from '../src/core/sqlPractice'

describe('the address of one task', () => {
  it('names the task of a practice page', () => {
    expect(linkedTaskFromHash('#practice=exam&task=ex1-fix-distinct')).toBe('ex1-fix-distinct')
    expect(practiceFromHash('#practice=exam&task=ex1-fix-distinct')?.kind).toBe('exam')
    expect(linkedTaskFromHash('#task=ex1-fix-distinct&practice=EXAM')).toBe('ex1-fix-distinct')
  })
  it('is nothing without a task, with an odd value, or outside a practice page', () => {
    for (const h of ['#practice=exam', '#practice=exam&task=', '#practice=exam&task=%22<x>', '#task=top-customers', '#lesson=sql&task=3', '']) expect(linkedTaskFromHash(h), h).toBeNull()
  })
  it('goes with the practice address, and a task without one is left alone', () => {
    expect(hashWithoutPractice('#practice=exam&task=ex1-like&a=1')).toBe('#a=1')
    expect(hashWithPractice('#practice=exam&task=ex1-like', 'joins', 'exam')).toBe('#practice=exam&at=joins')
    expect(hashWithoutPractice('#lesson=sql&task=3')).toBe('#lesson=sql&task=3')
    expect(hashWithoutPractice('#task=top-customers')).toBe('#task=top-customers')
  })
})

describe('the starting query, unchanged or not', () => {
  const start = 'SELECT city\nFROM exam.members\nORDER BY city;'
  it('ignores spacing, case and a closing ; or GO', () => {
    for (const s of [start, 'select city from exam.members order by city', `${start}\nGO\n`, 'SELECT city FROM exam.members ORDER BY city ;;  go ;']) expect(sameQuery(s, start), s).toBe(true)
  })
  it('sees a real change', () => {
    for (const s of ['SELECT DISTINCT city FROM exam.members ORDER BY city;', '', 'SELECT city FROM exam.members ORDER BY city DESC']) expect(sameQuery(s, start), s).toBe(false)
  })
})
