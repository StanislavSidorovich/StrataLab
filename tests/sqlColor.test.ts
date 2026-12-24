import { describe, expect, it } from 'vitest'
import { codeChoice } from '../src/core/codeTheme'
import { sliceSegments, sqlLines } from '../src/core/sqlColor'

const of = (code: string, word: string) => sqlLines(code).flat().find((s) => s.text === word)?.cls

describe('sqlLines', () => {
  const code = `CREATE OR ALTER TRIGGER [trg] ON t INSTEAD OF INSERT AS -- why
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM inserted WHERE a = N'x') THROW 50001, 'no', 1;`

  it('colours the words of a trigger', () => {
    for (const w of ['CREATE', 'ALTER', 'TRIGGER', 'INSTEAD', 'OF', 'INSERT', 'SET', 'NOCOUNT', 'EXISTS', 'THROW']) expect(of(code, w), w).toBe('tp-t-kw')
    expect(of(code, "'no'")).toBe('tp-t-str')
    expect(of(code, '50001')).toBe('tp-t-num')
    expect(of(code, '-- why')).toBe('tp-t-com')
    expect(of(code, '[trg]')).toBe('tp-t-text')
    expect(of('SELECT CAST(COUNT(*) AS INT)', 'CAST')).toBe('tp-t-fn')
    expect(of('SELECT CAST(COUNT(*) AS INT)', 'INT')).toBe('tp-t-type')
  })

  it('keeps every line and every character, and a comment over two lines', () => {
    const text = 'SELECT 1 /* a\n\nb */\n'
    const lines = sqlLines(text)
    expect(lines.map((l) => l.map((s) => s.text).join('')).join('\n')).toBe(text)
    expect(lines[2][0]).toEqual({ text: 'b */', cls: 'tp-t-com' })
  })

  it('cuts a line around a blank', () => {
    const [line] = sqlLines("WHERE a = 'x' AND b = 1")
    const at = "WHERE a = ".length
    expect(sliceSegments(line, 0, at).map((s) => s.text).join('')).toBe('WHERE a = ')
    expect(sliceSegments(line, at + 3, 99).map((s) => s.text).join('')).toBe(' AND b = 1')
    expect(sliceSegments(line, 2, 2)).toEqual([])
  })
})

describe('codeChoice', () => {
  it('takes only a theme', () => {
    expect([codeChoice('dark'), codeChoice('light'), codeChoice('blue'), codeChoice(null)]).toEqual(['dark', 'light', null, null])
  })
})
