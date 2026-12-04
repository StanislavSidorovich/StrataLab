// Stage B1: reading procedural T-SQL into batches, statements and blocks (src/core/tsqlScript.ts).
import { describe, expect, it } from 'vitest'
import { lex, needsInterpreter, parseRoutine, parseScript, routineKey, splitBatches, splitTop, TsqlSyntaxError, type Node } from '../src/core/tsqlScript'

const kinds = (nodes: Node[]) => nodes.map((n) => n.k)
const one = (src: string) => {
  const b = parseScript(src)
  expect(b).toHaveLength(1)
  return b[0].body
}

describe('lexer', () => {
  it("keeps strings whole: N'…', doubled quotes, -- and GO inside them", () => {
    const t = lex("PRINT N'O''Brien -- not a comment' + 'GO' -- comment\n/* a /* nested */ comment */ SELECT [a]]b], \"c d\"")
    expect(t.map((x) => x.text)).toEqual(['PRINT', "N'O''Brien -- not a comment'", '+', "'GO'", 'SELECT', '[a]]b]', ',', '"c d"'])
    expect(t[4].line).toBe(2)
  })
  it('reads @variables, @@functions, #temp tables and compound operators', () => {
    expect(lex('SET @i += @@ROWCOUNT; SELECT * FROM #t').map((x) => x.text)).toEqual(['SET', '@i', '+=', '@@ROWCOUNT', ';', 'SELECT', '*', 'FROM', '#t'])
  })
})

describe('batches', () => {
  it('splits at GO on its own line, any case, with a comment or a count', () => {
    const b = splitBatches('SELECT 1\ngo\nSELECT 2\nGO -- next\nSELECT 3\nGO 3\nSELECT 4')
    expect(b.map((x) => x.tokens.map((t) => t.text).join(' '))).toEqual(['SELECT 1', 'SELECT 2', 'SELECT 3', 'SELECT 4'])
    expect(b.map((x) => x.times)).toEqual([1, 1, 3, 1])
    expect(b.map((x) => x.firstLine)).toEqual([1, 3, 5, 7])
  })
  it('leaves GO alone inside a line or a string', () => {
    expect(splitBatches("SELECT 'GO'\nSELECT go FROM t").length).toBe(1)
  })
  it('an empty script has no batches', () => {
    expect(parseScript('  -- nothing\n')).toEqual([])
  })
})

