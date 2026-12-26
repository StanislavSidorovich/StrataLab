// The questions of src/core/codeHints.ts, the FROM missing inside EXISTS and "Format" (src/core/formatSql.ts), on River Kayaks.
import { describe, expect, it } from 'vitest'
import { codeHints, comparesByOrder } from '../src/core/codeHints'
import { codeSlips } from '../src/core/codeSlips'
import { lex, TOKEN } from '../src/core/draftReview'
import { formatSql } from '../src/core/formatSql'
import { ownSolution } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import { RECIPES, skeletonOf } from '../src/data/triggerProject/recipes'

const TABLES = KAYAKS.tables.map((t) => t.name)
const RIGHT = [
  ...KAYAKS.steps.flatMap((s) => (s.read ? [] : [ownSolution(s)])),
  ...Object.values(KAYAK_LESSONS).flatMap((l) => (l ? [l.example.code, l.example.then, l.guess.statement, ...(l.start && !l.start.includes('____') ? [l.start] : [])] : [])),
  ...RECIPES.map(skeletonOf),
]
/** wrong rows, not wrong text: nothing here is a matter of these hints */
const ALL = [...RIGHT, ...KAYAKS.steps.flatMap((s) => s.wrong?.flatMap((w) => w.sql) ?? []), KAYAKS.setup]

/** three questions, the first never closed */
const OPEN = `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  INSERT INTO rentals (kayak_id)
  SELECT i.kayak_id
  FROM inserted i
  WHERE EXISTS (SELECT 1 FROM kayaks k
                WHERE k.kayak_id = i.kayak_id
    AND EXISTS (SELECT 1 FROM customers c
                WHERE c.customer_id = i.customer_id)
    AND EXISTS (SELECT 1 FROM rates r
                WHERE r.valid_from <= i.start_at);
END`

const said = (code: string, failed = false) => codeHints(code, { failed }).map((h) => `${h.line} ${h.message}`)

describe('one EXISTS inside another', () => {
  const nested = '9 EXISTS on line 9 is inside the EXISTS on line 7. Is it a separate question? Then close that bracket before AND.'
  it('is asked about once, when the brackets do not match', () => expect(said(OPEN)).toEqual([nested]))
  it('is asked about too when the brackets match and Check failed', () => {
    const balanced = OPEN.replace('i.start_at);', 'i.start_at));')
    expect(said(balanced)).toEqual([])
    expect(said(balanced, true)).toEqual([nested])
  })
  it('is not asked about for a nested one that is not joined by AND or OR, nor for one beside another', () => {
    expect(said('SELECT 1 WHERE EXISTS (SELECT 1 FROM a WHERE EXISTS (SELECT 1 FROM b)', true)).toEqual([])
    expect(said('SELECT 1 WHERE EXISTS (SELECT 1 FROM a) AND NOT EXISTS (SELECT 1 FROM b)', true)).toEqual([])
  })
})

describe('AND and OR on one level', () => {
  const ask = 'AND is applied before OR: which conditions belong together?'
  it('is asked at the OR, only after a failed Check', () => {
    const code = 'SELECT 1 FROM rates r\nWHERE r.kind = i.kind AND r.valid_to IS NULL\n  OR r.valid_to >= i.start_at'
    expect(said(code)).toEqual([])
    expect(said(code, true)).toEqual([`3 ${ask}`])
    expect(codeHints(code, { failed: true })[0].from).toBe(code.indexOf('OR r'))
    expect(said('WHERE a = 1 OR b = 2 AND c = 3', true)).toEqual([`1 ${ask}`])
    expect(said('WHERE EXISTS (SELECT 1 FROM a WHERE x = 1 AND y = 2 OR z = 3)', true)).toEqual([`1 ${ask}`])
  })
  it('says nothing where the OR has brackets, or AND belongs to BETWEEN, CASE or another condition', () => {
    for (const code of [
      'WHERE a = 1 AND (b IS NULL OR b >= 2)',
      'WHERE (a = 1 AND b = 2) OR c = 3',
      'WHERE a BETWEEN 1 AND 2 OR b = 3',
      'WHERE a = 1 AND CASE WHEN b = 1 OR c = 1 THEN 1 ELSE 0 END = 1',
      'SELECT 1 FROM a JOIN b ON x = 1 AND y = 2 WHERE z = 1 OR w = 2',
      'IF a = 1 AND b = 2 PRINT 1\nIF c = 1 OR d = 2 PRINT 2',
      "CREATE OR ALTER TRIGGER t ON a AFTER INSERT AS SELECT 'x or y and z' -- a OR b AND c",
    ])
      expect(said(code, true), code).toEqual([])
  })
})

