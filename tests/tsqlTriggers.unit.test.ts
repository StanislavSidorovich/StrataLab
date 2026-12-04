// Stage C: reading the DuckDB form of an INSERT / UPDATE / DELETE to write down a trigger's rows (src/core/tsqlTriggers.ts).
import { describe, expect, it } from 'vitest'
import { dmlShape, insertInto, rowsAfterUpdate, rowsBefore, tableKey } from '../src/core/tsqlTriggers'

describe('tableKey', () => {
  it('drops main / dbo, keeps another schema, unquotes', () => {
    expect(tableKey('main.ORDERS')).toBe('orders')
    expect(tableKey('dbo.[Order Lines]')).toBe('order lines')
    expect(tableKey('"music"."EDITIONS"')).toBe('music.editions')
  })
})

describe('dmlShape', () => {
  it('INSERT', () => {
    const s = dmlShape('INSERT INTO main.ORDERS (a, b) VALUES (1, 2)')!
    expect(s).toMatchObject({ verb: 'INSERT', target: 'main.ORDERS', key: 'orders' })
    expect(insertInto('INSERT INTO main.ORDERS (a, b) VALUES (1, 2)', s, '__x')).toBe('INSERT INTO __x (a, b) VALUES (1, 2)')
  })
  it('UPDATE with SET, FROM and WHERE; the rows before and after', () => {
    const s = dmlShape('UPDATE ORDERS AS o SET qty = o.qty + 1, note = CASE WHEN p.x = 1 THEN \'a\' ELSE \'b\' END FROM PRODUCTS AS p WHERE p.id = o.pid AND (o.qty > 0)')!
    expect(s.alias).toBe('o')
    expect(s.sets).toEqual([
      { column: 'qty', expr: 'o.qty + 1' },
      { column: 'note', expr: "CASE WHEN p.x = 1 THEN 'a' ELSE 'b' END" },
    ])
    expect(s.from).toBe('PRODUCTS AS p')
    expect(s.where).toBe('p.id = o.pid AND (o.qty > 0)')
    expect(rowsBefore(s)).toBe('SELECT * EXCLUDE (__lab_rid) FROM (SELECT DISTINCT ON (o.rowid) o.rowid AS __lab_rid, o.* FROM ORDERS AS o, PRODUCTS AS p WHERE p.id = o.pid AND (o.qty > 0))')
    const plain = dmlShape('UPDATE T SET v = DEFAULT WHERE id = 1')!
    expect(rowsAfterUpdate(plain, [{ name: 'id', type: 'INTEGER' }, { name: 'v', type: 'INTEGER' }])).toBe('SELECT T."id", CAST((NULL) AS INTEGER) AS "v" FROM T WHERE id = 1')
  })
  it('DELETE with USING, and the cascade form', () => {
    expect(dmlShape('DELETE FROM main.T USING U WHERE T.a = U.a')).toMatchObject({ verb: 'DELETE', key: 't', from: 'U', where: 'T.a = U.a', alias: null })
    const s = dmlShape('DELETE FROM CHILD WHERE rowid IN (SELECT __lab_rowid FROM __lab_cascade_2)')!
    expect(rowsBefore(s)).toBe('SELECT CHILD.* FROM CHILD WHERE rowid IN (SELECT __lab_rowid FROM __lab_cascade_2)')
    expect(dmlShape('DELETE FROM T')!.where).toBe('')
  })
  it('anything else is not a shape', () => {
    expect(dmlShape('SELECT 1')).toBeNull()
    expect(dmlShape('WITH x AS (SELECT 1) DELETE FROM t')).toBeNull()
  })
})
