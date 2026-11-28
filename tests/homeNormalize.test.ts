// Homework test, kind `write`: the fingerprint of a query result (src/core/homeNormalize.ts) and the SELECT-only guard.
import { describe, expect, it } from 'vitest'
import { HOME_ROW_LIMIT, namesKaiyo, normalizeCell, normalizeResult, onlySelect, resultHash, sha256Hex } from '../src/core/homeNormalize'

const R = (header: string[], rows: (string | number | null)[][]) => ({ header, rows })

describe('normalizeCell', () => {
  it('rounds numbers and number-like text to 2 decimals, so 6.9, "6.90" and 6.899 agree', () => {
    expect(normalizeCell(6.9)).toBe('n6.9')
    expect(normalizeCell('6.90')).toBe('n6.9')
    expect(normalizeCell(6.899)).toBe('n6.9')
    expect(normalizeCell(14.19444)).toBe('n14.19')
    expect(normalizeCell(1465)).toBe('n1465')
    expect(normalizeCell(1465n)).toBe('n1465')
    expect(normalizeCell(-0.001)).toBe('n0')
  })
  it('keeps NULL apart from an empty text and from the text NULL', () => {
    expect(normalizeCell(null)).toBe('N')
    expect(normalizeCell(undefined)).toBe('N')
    expect(new Set([normalizeCell(null), normalizeCell(''), normalizeCell('N'), normalizeCell('NULL')]).size).toBe(4)
  })
  it('trims text but keeps its case; a number and the same digits as a name differ by tag only where they are not plain numbers', () => {
    expect(normalizeCell('  Lisbon ')).toBe('sLisbon')
    expect(normalizeCell('lisbon')).not.toBe(normalizeCell('Lisbon'))
    expect(normalizeCell('2024-01-02')).toBe('s2024-01-02')
    expect(normalizeCell(true)).toBe('b1')
  })
})

describe('normalizeResult', () => {
  const a = R(['customer_id', 'full_name'], [[2, 'Bo'], [1, 'Al'], [3, null]])
  it('ignores column names, in any case', () => {
    expect(normalizeResult(a, true)).toBe(normalizeResult(R(['ID', 'NAME'], a.rows), true))
    expect(normalizeResult(a, true)).toBe(normalizeResult(R(['Customer_ID', 'FULL_NAME'], a.rows), true))
  })
  it('sorts the rows unless the order matters', () => {
    const b = R(['x', 'y'], [[3, null], [1, 'Al'], [2, 'Bo']])
    expect(normalizeResult(a, false)).toBe(normalizeResult(b, false))
    expect(normalizeResult(a, true)).not.toBe(normalizeResult(b, true))
  })
  it('tells a different number of columns, rows or a value apart', () => {
    expect(normalizeResult(a, false)).not.toBe(normalizeResult(R(['x'], a.rows.map((r) => [r[0]])), false))
    expect(normalizeResult(a, false)).not.toBe(normalizeResult(R(['x', 'y'], a.rows.slice(1)), false))
    expect(normalizeResult(a, false)).not.toBe(normalizeResult(R(['x', 'y'], [[2, 'Bo'], [1, 'Al'], [3, '']]), false))
    expect(normalizeResult(R(['a', 'b'], [[1, 'x,y']]), false)).not.toBe(normalizeResult(R(['a', 'b'], [['1', 'x'], ]), false))
  })
  it('an empty result is stable and depends only on the column count', () => {
    expect(normalizeResult(R(['a', 'b'], []), true)).toBe(normalizeResult(R(['c', 'd'], []), false))
    expect(normalizeResult(R(['a', 'b'], []), true)).not.toBe(normalizeResult(R(['a'], []), true))
  })
  it('reads only the first 1000 rows', () => {
    const rows = Array.from({ length: HOME_ROW_LIMIT + 50 }, (_, i) => [i])
    expect(normalizeResult(R(['n'], rows), true)).toBe(normalizeResult(R(['n'], rows.slice(0, HOME_ROW_LIMIT)), true))
  })
})

describe('hashing', () => {
  it('is SHA-256 (known value) and 64 hex characters', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(await resultHash(R(['a'], [[1]]), true)).toMatch(/^[0-9a-f]{64}$/)
  })
  it('equal results give equal hashes, whatever the names and the order of an unordered result', async () => {
    expect(await resultHash(R(['a'], [[1], [2]]), false)).toBe(await resultHash(R(['Z'], [[2], [1]]), false))
  })
  it('says so when the browser has no crypto', async () => {
    await expect(sha256Hex('x', null as unknown as SubtleCrypto)).rejects.toThrow(/crypto/)
  })
})

describe('onlySelect', () => {
  it('lets SELECT and WITH through, with comments and a trailing semicolon', () => {
    expect(onlySelect('SELECT 1')).toBe(true)
    expect(onlySelect('-- hi\nselect * from demo.orders;')).toBe(true)
    expect(onlySelect('WITH a AS (SELECT 1 AS x) SELECT x FROM a')).toBe(true)
    expect(onlySelect("SELECT 'please delete me; drop it' AS note")).toBe(true)
    expect(onlySelect('SELECT 1; SELECT 2;')).toBe(true)
  })
  it('stops everything that could change the demo shop', () => {
    for (const s of ['DROP TABLE demo.orders', 'UPDATE demo.orders SET status = 1', 'DELETE FROM demo.orders', "INSERT INTO demo.orders VALUES (1)", 'SELECT * INTO t FROM demo.orders', 'SELECT 1; DROP TABLE demo.orders', 'CREATE TABLE x (a int)', 'ATTACH \'x\'', 'SET search_path = x', 'WITH a AS (SELECT 1) DELETE FROM demo.orders'])
      expect(onlySelect(s), s).toBe(false)
  })
  it('is false for nothing at all', () => {
    expect(onlySelect('')).toBe(false)
    expect(onlySelect('  -- just a comment\n')).toBe(false)
    expect(onlySelect(';')).toBe(false)
  })
})

describe('namesKaiyo', () => {
  it('sees the quaera schema but not the word in a string or a comment', () => {
    expect(namesKaiyo('SELECT * FROM quaera.fact_sales')).toBe(true)
    expect(namesKaiyo("SELECT 'quaera.x' -- quaera.y")).toBe(false)
    expect(namesKaiyo('SELECT * FROM demo.orders')).toBe(false)
  })
})
