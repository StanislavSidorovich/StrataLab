import { describe, expect, it } from 'vitest'
import { SQL_CHOICE_KEY, parseSqlChoice, readSqlChoice, writeSqlChoice } from '../src/core/sqlChoice'

const memory = (initial: Record<string, string> = {}) => {
  const data = { ...initial }
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), data }
}

describe('SQL practice choice', () => {
  it('knows the two books and nothing else', () => {
    expect(parseSqlChoice('sql')).toBe('sql')
    expect(parseSqlChoice('exam')).toBe('exam')
    for (const bad of ['python', 'powerbi', 'SQL', '', ' sql', 'null', null, undefined]) expect(parseSqlChoice(bad)).toBeNull()
  })
  it('reads what was written, and ignores a stale value', () => {
    const s = memory()
    expect(readSqlChoice(s)).toBeNull()
    writeSqlChoice('exam', s)
    expect(readSqlChoice(s)).toBe('exam')
    writeSqlChoice('sql', s)
    expect(readSqlChoice(s)).toBe('sql')
    expect(readSqlChoice(memory({ [SQL_CHOICE_KEY]: 'tsql-old' }))).toBeNull()
  })
  it('storage that throws, or none at all, is no choice and no crash', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readSqlChoice(broken)).toBeNull()
    expect(() => writeSqlChoice('exam', broken)).not.toThrow()
    expect(readSqlChoice(null)).toBeNull()
    expect(() => writeSqlChoice('sql', null)).not.toThrow()
  })
})
