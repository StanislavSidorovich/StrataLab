// SQL Server takes no alias after the table of a DELETE / UPDATE; DuckDB does. The expected answer of every form here
// is what SQL Server 2025 said (temp tables in tempdb): its error, or how many rows the statement changed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { aliasError, parseScript } from '../src/core/tsqlScript'
import { openExamDb, type ExamDb } from './helpers/examDb'

const REFUSED: [string, number, string, number?][] = [
  ['DELETE FROM t a WHERE a.id = 1', 102, "'a'"],
  ['DELETE t a WHERE a.id = 1', 102, "'a'"],
  ['DELETE FROM t a', 102, "'a'"],
  ['DELETE FROM t AS a WHERE a.id = 1', 156, "the keyword 'AS'"],
  ['DELETE t AS a WHERE a.id = 1', 156, "the keyword 'AS'"],
  ['DELETE FROM t [a] WHERE id = 1', 102, "'a'"],
  ['DELETE FROM t "a" WHERE id = 1', 102, "'a'"],
  ['DELETE FROM [t] a WHERE id = 1', 102, "'a'"],
  ['DELETE FROM "t" a WHERE id = 1', 102, "'a'"],
  ['DELETE FROM dbo.t a WHERE id = 1', 102, "'a'"],
  ['DELETE\n-- note\nFROM\nt /* c */\na\nWHERE a.id = 1', 102, "'a'", 5],
  ['DELETE FROM t a JOIN j x ON x.id = a.id', 102, "'a'"],
  ['DELETE FROM t WITH (ROWLOCK) a WHERE id = 1', 102, "'a'"],
  ['DELETE FROM t a WITH (ROWLOCK) WHERE id = 1', 102, "'a'"],
  ['DELETE TOP (1) FROM t a WHERE id = 1', 102, "'a'"],
  ['DELETE FROM t a OUTPUT deleted.id WHERE id = 1', 102, "'a'"],
  ['UPDATE t a SET n = 0 WHERE a.id = 1', 102, "'a'"],
  ['UPDATE t AS a SET n = 0 WHERE a.id = 1', 156, "the keyword 'AS'"],
  ['UPDATE t [a] SET n = 0', 102, "'a'"],
  ['UPDATE dbo.t a SET n = 0', 102, "'a'"],
  ['UPDATE t WITH (ROWLOCK) a SET n = 0', 102, "'a'"],
  ['UPDATE t a WITH (ROWLOCK) SET n = 0', 102, "'a'"],
  ['UPDATE TOP (1) t a SET n = 0', 102, "'a'"],
  ['UPDATE\nt\n-- c\na\nSET n = 0', 102, "'a'", 4],
]

// rows changed: SQL Server's count
const ACCEPTED: [string, number][] = [
  ['DELETE t WHERE id = 1', 1],
  ['DELETE FROM t WHERE id = 1', 1],
  ['DELETE a FROM t a WHERE a.id = 1', 1],
  ['DELETE a FROM t AS a JOIN j ON j.id = a.id', 1],
  ['DELETE FROM t FROM t a JOIN j ON j.id = a.id', 1],
  ['DELETE t FROM t a JOIN j ON j.id = a.id', 1],
  ['DELETE FROM dbo.t FROM dbo.t AS a INNER JOIN j ON j.id = a.id', 1],
  ['DELETE FROM t\n-- note\nFROM t a JOIN j ON j.id = a.id', 1],
  ['DELETE FROM t FROM t a LEFT JOIN j ON j.id = a.id WHERE j.id IS NULL', 1],
  ['UPDATE t SET n = 0 FROM t a JOIN j ON j.id = a.id', 1],
  ['UPDATE t SET n = 0 FROM t a, j WHERE j.id = a.id', 1],
  ['DELETE TOP (1) FROM t', 1],
  ['DELETE FROM t OUTPUT deleted.id WHERE id = 1', 1],
  ['DELETE FROM t WITH (ROWLOCK) WHERE id = 1', 1],
  ['DELETE [t] WHERE id = 1', 1],
  ['DELETE FROM "t" WHERE id = 1', 1],
  ['DELETE FROM dbo.t WHERE id = 1', 1],
  ['DELETE\n-- note\nFROM /* c */ t\nWHERE id = 1', 1],
  ['UPDATE a SET n = 0 FROM t a WHERE a.id = 1', 1],
  ['UPDATE a SET a.n = j.id FROM t AS a JOIN j ON j.id = a.id', 1],
  ['UPDATE t SET n = 0 WHERE id = 1', 1],
  ['UPDATE t WITH (ROWLOCK) SET n = 0', 2],
  ['UPDATE [t] SET n = 0', 2],
]