describe('statements without semicolons', () => {
  it('ends a statement where the next one starts', () => {
    const body = one(`DECLARE @i int = 1, @name nvarchar(50)
WHILE @i <= 3
BEGIN
  INSERT INTO t (a) VALUES (@i)
  SET @i = @i + 1
END
SELECT * FROM t`)
    expect(kinds(body)).toEqual(['declare', 'while', 'sql'])
    const d = body[0] as Extract<Node, { k: 'declare' }>
    expect(d.vars).toEqual([{ name: '@i', type: 'int', init: '1' }, { name: '@name', type: 'nvarchar(50)' }])
    const w = body[1] as Extract<Node, { k: 'while' }>
    expect(w.cond).toBe('@i <= 3')
    expect(w.body.k).toBe('block')
    expect(kinds((w.body as Extract<Node, { k: 'block' }>).body)).toEqual(['sql', 'set'])
    expect(body[2].line).toBe(7)
  })
  it('keeps INSERT … SELECT, UNION, UPDATE … SET, CASE … END, ON DELETE SET NULL and DROP TABLE IF EXISTS together', () => {
    const body = one(`INSERT INTO t SELECT a FROM u UNION ALL SELECT b FROM v
UPDATE t SET a = CASE WHEN a > 1 THEN 0 ELSE a END WHERE a IS NOT NULL
ALTER TABLE c ADD CONSTRAINT fk FOREIGN KEY (p) REFERENCES p (id) ON DELETE SET NULL ON UPDATE CASCADE
DROP TABLE IF EXISTS t
WITH x AS (SELECT 1 AS a) SELECT * FROM x
SELECT TOP 1 WITH TIES a FROM t ORDER BY a
SELECT 1`)
    expect(kinds(body)).toEqual(['sql', 'sql', 'sql', 'sql', 'sql', 'sql', 'sql'])
    expect((body[1] as { text: string }).text).toContain('ELSE a END WHERE')
  })
  it('IF / ELSE IF / ELSE with single statements and blocks', () => {
    const body = one(`IF @x > 5 PRINT 'big' ELSE IF @x > 2 BEGIN PRINT 'mid'; PRINT 'yes' END ELSE PRINT 'small'`)
    const n = body[0] as Extract<Node, { k: 'if' }>
    expect(n.cond).toBe('@x > 5')
    expect(n.then.k).toBe('print')
    expect(n.else?.k).toBe('if')
    const inner = n.else as Extract<Node, { k: 'if' }>
    expect(inner.then.k).toBe('block')
    expect(inner.else?.k).toBe('print')
  })
  it('IF EXISTS (SELECT …) and a condition with a subquery', () => {
    const body = one(`IF EXISTS (SELECT 1 FROM t WHERE a = @a) SELECT 'yes'\nIF (SELECT COUNT(*) FROM t) > 0 DELETE FROM t`)
    expect(kinds(body)).toEqual(['if', 'if'])
    expect((body[1] as Extract<Node, { k: 'if' }>).cond).toBe('(SELECT COUNT(*) FROM t) > 0')
  })
  it('SET @x op= value, SELECT @a = …, @b = … FROM …, SET options', () => {
    const body = one(`SET @n += 2\nSELECT @a = name, @b = COUNT(*) OVER () FROM t WHERE id = 1\nSET NOCOUNT ON`)
    expect(body[0]).toMatchObject({ k: 'set', name: '@n', op: '+=', expr: '2' })
    expect(body[1]).toMatchObject({ k: 'selectAssign', items: [{ name: '@a', op: '=', expr: 'name' }, { name: '@b', op: '=', expr: 'COUNT(*) OVER ()' }], rest: 'FROM t WHERE id = 1' })
    expect(body[2]).toMatchObject({ k: 'option', name: 'NOCOUNT', on: true })
  })
  it('BEGIN TRAN is a statement, not a block', () => {
    expect(kinds(one('BEGIN TRAN\nDELETE FROM t\nROLLBACK'))).toEqual(['sql', 'sql', 'sql'])
  })
  it('TRY / CATCH, THROW, RAISERROR, BREAK, CONTINUE, RETURN', () => {
    const body = one(`BEGIN TRY
  WHILE 1 = 1 BEGIN IF @i > 3 BREAK; CONTINUE END
  THROW 50001, N'Too many', 1;
END TRY
BEGIN CATCH
  RAISERROR('Oops %d', 16, 1, 5) WITH NOWAIT
  RETURN
END CATCH`)
    const t = body[0] as Extract<Node, { k: 'try' }>
    expect(kinds(t.body)).toEqual(['while', 'throw'])
    expect((t.body[1] as Extract<Node, { k: 'throw' }>).args).toEqual(['50001', "N'Too many'", '1'])
    expect(kinds(t.catch)).toEqual(['raiserror', 'return'])
    expect((t.catch[0] as Extract<Node, { k: 'raiserror' }>).args).toEqual(["'Oops %d'", '16', '1', '5'])
  })
  it('EXEC with positional, named and OUTPUT arguments and a return value', () => {
    const body = one(`EXEC @rc = dbo.sp_add 1, @b = N'x, y', @out = @total OUTPUT\nEXECUTE p`)
    expect(body[0]).toMatchObject({ k: 'exec', ret: '@rc', name: 'dbo.sp_add', args: [{ expr: '1', output: false }, { name: '@b', expr: "N'x, y'", output: false }, { name: '@out', expr: '@total', output: true }] })
    expect(body[1]).toMatchObject({ k: 'exec', name: 'p', args: [] })
  })
  it('a CREATE PROCEDURE takes the rest of its batch', () => {
    const b = parseScript(`CREATE OR ALTER PROCEDURE dbo.p @a int AS\nSELECT @a\nSELECT 2\nGO\nEXEC dbo.p 1`)
    expect(b[0].body).toHaveLength(1)
    expect(b[0].body[0]).toMatchObject({ k: 'routine', kind: 'procedure', orAlter: true, name: 'dbo.p' })
    expect(kinds(b[1].body)).toEqual(['exec'])
  })
  it('DROP PROCEDURE IF EXISTS a, b; table variables and cursors are refused', () => {
    expect(one('DROP PROC IF EXISTS a, dbo.b')[0]).toMatchObject({ k: 'drop', kind: 'procedure', ifExists: true, names: ['a', 'dbo.b'] })
    expect(one('DECLARE @t TABLE (a int)')[0]).toMatchObject({ k: 'refused', reason: 'table variable' })
    expect(one('DECLARE @c CURSOR')[0]).toMatchObject({ k: 'refused', reason: 'cursor' })
    expect(one("EXEC('SELECT 1')")[0]).toMatchObject({ k: 'refused', reason: 'dynamic' })
  })
  it('syntax errors carry the line', () => {
    expect(() => parseScript('SELECT 1\nBEGIN\nPRINT 1')).toThrow(TsqlSyntaxError)
    try {
      parseScript('PRINT 1\nEND')
    } catch (e) {
      expect((e as TsqlSyntaxError).line).toBe(2)
      expect((e as Error).message).toMatch(/END/)
    }
  })
})

