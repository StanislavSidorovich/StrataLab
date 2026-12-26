import { CompletionContext } from '@codemirror/autocomplete'
import { MSSQL, schemaCompletionSource } from '@codemirror/lang-sql'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { brackets, codeSlips } from '../src/core/codeSlips'
import { needsBrackets, tsqlSchema } from '../src/core/tsqlNames'
import { readProjectFile } from '../src/core/projectFile'
import { twoColumns } from '../src/core/tableColumns'
import { sqlLines } from '../src/core/sqlColor'
import { ownSolution } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import { RECIPES, skeletonOf } from '../src/data/triggerProject/recipes'
import { tinyProject } from './helpers/tinyProject'

const said = (code: string) => codeSlips(code).map((s) => `${s.line} ${s.message}`)

describe('brackets', () => {
  it('gives each pair its depth, and none to those in strings, comments and quoted names', () => {
    expect(brackets("f(a, g(b)) -- (\n/* ( */ '(' [(] \"(\"").map((b) => [b.at, b.depth, b.bad])).toEqual([[1, 0, false], [6, 1, false], [8, 1, false], [9, 0, false]])
    expect(brackets('')).toEqual([])
    expect(brackets('(').map((b) => b.bad)).toEqual([true])
    expect(brackets('('.repeat(500) + ')'.repeat(500)).at(-1)!.depth).toBe(0)
    expect(brackets('('.repeat(30_000))).toEqual([])
  })
  it('says which line opened the bracket that is not closed, and which closed one too many', () => {
    expect(said('WHERE EXISTS (SELECT 1\n  FROM kayaks k\n  WHERE (k.kayak_id = 1)')).toEqual(['1 The bracket opened on line 1 is not closed.'])
    expect(said('SELECT 1\nWHERE a = 1)')).toEqual(['2 The bracket closed on line 2 has no opening bracket.'])
    expect(said("PRINT ':-(' -- )")).toEqual([])
    expect(codeSlips('(', () => 'in field 3')[0].message).toBe('The bracket opened in field 3 is not closed.')
  })
  it('says only the quote or comment left open: it swallows what follows', () => {
    expect(said("WHERE (a = 'x\n)")).toEqual(['1 The quote opened on line 1 is not closed.'])
    expect(said('a\n/* (')).toEqual(['2 The comment opened on line 2 is not closed.'])
  })
  it('colours brackets by depth in a block of code', () => {
    const cls = sqlLines('f(g(1))').flat().filter((s) => /[()]/.test(s.text)).map((s) => [s.text, s.cls])
    expect(cls).toEqual([['(', 'tp-br0'], ['(', 'tp-br1'], [')', 'tp-br1'], [')', 'tp-br0']])
  })
})

describe('words that cannot stand where they are', () => {
  const where = 'There is already a WHERE here. The next condition starts after AND, without WHERE.'
  it('names the second WHERE, not the first', () => {
    const code = 'SELECT 1 FROM rentals r\nWHERE i.kayak_id = r.kayak_id AND WHERE EXISTS (SELECT 1 FROM kayaks)'
    const [slip, ...rest] = codeSlips(code)
    expect(rest).toEqual([])
    expect(slip.message).toBe(where)
    expect(slip.from).toBe(code.lastIndexOf('WHERE'))
    expect(said('SELECT 1 FROM kayaks k WHERE k.kayak_id = 1\nWHERE k.status = 2')).toEqual([`2 ${where}`])
    expect(said('SELECT 1 FROM kayaks WHERE WHERE a = 1')).toEqual(['1 WHERE is written twice: one is enough.'])
  })
  it('names a comma before FROM and a condition with nothing after AND', () => {
    expect(said('SELECT a,\nFROM kayaks')).toEqual(['1 A comma stands before FROM: remove it, or write the next column after it.'])
    expect(said('SELECT 1 WHERE EXISTS (SELECT 1 WHERE a = 1 AND )')[0]).toContain('Nothing follows AND')
  })
  it('says nothing of what is right', () => {
    for (const code of [
      'SELECT 1 FROM a WHERE x = 1 AND EXISTS (SELECT 1 FROM b WHERE b.x = a.x)',
      'UPDATE a SET x = 1 WHERE y = 2\nUPDATE b SET x = 1 WHERE y = 2',
      'DELETE FROM a WHERE x = 1\nSELECT 1 FROM a WHERE x = 2',
      'SELECT 1 FROM a WHERE x = 1 UNION ALL SELECT 2 FROM b WHERE x = 2',
      "SELECT 1 FROM a WHERE x = CASE WHEN y = 1 THEN 2 ELSE 3 END -- AND WHERE\n AND z = 'AND WHERE' AND [where] = 1",
      'INSERT INTO a (x) SELECT x FROM b WHERE x > (SELECT MAX(x) FROM a WHERE x < 3)',
    ])
      expect(said(code), code).toEqual([])
  })
  it('says nothing of any solution, lesson code or wrong answer of River Kayaks, or of a recipe', () => {
    const codes = [
      ...KAYAKS.steps.flatMap((s) => (s.read ? [] : [ownSolution(s), ...s.wrong.flatMap((w) => w.sql)])),
      ...Object.values(KAYAK_LESSONS).flatMap((l) => (l ? [l.example.code, l.example.then, l.guess.statement] : [])),
      ...RECIPES.map(skeletonOf),
      KAYAKS.setup,
    ]
    for (const code of codes) expect(codeSlips(code).filter((s) => s.kind !== 'bracket'), code).toEqual([])
  })
})

describe('names the editor completes in T-SQL', () => {
  it('puts brackets only where SQL Server needs them', () => {
    for (const name of ['KAYAK_ID', 'kayak_id', 'Kayak', 'Каяк', '#temp']) expect(needsBrackets(name), name).toBe(false)
    for (const name of ['start at', '2nd', 'order', 'User', 'a-b']) expect(needsBrackets(name), name).toBe(true)
  })
  it('completes a column with capitals without quotes', async () => {
    const source = schemaCompletionSource({ dialect: MSSQL, schema: tsqlSchema({ RENTALS: ['KAYAK_ID', 'order'] }) })
    const doc = 'SELECT RENTALS.'
    const found = await source(new CompletionContext(EditorState.create({ doc, extensions: [MSSQL.language] }), doc.length, true))
    expect(found!.options.map((o) => o.apply ?? o.label).sort()).toEqual(['KAYAK_ID', '[order]'])
  })
})

describe('table cards in two columns', () => {
  it('puts the tallest on the left and the rest where they leave no large hole', () => {
    expect(twoColumns([14, 7, 7, 6])).toEqual([[0], [1, 2, 3]])
    expect(twoColumns([5, 9])).toEqual([[1], [0]])
    expect(twoColumns([8, 8, 8])).toEqual([[0], [1, 2]])
    expect(twoColumns([12, 6, 6, 6, 6, 6])).toEqual([[0, 4], [1, 2, 3, 5]])
    expect(twoColumns([4])).toEqual([[0], []])
  })
})

describe('the theory mark "outline"', () => {
  it('is read from a project file, and a file without it reads as before', () => {
    const p = tinyProject()
    expect(readProjectFile(JSON.stringify(p)).ok).toBe(true)
    const marked = (outline: unknown) => readProjectFile(JSON.stringify({ ...p, lessons: { ...p.lessons, 'loan-1': { ...p.lessons['loan-1'], theory: [{ text: 'Head, then rows.', code: 'AS BEGIN END', outline }] } } }))
    expect(marked(true).ok).toBe(true)
    expect(marked('yes').ok).toBe(false)
  })
})