describe('aliasError', () => {
  it.each(REFUSED)('%j is refused as SQL Server does', (sql, number, near, line = 1) => {
    const e = aliasError(sql)!
    expect(e).toMatchObject({ number, line })
    expect(e.message).toContain(`Incorrect syntax near ${near}.`)
    expect(() => parseScript(sql)).toThrow(`Incorrect syntax near ${near}.`)
  })

  it('names the form SQL Server takes', () => {
    expect(aliasError('DELETE FROM dbo.Booking b WHERE b.id = 1')!.message).toContain('DELETE b FROM dbo.Booking b WHERE …')
    expect(aliasError('update T a set x = 1')!.message).toContain('UPDATE a SET … FROM T a')
  })

  it.each(ACCEPTED)('%j passes', (sql) => expect(aliasError(sql)).toBeNull())

  it.each([
    'CREATE TRIGGER x ON t AFTER DELETE AS PRINT 1',
    'CREATE TRIGGER x ON t FOR UPDATE, DELETE NOT FOR REPLICATION AS SELECT 1',
    'CREATE TRIGGER x ON t INSTEAD OF DELETE AS IF UPDATE(n) PRINT 1',
    'CREATE TABLE c (p INT REFERENCES t ON DELETE NO ACTION ON UPDATE CASCADE)',
    'ALTER TABLE c ADD FOREIGN KEY (p) REFERENCES t ON DELETE SET NULL',
    'MERGE t USING j ON j.id = t.id WHEN MATCHED THEN UPDATE SET n = 1 WHEN NOT MATCHED BY SOURCE THEN DELETE;',
    'UPDATE STATISTICS dbo.t ix',
    'GRANT DELETE, UPDATE ON t TO reader',
    'DECLARE c CURSOR FOR SELECT n FROM t FOR UPDATE OF n',
    'DELETE FROM t\nDISABLE TRIGGER x ON t',
    'DELETE t\nOUTPUT deleted.id',
    'DELETE FROM t\nfinished: PRINT 1',
    'DELETE FROM @rows\nUPDATE #t SET n = 1',
    "PRINT 'DELETE FROM t a' -- DELETE FROM t a",
  ])('%j is not an alias', (sql) => expect(aliasError(sql)).toBeNull())
})

describe('in a run', () => {
  let db: ExamDb
  const reset = () => db.run('DROP TABLE IF EXISTS t\nDROP TABLE IF EXISTS j\nCREATE TABLE t (id INT, n INT)\nCREATE TABLE j (id INT)\nINSERT INTO t VALUES (1, 5), (2, 6)\nINSERT INTO j VALUES (1)')
  const state = () => db.rows('SELECT id, n FROM t ORDER BY id').map((r) => `${r.id}:${r.n}`)
  const attempt = async (sql: string) => {
    try {
      const r = await db.run(sql)
      return [...r.messages, ...(r.output ?? []).map((m) => m.text)].join('\n')
    } catch (e) {
      return String(e instanceof Error ? e.message : e)
    }
  }
  beforeAll(async () => {
    db = await openExamDb()
  }, 120_000)
  afterAll(() => db.restore())

  it('refuses every alias form and changes nothing', async () => {
    await reset()
    for (const [sql, , near] of REFUSED) {
      expect(await attempt(sql), sql).toContain(`Incorrect syntax near ${near}.`)
      expect(state(), sql).toEqual(['1:5', '2:6'])
    }
  }, 60_000)

  it.each(ACCEPTED.filter(([s]) => !/TOP|OUTPUT/.test(s)))('%j changes %i rows', async (sql, changed) => {
    await reset()
    expect(await attempt(sql), sql).not.toMatch(/error|Incorrect/i)
    const now = state()
    expect(/^DELETE/.test(sql) ? 2 - now.length : now.filter((r) => !['1:5', '2:6'].includes(r)).length).toBe(changed)
  })

  it.each(['DELETE FROM t FROM t a JOIN t b ON a.id = b.id', 'UPDATE t SET n = 0 FROM t a JOIN t b ON a.id = b.id'])('%j is ambiguous, as in SQL Server', async (sql) => {
    await reset()
    expect(await attempt(sql)).toContain("The table 't' is ambiguous")
    expect(state()).toEqual(['1:5', '2:6'])
  })

  // Valid T-SQL Lab does not run: it says so, never that the alias is wrong, and changes nothing.
  it.each(ACCEPTED.filter(([s]) => /TOP|OUTPUT/.test(s)))('%j is not run by Lab', async (sql) => {
    await reset()
    expect(await attempt(sql)).toMatch(/TOP \(n\) is not translated|could not be read as T-SQL/)
    expect(state()).toEqual(['1:5', '2:6'])
  })

  it('refuses the alias inside a trigger when the trigger is made', async () => {
    await reset()
    const out = await attempt('CREATE TRIGGER trg ON j AFTER INSERT AS\nBEGIN\n  DELETE FROM t a WHERE a.id IN (SELECT id FROM inserted)\nEND')
    expect(out).toContain("Msg 102, Level 15, State 1, Line 3\nIncorrect syntax near 'a'.")
    await db.run('INSERT INTO j VALUES (2)')
    expect(state()).toEqual(['1:5', '2:6'])
  })
})