describe('routines', () => {
  it('reads parameters with defaults and OUTPUT', () => {
    const r = parseRoutine(`CREATE PROCEDURE sp_book (@artist int, @days int = 3, @total money OUTPUT)\nAS\nBEGIN\n SET @total = @days * 10\nEND`)
    expect(r.kind).toBe('procedure')
    expect(r.params).toEqual([{ name: '@artist', type: 'int' }, { name: '@days', type: 'int', default: '3' }, { name: '@total', type: 'money', output: true }])
    expect(kinds(r.body)).toEqual(['block'])
  })
  it('reads a scalar function', () => {
    const r = parseRoutine(`CREATE FUNCTION dbo.Minutes(@id int) RETURNS int AS BEGIN DECLARE @m int; SELECT @m = DURATION FROM c WHERE id = @id; RETURN @m END`)
    expect(r).toMatchObject({ kind: 'function', name: 'dbo.Minutes', returns: 'int', params: [{ name: '@id', type: 'int' }] })
  })
  it('names: dbo and brackets do not matter', () => {
    expect(routineKey('dbo.[My Proc]')).toBe('my proc')
    expect(routineKey('[dbo].[p]')).toBe('p')
    expect(routineKey('sales.P')).toBe('sales.p')
  })
})

describe('splitTop and needsInterpreter', () => {
  it('splits at top-level commas only', () => {
    expect(splitTop("1, f(2, 3), 'a,b'")).toEqual(['1', 'f(2, 3)', "'a,b'"])
  })
  it('a plain script keeps the translator; variables, control flow and routines need the interpreter', () => {
    expect(needsInterpreter('SELECT * FROM t WHERE a = 1\nINSERT INTO t VALUES (1)')).toBe(false)
    expect(needsInterpreter("SELECT '@x', [@y] FROM t -- DECLARE")).toBe(false)
    expect(needsInterpreter('SELECT @@IDENTITY')).toBe(false)
    for (const s of ['DECLARE @x int', 'SELECT @x', 'IF 1 = 1 SELECT 1', "PRINT 'hi'", 'EXEC p', 'CREATE PROCEDURE p AS SELECT 1', 'BEGIN TRY SELECT 1 END TRY BEGIN CATCH END CATCH', 'SELECT @@ROWCOUNT'])
      expect(needsInterpreter(s), s).toBe(true)
  })
})

