// "Export SQL" (src/core/sqlExport.ts): comments go by reading the code, one version of every object, nothing of Lab's in the file.
import { describe, expect, it } from 'vitest'
import { exportName, exportSql, notExported, repeatable, stripComments } from '../src/core/sqlExport'
import type { Progress } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

describe('taking comments out', () => {
  const cases: [string, string, string][] = [
    ['a comment at the end of a line', 'SELECT 1; -- one\nSELECT 2;', 'SELECT 1;\nSELECT 2;'],
    ['a line that is only a comment goes, an empty line stays', '-- top\nSELECT 1;\n  -- mid\n\nSELECT 2;\n--', 'SELECT 1;\n\nSELECT 2;'],
    ['both kinds inside strings are text', "PRINT 'a -- b /* c */ it''s -- d'; -- e", "PRINT 'a -- b /* c */ it''s -- d';"],
    ['quoted names', 'SELECT [a--b]]--c], "x/*y" FROM t --z', 'SELECT [a--b]]--c], "x/*y" FROM t'],
    ['a string over several lines keeps its spaces', "PRINT 'a  \n -- b  \n'; --c", "PRINT 'a  \n -- b  \n';"],
    ['nested block comments', 'SELECT /* a /* b */ c */ 1', 'SELECT  1'],
    ['a block comment that parts two words', 'SELECT/*x*/1', 'SELECT 1'],
    ['a block comment over lines', 'BEGIN\n  /* one\n     two */\n  SELECT 1\nEND', 'BEGIN\n  SELECT 1\nEND'],
    ['two comments at the end', 'SELECT 1 /*a*/ /*b*/ -- c\nGO', 'SELECT 1\nGO'],
    ['a quote inside a comment opens no string', "SELECT 1 -- it's\nSELECT 2 -- x", 'SELECT 1\nSELECT 2'],
    ['a dash inside a block comment', 'SELECT 1 /* -- */ + 2', 'SELECT 1  + 2'],
    ['a comment that never ends', 'SELECT 1 /* a', 'SELECT 1'],
    ['a minus and a division', 'SELECT 3 - -1, 4 / 2', 'SELECT 3 - -1, 4 / 2'],
    ['Windows line ends', 'SELECT 1 -- a\r\nSELECT 2', 'SELECT 1\nSELECT 2'],
    ['only comments', '-- a\n/* b */', ''],
  ]
  for (const [what, from, to] of cases) it(what, () => expect(stripComments(from)).toBe(to))
})

it('a plain CREATE can be run again', () => {
  expect(repeatable('CREATE TRIGGER t ON x')).toBe('CREATE OR ALTER TRIGGER t ON x')
  expect(repeatable('create   proc p as')).toBe('create or alter   proc p as')
  expect(repeatable('CREATE OR ALTER TRIGGER t')).toBe('CREATE OR ALTER TRIGGER t')
  expect(repeatable('-- CREATE TRIGGER a\nCREATE TRIGGER b')).toBe('-- CREATE TRIGGER a\nCREATE OR ALTER TRIGGER b')
  expect(repeatable('CREATE TABLE d (a INT)')).toBe('CREATE TABLE d (a INT)')
})

describe('the file', () => {
  const [one, two, , , closed] = KAYAKS.steps.filter((s) => !s.read)
  const p: Progress = {
    [one.id]: { passed: { code: 'CREATE TRIGGER a AS SELECT 1 -- mine', from: 'own', level: 'tiles' } },
    [two.id]: { passed: { code: 'CREATE TRIGGER a AS SELECT 2 -- mine', from: 'solution', level: 'see' } },
    [closed.id]: { passed: { code: 'CREATE TRIGGER b AS SELECT 3', from: 'own' } },
  }
  it('holds the last version of every object, in order, and nothing else', () => {
    expect(exportSql(KAYAKS, p)).toBe('USE river_kayaks;\nGO\n\nCREATE OR ALTER TRIGGER a AS SELECT 2\nGO\n\nCREATE OR ALTER TRIGGER b AS SELECT 3\nGO\n')
    expect(exportSql(KAYAKS, p, true)).toContain('SELECT 2 -- mine')
    expect(notExported(KAYAKS.steps, p).map((s) => s.id)).toEqual(['price', 'twice', 'status'])
  })
  it('ready code that never passed a Check stays out', () => {
    const given: Progress = { ...p, [two.id]: { passed: { code: 'CREATE TRIGGER a AS SELECT 9', from: 'given' } } }
    expect(exportSql(KAYAKS, given)).toContain('SELECT 1\nGO')
    expect(notExported(KAYAKS.steps, given).map((s) => s.id)).toContain('voucher')
  })
  it('names the database of the export when the project has one', () => {
    const other = { ...KAYAKS, exportDatabase: 'RealOne' }
    expect(exportSql(other, p).startsWith('USE RealOne;\nGO\n')).toBe(true)
    expect(exportName(other)).toBe('RealOne_export.sql')
  })
})