describe('FROM missing inside EXISTS', () => {
  const slips = (code: string) => codeSlips(code, undefined, TABLES).map((s) => s.message)
  const message = 'EXISTS on line 1: FROM is missing before kayaks. Inside EXISTS write SELECT 1 FROM and then the table.'
  it('is named at once', () => {
    expect(slips('WHERE EXISTS (SELECT kayaks WHERE kayaks.kayak_id = i.kayak_id)')).toEqual([message])
    expect(slips('WHERE EXISTS (SELECT dbo.kayaks k)')).toEqual([message])
    expect(slips('WHERE EXISTS (SELECT kayaks k WHERE EXISTS (SELECT 1 FROM rates)')).toContain(message)
  })
  it('is not said of a column, a number or a query that has its FROM', () => {
    for (const code of ['EXISTS (SELECT 1 FROM kayaks)', 'EXISTS (SELECT kayak_id FROM kayaks)', 'EXISTS (SELECT 1 WHERE 1 = 1)', 'EXISTS (SELECT kayaks.kayak_id)', 'EXISTS (SELECT * FROM rates)'])
      expect(slips(code), code).toEqual([])
  })
})

describe('right code', () => {
  it('gets no hint, whether or not a Check is said to have failed', () => {
    for (const code of RIGHT) {
      expect(codeHints(code, { failed: true }), code).toEqual([])
      expect(codeSlips(code, undefined, TABLES).filter((s) => s.kind !== 'bracket'), code).toEqual([])
    }
  })
  it('says nothing of what is empty, very long or left open in a quote', () => {
    expect(codeHints('', { failed: true })).toEqual([])
    expect(codeHints('a or b and c '.repeat(3000), { failed: true })).toEqual([])
    expect(codeHints("WHERE a = 'x AND b OR c", { failed: true })).toEqual([])
    expect(comparesByOrder('a <= b')).toBe(true)
    expect(comparesByOrder("a = '<' -- >")).toBe(false)
  })
})

/** every token as it is written, comments and texts too */
const words = (code: string) => [...code.matchAll(TOKEN)].map((m) => m[0])

describe('Format', () => {
  const messy = "create or alter trigger trg_rentals_insert on rentals instead of insert as begin set nocount on; insert into rentals (kayak_id) select i.kayak_id from inserted i where exists (select 1 from kayaks k where k.kayak_id = i.kayak_id and k.status = 'In' and not exists (select 1 from rates r where r.kind between 1 and 2 or r.valid_to >= i.start_at)); if @@rowcount < (select count(*) from inserted) print 'some (rows) left out'; end"
  it('puts clauses, AND, OR and EXISTS on lines of their own, indented by depth', () => {
    expect(formatSql(messy)).toBe(`create or alter trigger trg_rentals_insert on rentals
instead of insert as
begin
  set nocount on;
  insert into rentals (kayak_id)
  select i.kayak_id
  from inserted i
  where exists (select 1
    from kayaks k
    where k.kayak_id = i.kayak_id
      and k.status = 'In'
      and not exists (select 1
        from rates r
        where r.kind between 1 and 2
          or r.valid_to >= i.start_at));
  if @@rowcount < (select count(*)
    from inserted)
    print 'some (rows) left out';
end`)
  })
  const samples = [
    ...ALL, messy, OPEN, '', '   \n\n  ', 'a)) ( b and c', 'BEGIN TRY BEGIN TRAN COMMIT END TRY BEGIN CATCH ROLLBACK END CATCH',
    "SELECT CASE WHEN a = 1 AND b = 2 THEN 'x' ELSE 'y' END, 2 FROM t", "-- (and or\n  /* end\n   begin */ select 'a\n  b', [from], \"or\" from t", "select 'open\n and (", '/* open\n and (',
    'x.end and y.from', 'UPDATE a SET b = 1 FROM a JOIN c ON c.d = a.d LEFT JOIN e ON e.f = a.f', 'DELETE FROM a WHERE b = 1', 'DROP TABLE IF EXISTS a', 'SELECT LEFT(a, 1), RIGHT(b, 1) FROM t',
  ]
  it('changes only white space, and a second time changes nothing', () => {
    for (const code of samples) {
      const out = formatSql(code)
      expect(words(out), code).toEqual(words(code))
      expect(formatSql(out), code).toBe(out)
      // no line of the writer's is joined to another
      expect(out.split('\n').length, code).toBeGreaterThanOrEqual(code.split('\n').length)
      expect(lex(out).open.length, code).toBe(lex(code).open.length)
    }
  })
  it('keeps CASE in its line and leaves very long code alone', () => {
    expect(formatSql("SELECT CASE WHEN a = 1 AND b = 2 THEN 'x' ELSE 'y' END AS c")).toBe("SELECT CASE WHEN a = 1 AND b = 2 THEN 'x' ELSE 'y' END AS c")
    const long = 'a and b '.repeat(4000)
    expect(formatSql(long)).toBe(long)
  })
})