describe('stage C: triggers and cursors', () => {
  it('reads a trigger header: table, timing, events', () => {
    const r = parseRoutine('CREATE OR ALTER TRIGGER dbo.trg_x ON dbo.Orders AFTER INSERT, UPDATE AS\nBEGIN\nSET NOCOUNT ON\nIF NOT UPDATE(Qty) RETURN\nPRINT 1\nEND')
    expect(r.trigger).toEqual({ table: 'dbo.Orders', timing: 'after', events: ['INSERT', 'UPDATE'] })
    expect(kinds(r.body)).toEqual(['block'])
    const body = (r.body[0] as Extract<Node, { k: 'block' }>).body
    expect(kinds(body)).toEqual(['option', 'if', 'print'])
    expect(parseRoutine('CREATE TRIGGER t ON [Order Lines] FOR DELETE AS SELECT 1').trigger).toEqual({ table: '[Order Lines]', timing: 'after', events: ['DELETE'] })
    expect(parseRoutine('CREATE TRIGGER t ON x INSTEAD OF DELETE AS SELECT 1').trigger?.timing).toBe('instead')
    expect(() => parseRoutine('CREATE TRIGGER t ON DATABASE FOR CREATE_TABLE AS SELECT 1')).toThrow(/DDL trigger/)
  })
  it('IF UPDATE(a) OR UPDATE(b) is one condition; IF UPDATE(a) UPDATE t … is a condition and a statement', () => {
    let [n] = one('IF UPDATE(a) OR UPDATE(b) PRINT 1') as Extract<Node, { k: 'if' }>[]
    expect(n.cond).toBe('UPDATE(a) OR UPDATE(b)')
    ;[n] = one('IF UPDATE(a) UPDATE t SET b = 1') as Extract<Node, { k: 'if' }>[]
    expect(n.cond).toBe('UPDATE(a)')
    expect(n.then).toMatchObject({ k: 'sql', text: 'UPDATE t SET b = 1' })
    ;[n] = one('IF UPDATE(a) SET @x = 1') as Extract<Node, { k: 'if' }>[]
    expect(n.then).toMatchObject({ k: 'set' })
  })
  it('ENABLE / DISABLE TRIGGER, and the ALTER TABLE form', () => {
    expect(one('DISABLE TRIGGER trg_a, trg_b ON dbo.Orders')[0]).toMatchObject({ k: 'triggerState', enable: false, names: ['trg_a', 'trg_b'], all: false, table: 'dbo.Orders' })
    expect(one('ALTER TABLE Orders ENABLE TRIGGER ALL')[0]).toMatchObject({ k: 'triggerState', enable: true, all: true, table: 'Orders' })
    expect(one('DISABLE TRIGGER ALL ON DATABASE')[0]).toMatchObject({ k: 'refused', reason: 'ddl trigger' })
    expect(kinds(one('ALTER TABLE t ADD c int'))).toEqual(['sql'])
  })
  it('a cursor loop without semicolons', () => {
    const body = one(`DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT id, name FROM t ORDER BY id
DECLARE @id int, @name nvarchar(20)
OPEN c
FETCH NEXT FROM c INTO @id, @name
WHILE @@FETCH_STATUS = 0
BEGIN
  EXEC p @id
  FETCH NEXT FROM c INTO @id, @name
END
CLOSE c
DEALLOCATE c`)
    expect(kinds(body)).toEqual(['cursor', 'declare', 'cursorOp', 'fetch', 'while', 'cursorOp', 'cursorOp'])
    expect(body[0]).toMatchObject({ name: 'c', select: 'SELECT id, name FROM t ORDER BY id', local: true, static: true })
    expect(body[3]).toMatchObject({ direction: 'NEXT', name: 'c', into: ['@id', '@name'] })
    const loop = (body[4] as Extract<Node, { k: 'while' }>).body as Extract<Node, { k: 'block' }>
    expect(loop.body[0]).toMatchObject({ k: 'exec', args: [{ expr: '@id' }] })
  })
  it('updatable and scroll cursors are refused; open / close as column names stay columns', () => {
    expect(one('DECLARE c CURSOR FOR SELECT a FROM t FOR UPDATE OF a')[0]).toMatchObject({ k: 'refused', reason: 'updatable cursor' })
    expect(one('DECLARE c SCROLL CURSOR FOR SELECT a FROM t')[0]).toMatchObject({ k: 'refused', reason: 'scroll cursor' })
    expect(one('DECLARE c CURSOR FOR SELECT a FROM t FOR READ ONLY')[0]).toMatchObject({ k: 'cursor', select: 'SELECT a FROM t' })
    expect(kinds(one('SELECT [date], open, close FROM prices ORDER BY close'))).toEqual(['sql'])
    expect(kinds(one('SELECT a FROM t ORDER BY a OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY'))).toEqual(['sql'])
  })
})

describe('SET NOCOUNT ON before a DML statement', () => {
  it('ends at ON: the DELETE after it is a statement of its own (not ON DELETE of a key)', () => {
    expect(kinds(one('SET NOCOUNT ON\nDELETE FROM t WHERE a = 1'))).toEqual(['option', 'sql'])
    expect(kinds(one('SET NOCOUNT ON\nINSERT INTO t VALUES (1)'))).toEqual(['option', 'sql'])
    expect(kinds(one('CREATE TABLE c (a int REFERENCES p (a) ON DELETE CASCADE ON UPDATE NO ACTION)'))).toEqual(['sql'])
  })
})
