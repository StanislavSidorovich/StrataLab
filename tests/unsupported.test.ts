import { describe, expect, it } from 'vitest'
import { unsupportedIn, unsupportedKind } from '../src/core/unsupported'
import { TSQL_SUPPORT } from '../src/data/tsqlSupport'

describe('unsupportedKind', () => {
  it('knows the refusals of the interpreter and the translator', () => {
    for (const t of [
      'Lab does not run table variables (DECLARE @t TABLE): use a temporary table (CREATE TABLE #t …) instead. Practise it in SQL Server (Express or Developer edition, Docker, or the Azure SQL free tier).',
      "Lab does not run dynamic SQL (EXEC('…'), sp_executesql): write the statement itself.",
      "Lab's cursors only go forward (FETCH NEXT): SCROLL and FETCH PRIOR / FIRST / LAST / ABSOLUTE / RELATIVE are not in Lab.",
      'Lab runs triggers on tables only; V2 is a view (INSTEAD OF triggers on views are not in Lab).',
      "Could not find stored procedure 'sp_help'. Lab has no SQL Server system procedures (sp_help, sp_rename, …)",
      'A trigger (CREATE TRIGGER, with its inserted and deleted tables) cannot run here: Lab runs on DuckDB, which has no stored procedures, triggers or variables. Practise this part in SQL Server: …',
      "dbo.f3 is a function Lab runs step by step (its body is more than one SELECT), so it can't be called once per row inside a query here.",
    ])
      expect(unsupportedKind(t), t).toBe('refused')
  })
  it('a DuckDB syntax error after translation may be a missing feature', () => {
    expect(unsupportedKind('syntax error at end of input')).toBe('maybe')
    expect(unsupportedKind('syntax error at or near "VALUE"')).toBe('maybe')
    expect(unsupportedKind('Catalog "festival" does not exist!')).toBe('maybe')
    expect(unsupportedKind('Circular reference to CTE "r", use WITH RECURSIVE to use recursive CTEs.')).toBe('maybe')
    expect(unsupportedKind('Scalar Function with name number_to_str does not exist!')).toBe('maybe')
  })
  it('ordinary errors are left alone', () => {
    expect(unsupportedKind('')).toBeNull()
    expect(unsupportedKind("Violation of PRIMARY KEY constraint. Cannot insert duplicate key in object 'dbo.ARTISTS'.")).toBeNull()
    expect(unsupportedKind('Table with name ARTSTS does not exist!')).toBeNull()
    expect(unsupportedKind('Divide by zero error encountered.')).toBeNull()
  })
  it('of several messages, a refusal wins over a maybe', () => {
    expect(unsupportedIn([])).toBeNull()
    expect(unsupportedIn(['(1 row affected)', 'syntax error at end of input'])).toBe('maybe')
    expect(unsupportedIn(['syntax error at end of input', 'Lab does not run WAITFOR.'])).toBe('refused')
  })
})

describe('TSQL_SUPPORT', () => {
  it('has the three groups, none empty, no long dashes, no item twice', () => {
    expect(TSQL_SUPPORT.map((g) => g.id)).toEqual(['works', 'differs', 'not-yet'])
    const all = TSQL_SUPPORT.flatMap((g) => g.items)
    for (const g of TSQL_SUPPORT) expect(g.items.length).toBeGreaterThan(0)
    expect(all.filter((t) => /[—–]/.test(t))).toEqual([])
    expect(new Set(all.map((t) => t.toLowerCase())).size).toBe(all.length)
  })
})
