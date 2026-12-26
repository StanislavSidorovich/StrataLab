import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CODE_THEMES, codeChoice } from '../src/core/codeTheme'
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
    expect([codeChoice('dark'), codeChoice('light'), codeChoice('grey'), codeChoice('ssms'), codeChoice('nord'), codeChoice('blue'), codeChoice(null)]).toEqual(['dark', 'light', 'grey', 'ssms', 'nord', null, null])
  })
})

describe('code colours', () => {
  const css = readFileSync('src/ui/project/project.css', 'utf8')
  const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
  it.each(CODE_THEMES.map(([id]) => id))('%s reads at 4.5:1 or better', (id) => {
    const block = css.slice(css.indexOf(`.tp-root[data-code='${id}']`)).split('}')[0]
    const c = Object.fromEntries([...block.matchAll(/--c-([a-z0-9-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
    const pairs = [...['text', 'muted', 'accent', 'danger', 'kw', 'type', 'fn', 'str', 'num', 'com', 'br0', 'br1', 'br2'].map((k) => [k, 'bg']), ['text', 'accent-soft'], ['text', 'danger-soft'], ['accent-ink', 'accent']]
    expect(pairs.filter(([f, b]) => !(ratio(c[f], c[b]) >= 4.5)).map(([f, b]) => `${f} on ${b}: ${ratio(c[f], c[b]).toFixed(2)}`)).toEqual([])
  })
})
