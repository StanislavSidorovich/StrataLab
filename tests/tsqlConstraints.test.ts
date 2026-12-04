// Constraints as the DBMS course (SQL Server) writes them: money, UNIQUE / CHECK / FOREIGN KEY / DEFAULT added and
// dropped with ALTER TABLE, a filtered unique index, ON DELETE CASCADE. Code shaped like the course's slides (the
// festivals database), made up for this test. Each script goes through the real translator and foldKeys, then runs
// in DuckDB-WASM the way the T-SQL tab runs it: no raw DuckDB error where Lab can do what SQL Server does, a note
// where it can't.
import { beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../src/dialects/tsql'
import { foldKeys, runOrder } from '../src/core/pdScript'
import { constraintHint, sqlServerError } from '../src/core/dialect'
import { FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, fkCommentSql, fkContext, readFkComment, type CommentRow, type ConstraintRow } from '../src/core/fkActions'
import { voteOptions, warmOptions, type VoteQuestion, type WarmQuestion } from '../src/core/lesson'

const require = createRequire(import.meta.url)
let py: PyodideInterface
type Duck = { query: (sql: string) => { toArray: () => { toJSON: () => Record<string, unknown> }[] } }
let duck: Duck

function translate(script: string): TranslatedStatement[] {
  py.globals.set('_script', script)
  return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script))')))
}
const rows = (sql: string) => duck.query(sql).toArray().map((r) => r.toJSON())
const allNotes = (st: TranslatedStatement[]) => st.flatMap((s) => s.notes).join('\n')

/** Runs a script as the T-SQL tab does; the error of each statement that failed (none expected unless listed). */
function run(script: string): { statements: TranslatedStatement[]; errors: string[] } {
  const statements = translate(script)
  expect(statements.filter((s) => s.error).map((s) => s.error)).toEqual([])
  const errors: string[] = []
  for (const sql of runOrder(statements)) {
    try {
      duck.query(sql)
    } catch (e) {
      errors.push(`${sql.split('\n')[0]} → ${String(e).split('\n')[0]}`)
    }
  }
  return { statements, errors }
}
const crlf = (lines: string[]) => lines.join('\r\n')

beforeAll(async () => {
  py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  duck = db.connect()
}, 60_000)

const one = (sql: string) => translate(sql)[0]

describe('T-SQL constraints, statement by statement', () => {
  it('money and smallmoney become DECIMAL, also in CAST and CONVERT', () => {
    expect(one('create table T (PRICE money not null, FEE smallmoney)').target).toBe('CREATE TABLE T (PRICE DECIMAL(19, 4) NOT NULL, FEE DECIMAL(10, 4))')
    expect(one('SELECT CAST(x AS money), CONVERT(smallmoney, y) FROM t').target).toBe('SELECT CAST(x AS DECIMAL(19, 4)), TRY_CAST(y AS DECIMAL(10, 4)) FROM t')
    expect(one('SELECT CAST(x AS money) FROM t').notes[0]).toMatch(/^money becomes DECIMAL\(19, 4\)/)
  })

  it('a unique index filtered on its own column becomes a plain unique index; other filters are left out', () => {
    const plain = one('CREATE UNIQUE INDEX UQ_CITIES_CITY\nON CITIES (CITY)\nWHERE CITY IS NOT NULL')
    expect(plain.target?.replace(/\s+/g, ' ')).toBe('CREATE UNIQUE INDEX UQ_CITIES_CITY ON CITIES(CITY)')
    expect(plain.notes[0]).toMatch(/already accepts any number of NULLs/)
    const other = one('CREATE INDEX IX ON CONCERTS (DURATION DESC, IDSTAGE) WHERE DURATION > 60')
    expect(other).toMatchObject({ target: '', error: null })
    expect(other.notes[0]).toMatch(/^Not run: DuckDB has no filtered/)
    expect(one('CREATE INDEX IX ON T (A DESC, B)').target).toBe('CREATE INDEX IX ON T(A DESC, B)')
  })

  it('drops the referential action and keeps the key, inline and table-level, ON DELETE and ON UPDATE together', () => {
    const t = one('create table E (ID int primary key, F int references FESTIVALS (IDFESTIVAL) on delete cascade, G int null, constraint FK_G foreign key (G) references X (ID) on delete set null on update cascade)')
    expect(t.target).toBe('CREATE TABLE E (ID INT PRIMARY KEY, F INT REFERENCES FESTIVALS (IDFESTIVAL), G INT NULL, CONSTRAINT FK_G FOREIGN KEY (G) REFERENCES X (ID))')
    expect(t.notes).toHaveLength(3)
    expect(t.notes[0]).toMatch(/^ON DELETE CASCADE: DuckDB has no referential actions, so the foreign key itself is NO ACTION and Lab carries the action out.*deleting a FESTIVALS row will delete/)
    expect(t.notes[0]).toMatch(/inside BEGIN TRAN … COMMIT, the DELETE of a row that is still referred to is rejected/)
    expect(t.notes[1]).toMatch(/^ON DELETE SET NULL: .*set the key to NULL/)
    expect(t.notes[2]).toMatch(/^ON UPDATE CASCADE/)
  })

  it('notes UNIQUE on a column that allows NULL', () => {
    expect(one('create table U (A int unique, B int not null unique, C int, constraint UQ_C unique (C))').notes).toEqual([
      expect.stringMatching(/^UNIQUE on A, C, which allows NULL: SQL Server accepts only one NULL/),
    ])
    expect(one('create table U (A int not null, constraint UQ_A unique (A))').notes).toEqual([])
  })

  it('answers what DuckDB cannot switch: NOCHECK CONSTRAINT, WITH NOCHECK, DEFAULT … FOR, DROP CONSTRAINT', () => {
    const toggle = one('ALTER TABLE ARTISTS NOCHECK CONSTRAINT CK_ARTISTS_PEOPLE')
    expect(toggle).toMatchObject({ target: '', error: null })
    expect(toggle.notes[0]).toMatch(/always on/)
    const nocheck = one('ALTER TABLE ARTISTS WITH NOCHECK ADD CONSTRAINT CK_A CHECK (N > 0)')
    expect(nocheck.notes[0]).toMatch(/^WITH NOCHECK left out/)
    expect(one('ALTER TABLE CONCERTS\nADD CONSTRAINT DF_CONCERTS_DURATION\nDEFAULT 70 FOR DURATION;').target).toBe('ALTER TABLE CONCERTS ALTER COLUMN DURATION SET DEFAULT 70')
    expect(one('ALTER TABLE dbo.CITIES DROP CONSTRAINT UQ_CITIES_CITY').target).toBe('DROP INDEX IF EXISTS UQ_CITIES_CITY')
    expect(one('ALTER TABLE music_festivals.CITIES DROP CONSTRAINT UQ_CITIES_CITY').target).toBe('DROP INDEX IF EXISTS music_festivals.UQ_CITIES_CITY')
    // An unnamed CHECK reads (sqlglot only takes it with a name: Lab lends one and takes it back) and is folded.
    const unnamed = translate('CREATE TABLE ARTISTS (N INT)\nALTER TABLE ARTISTS ADD CHECK (N > 0)')
    expect(unnamed[0].target).toBe('CREATE TABLE ARTISTS (\n   N INT,\n   CHECK (N > 0)\n)')
    expect(unnamed[1].target).toBe('')
  })
})

describe('class 11 and 12 extras: user-defined types, sysname, AVG, TRUNCATE', () => {
  it('CREATE TYPE … FROM, sysname and SUSER_SNAME() run; the notes say what differs', () => {
    duck.query('CREATE SCHEMA IF NOT EXISTS five; USE five')
    const { statements, errors } = run(
      crlf([
        'CREATE TYPE PEOPLE_COUNT FROM smallint NOT NULL;',
        'CREATE TYPE SHORT_NAME FROM varchar(50) NOT NULL;',
        'CREATE TABLE BANDS (',
        '   IDBAND  int IDENTITY PRIMARY KEY,',
        '   NAME    SHORT_NAME,',
        '   MEMBERS PEOPLE_COUNT',
        ');',
        'CREATE TABLE LOG (WHO sysname DEFAULT SUSER_SNAME(), WHAT varchar(20));',
        "INSERT INTO BANDS (NAME, MEMBERS) VALUES ('Capitão Fausto', 5), ('Luísa Sobral', 1);",
        "INSERT INTO LOG (WHAT) VALUES ('insert');",
        'go',
      ]),
    )
    expect(errors).toEqual([])
    expect(statements[0]).toMatchObject({ target: 'CREATE TYPE PEOPLE_COUNT AS SMALLINT' })
    expect(statements[0].notes[0]).toMatch(/^NOT NULL left out: in DuckDB a type has no nullability/)
    expect(allNotes(statements)).toMatch(/sysname becomes VARCHAR[\s\S]*SUSER_SNAME\(\) \/ SYSTEM_USER become current_user/)
    expect(rows('SELECT MEMBERS FROM BANDS ORDER BY 1')).toEqual([{ MEMBERS: 1 }, { MEMBERS: 5 }])
    expect(rows('SELECT WHO FROM LOG')).toEqual([{ WHO: 'duckdb' }])
    // The note is right: the type does not keep NULL out.
    duck.query('INSERT INTO BANDS (NAME, MEMBERS) VALUES (NULL, NULL)')
  })

  it('AVG of a plain column and TRUNCATE get a one-line note', () => {
    expect(one('SELECT AVG(DURATION) FROM CONCERTS').notes).toEqual([expect.stringMatching(/^AVG\(DURATION\): if DURATION is an integer column, SQL Server returns an integer/)])
    expect(one('SELECT AVG(DURATION * 1.0) FROM CONCERTS').notes).toEqual([])
    expect(one('TRUNCATE TABLE CONCERTS').notes[0]).toMatch(/does not start again at 1/)
    duck.query('USE memory.main')
  })
})

const FESTIVALS = [
  'create table FESTIVALS (IDFESTIVAL numeric identity, NAME varchar(50) not null, constraint PK_FESTIVALS primary key nonclustered (IDFESTIVAL))',
  'go',
  'create table EDITIONS (IDEDITION numeric identity, IDFESTIVAL numeric not null, STARTDATE date not null, ENDDATE date not null, constraint PK_EDITIONS primary key (IDEDITION))',
  'go',
  'create table ARTISTS (IDARTIST numeric identity, NAME varchar(50) not null, NUMBERPEOPLEONSTAGE smallint not null, constraint PK_ARTISTS primary key nonclustered (IDARTIST))',
  'go',
  'create table CONCERTS (IDCONCERT numeric identity, IDEDITION numeric not null, IDMAINARTIST numeric not null, IDINVITEDARTIST numeric null, DURATION int null, constraint PK_CONCERTS primary key (IDCONCERT))',
  'go',
  'create table CITIES (IDCITY numeric identity, IDCOUNTRY numeric not null, CITY varchar(50) null, constraint PK_CITIES primary key (IDCITY))',
  'go',
  'alter table CONCERTS',
  '   add constraint FK_CONCERTS_WHEN foreign key (IDEDITION)',
  '      references EDITIONS (IDEDITION)',
  'go',
]

describe('a course script, tables and ALTERs in one go', () => {
  it('folds CHECK, UNIQUE and FOREIGN KEY ALTERs into CREATE TABLE, in any order, several per table', () => {
    duck.query('CREATE SCHEMA IF NOT EXISTS one; USE one')
    const { statements, errors } = run(
      crlf([
        // ALTER before the CREATE TABLE it is about: still folded.
        'ALTER TABLE TICKETS ADD CONSTRAINT CK_TICKETS_PRICE CHECK (PRICE >= 0)',
        'go',
        ...FESTIVALS,
        'create table TICKETS (',
        '   IDTICKET  int identity primary key,',
        '   IDEDITION numeric not null',
        '      references EDITIONS (IDEDITION) on delete cascade,',
        "   TICKET_TP varchar(10) null",
        "      constraint CK_TICKETS_TYPE check (TICKET_TP is null or TICKET_TP in ('DAY', 'WEEKEND', 'VIP')),",
        '   PRICE     money not null',
        ')',
        'go',
        'ALTER TABLE FESTIVALS ADD CONSTRAINT UQ_FESTIVALS_NAME UNIQUE (NAME);',
        'ALTER TABLE ARTISTS ADD CONSTRAINT CK_ARTISTS_PEOPLE CHECK (NUMBERPEOPLEONSTAGE > 0);',
        'ALTER TABLE EDITIONS ADD CONSTRAINT CK_EDITIONS_DATES CHECK (ENDDATE >= STARTDATE);',
        'ALTER TABLE EDITIONS ADD CONSTRAINT FK_EDITIONS_FESTIVAL FOREIGN KEY (IDFESTIVAL) REFERENCES FESTIVALS (IDFESTIVAL) ON UPDATE CASCADE ON DELETE CASCADE;',
        'ALTER TABLE CONCERTS ADD CONSTRAINT CK_CONCERTS_GUEST CHECK (IDINVITEDARTIST <> IDMAINARTIST), CONSTRAINT CK_CONCERTS_LONG CHECK (DURATION < 600);',
        'ALTER TABLE CONCERTS ADD CONSTRAINT DF_CONCERTS_DURATION DEFAULT 70 FOR DURATION;',
        'ALTER TABLE CITIES ADD CONSTRAINT UQ_CITIES_CITY UNIQUE (CITY);',
        // A CHECK on a column the table does not have: SQL Server refuses this ALTER, the rest still runs.
        'ALTER TABLE ARTISTS ADD CONSTRAINT CK_ARTISTS_AGE CHECK (AGE > 0);',
        "INSERT INTO FESTIVALS (NAME) VALUES ('Bons Sons'), ('Rock in Rio');",
        "INSERT INTO EDITIONS (IDFESTIVAL, STARTDATE, ENDDATE) VALUES (1, '2023-08-11', '2023-08-14'), (2, '2024-06-15', '2024-06-23');",
        "INSERT INTO ARTISTS (NAME, NUMBERPEOPLEONSTAGE) VALUES ('Capitão Fausto', 5), ('Luísa Sobral', 1);",
        'INSERT INTO CONCERTS (IDEDITION, IDMAINARTIST) VALUES (2, 1), (2, 2), (2, 1);',
        'INSERT INTO TICKETS (IDEDITION, TICKET_TP, PRICE) VALUES (1, \'DAY\', 35.50);',
        '',
      ]),
    )
    expect(errors).toEqual([])
    const notes = allNotes(statements)
    expect(notes).toMatch(/part of CREATE TABLE FESTIVALS/)
    expect(notes).toMatch(/Not run: AGE is not a column of ARTISTS/)
    expect(notes).toMatch(/UNIQUE on CITY, which allows NULL/)
    expect(notes).toMatch(/ON DELETE CASCADE: DuckDB has no referential actions/)
    expect(rows('SELECT DURATION FROM CONCERTS')).toEqual([{ DURATION: 70 }, { DURATION: 70 }, { DURATION: 70 }])
    const constraints = rows("SELECT table_name, constraint_type FROM duckdb_constraints() WHERE schema_name = 'one' AND constraint_type IN ('CHECK', 'UNIQUE', 'FOREIGN KEY') ORDER BY ALL")
    expect(constraints).toEqual(
      [
        ['CITIES', 'UNIQUE'],
        ['CONCERTS', 'CHECK'],
        ['CONCERTS', 'CHECK'],
        ['CONCERTS', 'FOREIGN KEY'],
        ['EDITIONS', 'CHECK'],
        ['EDITIONS', 'FOREIGN KEY'],
        ['FESTIVALS', 'UNIQUE'],
        ['TICKETS', 'CHECK'],
        ['TICKETS', 'CHECK'],
        ['TICKETS', 'FOREIGN KEY'],
        ['ARTISTS', 'CHECK'],
      ]
        .map(([table_name, constraint_type]) => ({ table_name, constraint_type }))
        .sort((a, b) => (a.table_name + a.constraint_type).localeCompare(b.table_name + b.constraint_type)),
    )
    // The rules hold: each of these is rejected as in SQL Server.
    for (const bad of [
      "INSERT INTO FESTIVALS (NAME) VALUES ('Bons Sons')",
      "INSERT INTO ARTISTS (NAME, NUMBERPEOPLEONSTAGE) VALUES ('Nobody', 0)",
      "INSERT INTO EDITIONS (IDFESTIVAL, STARTDATE, ENDDATE) VALUES (1, '2024-01-02', '2024-01-01')",
      'INSERT INTO CONCERTS (IDEDITION, IDMAINARTIST, IDINVITEDARTIST) VALUES (1, 2, 2)',
      'INSERT INTO CONCERTS (IDEDITION, IDMAINARTIST) VALUES (9, 1)',
      "INSERT INTO TICKETS (IDEDITION, TICKET_TP, PRICE) VALUES (1, 'BACKSTAGE', 10)",
      "INSERT INTO TICKETS (IDEDITION, TICKET_TP, PRICE) VALUES (1, 'DAY', -1)",
    ])
      expect(() => duck.query(bad), bad).toThrow(/Constraint Error/)
    // A CHECK only rejects FALSE: NULL <> 7 is UNKNOWN and passes (the slide's "concert without a guest").
    duck.query('INSERT INTO CONCERTS (IDEDITION, IDMAINARTIST, IDINVITEDARTIST) VALUES (1, 2, NULL)')
    duck.query('USE memory.main')
  })
})

describe('the class flow: ALTERs on tables loaded before', () => {
  beforeAll(() => {
    duck.query('CREATE SCHEMA IF NOT EXISTS two; USE two')
    const { errors } = run(crlf([...FESTIVALS, "INSERT INTO FESTIVALS (NAME) VALUES ('Bons Sons'), ('Rock in Rio'), ('Bons Sons')", 'go', '']))
    expect(errors).toEqual([])
  })

  it('UNIQUE becomes a unique index: duplicates in the table make it fail, as in SQL Server', () => {
    const r = run('ALTER TABLE FESTIVALS ADD CONSTRAINT UQ_FESTIVALS_NAME UNIQUE (NAME);')
    expect(r.statements[0].target).toBe('CREATE UNIQUE INDEX UQ_FESTIVALS_NAME ON FESTIVALS (NAME)')
    expect(r.statements[0].notes[0]).toMatch(/already exists and DuckDB adds no constraint to an existing table/)
    expect(r.errors).toEqual([expect.stringMatching(/Data contains duplicates/)])
    duck.query('DELETE FROM FESTIVALS WHERE IDFESTIVAL = 3')
    expect(run('ALTER TABLE FESTIVALS ADD CONSTRAINT UQ_FESTIVALS_NAME UNIQUE (NAME);').errors).toEqual([])
    expect(() => duck.query("INSERT INTO FESTIVALS (NAME) VALUES ('Bons Sons')")).toThrow(/Constraint Error/)
  })

  it('two cities without a name, DROP CONSTRAINT, then the filtered index', () => {
    const r = run(
      crlf([
        'ALTER TABLE CITIES',
        'ADD CONSTRAINT UQ_CITIES_CITY UNIQUE (CITY);',
        'INSERT INTO CITIES (IDCOUNTRY, CITY)',
        'VALUES (1, NULL);   -- accepted',
        'INSERT INTO CITIES (IDCOUNTRY, CITY)',
        'VALUES (1, NULL);   -- ?',
        'ALTER TABLE CITIES DROP CONSTRAINT UQ_CITIES_CITY;',
        'CREATE UNIQUE INDEX UQ_CITIES_CITY',
        'ON CITIES (CITY)',
        'WHERE CITY IS NOT NULL;',
        "INSERT INTO CITIES (IDCOUNTRY, CITY) VALUES (1, 'Lisboa');",
      ]),
    )
    expect(r.errors).toEqual([])
    expect(allNotes(r.statements)).toMatch(/Unlike SQL Server, any number of NULLs pass/)
    expect(rows('SELECT count(*)::INT AS n FROM CITIES WHERE CITY IS NULL')).toEqual([{ n: 2 }])
    expect(() => duck.query("INSERT INTO CITIES (IDCOUNTRY, CITY) VALUES (1, 'Lisboa')")).toThrow(/Constraint Error/)
  })

  it('CHECK and FOREIGN KEY on an existing table: a note, nothing that fails', () => {
    const r = run(
      crlf([
        'ALTER TABLE ARTISTS ADD CONSTRAINT',
        'CK_ARTISTS_PEOPLE',
        'CHECK (NUMBERPEOPLEONSTAGE > 0);',
        'ALTER TABLE CONCERTS WITH NOCHECK ADD CONSTRAINT CK_CONCERTS_GUEST CHECK (IDINVITEDARTIST <> IDMAINARTIST);',
        'ALTER TABLE EDITIONS',
        'ADD CONSTRAINT FK_EDITIONS_FESTIVAL',
        'FOREIGN KEY (IDFESTIVAL)',
        'REFERENCES FESTIVALS (IDFESTIVAL)',
        'ON UPDATE CASCADE',
        'ON DELETE CASCADE;',
        'ALTER TABLE CONCERTS',
        'ADD CONSTRAINT DF_CONCERTS_DURATION',
        'DEFAULT 70 FOR DURATION;',
        'ALTER TABLE CONCERTS NOCHECK CONSTRAINT ALL;',
      ]),
    )
    expect(r.errors).toEqual([])
    const [check, guest, fk, df, all] = r.statements
    expect(check).toMatchObject({ target: '' })
    expect(check.notes[0]).toMatch(/^Not run: ARTISTS already exists.*SELECT \* FROM ARTISTS WHERE NOT \(NUMBERPEOPLEONSTAGE > 0\)/)
    expect(guest.notes[0]).toMatch(/^WITH NOCHECK left out/)
    expect(fk.notes.join('\n')).toMatch(/ON DELETE CASCADE: DuckDB has no referential actions[\s\S]*Not run: EDITIONS already exists/)
    expect(df.target).toBe('ALTER TABLE CONCERTS ALTER COLUMN DURATION SET DEFAULT 70')
    expect(all).toMatchObject({ target: '' })
  })
})

describe('Rock in Rio: a cascade by hand', () => {
  it('outside the T-SQL tab the parent DELETE is rejected; children first, each DELETE on its own, works', () => {
    duck.query('CREATE SCHEMA IF NOT EXISTS three; USE three')
    const { statements, errors } = run(
      crlf([
        'create table FESTIVALS (IDFESTIVAL int primary key, NAME varchar(50) not null)',
        'create table EDITIONS (IDEDITION int primary key, IDFESTIVAL int not null references FESTIVALS (IDFESTIVAL) on delete cascade)',
        'create table CONCERTS (IDCONCERT int primary key, IDEDITION int not null,',
        '   constraint FK_CONCERTS_WHEN foreign key (IDEDITION) references EDITIONS (IDEDITION) on delete cascade on update cascade)',
        'go',
        "insert into FESTIVALS values (1, 'Bons Sons'), (2, 'Rock in Rio')",
        'insert into EDITIONS values (3, 1), (4, 2)',
        'insert into CONCERTS values (10, 3), (13, 4), (14, 4), (15, 4)',
        'go',
      ]),
    )
    expect(errors).toEqual([])
    expect(allNotes(statements)).toMatch(/deleting a EDITIONS row will delete the rows that refer to it here as well: Lab runs those statements itself/)
    expect(run("DELETE FROM FESTIVALS WHERE NAME = 'Rock in Rio';").errors).toEqual([expect.stringMatching(/still referenced by a foreign key/)])
    const byHand = run(
      crlf([
        "DELETE FROM CONCERTS WHERE IDEDITION IN (SELECT IDEDITION FROM EDITIONS WHERE IDFESTIVAL = (SELECT IDFESTIVAL FROM FESTIVALS WHERE NAME = 'Rock in Rio'));",
        "DELETE FROM EDITIONS WHERE IDFESTIVAL = (SELECT IDFESTIVAL FROM FESTIVALS WHERE NAME = 'Rock in Rio');",
        "DELETE FROM FESTIVALS WHERE NAME = 'Rock in Rio';",
      ]),
    )
    expect(byHand.errors).toEqual([])
    expect(rows('SELECT (SELECT count(*) FROM FESTIVALS)::INT AS f, (SELECT count(*) FROM EDITIONS)::INT AS e, (SELECT count(*) FROM CONCERTS)::INT AS c')).toEqual([{ f: 1, e: 1, c: 1 }])
    duck.query('USE memory.main')
  })
})

describe('exercise 7a: the hacker', () => {
  it('runs as SQL Server would', () => {
    duck.query('CREATE SCHEMA IF NOT EXISTS four; USE four')
    const setup = run(
      crlf([
        'create table Users (uid int primary key, name varchar(30))',
        'create table Picture (pid int primary key, author int references Users (uid))',
        'create table Comment (uid int references Users (uid), pid int references Picture (pid), score int, txt varchar(100), primary key (uid, pid))',
        "insert into Users values (1, 'ana'), (2, 'rui'), (3, 'eva')",
        'insert into Picture values (10, 1), (11, 2), (12, 2)',
        "insert into Comment values (2, 10, 5, 'nice'), (3, 10, 4, 'ok'), (1, 11, 3, 'meh')",
        'go',
      ]),
    )
    expect(setup.errors).toEqual([])
    const hack = run(
      crlf([
        'insert into Comment(uid, pid, score, txt)',
        'select x.uid, y.pid, 0 as score,',
        "'worst picture I ever saw' as txt",
        'from Users x, Picture y',
        'where x.uid = y.author;',
        'update Picture',
        'set author = (select top 1 x.uid',
        'from Comment x',
        'where x.pid = Picture.pid',
        'order by x.score desc);',
      ]),
    )
    // The INSERT runs; the UPDATE meets DuckDB's foreign key limit (Comment refers to Picture), and the hint says so.
    expect(hack.errors).toEqual([expect.stringMatching(/^UPDATE Picture .*still referenced by a foreign key/)])
    expect(rows('SELECT count(*)::INT AS n FROM Comment WHERE score = 0')).toEqual([{ n: 3 }])
    expect(constraintHint(hack.errors[0], runOrder(hack.statements)[1])).toMatch(/^A DuckDB limit, not a rule/)
    expect(constraintHint('Constraint Error: Violates foreign key constraint because key "ID: 1" is still referenced by a foreign key in a different table.', "DELETE FROM FESTIVALS WHERE NAME = 'x'")).toMatch(/SQL Server rejects this DELETE too, unless/)
    // Without the foreign keys into Picture (as the hint says), the hack does what it does in SQL Server.
    duck.query('CREATE TABLE Comment2 AS SELECT * FROM Comment; DROP TABLE Comment; ALTER TABLE Comment2 RENAME TO Comment')
    expect(run(hack.statements[1].source).errors).toEqual([])
    expect(rows('SELECT pid, author FROM Picture ORDER BY pid')).toEqual([
      { pid: 10, author: 2 },
      { pid: 11, author: 1 },
      { pid: 12, author: 2 },
    ])
    duck.query('USE memory.main')
  })
})

// ---- Stage A (v0.88.0): what the T-SQL tab adds. tab() runs a script as runSql does there: the keys of the database
// (with the actions Lab kept in column comments) go to the translator, a failed statement does not stop the script
// (SSMS), and the keys the script made are kept afterwards.
function tab(script: string, opts: { inTransaction?: boolean } = {}) {
  const ctx = fkContext(rows(FK_CONSTRAINTS_SQL) as unknown as ConstraintRow[], rows(FK_COMMENTS_SQL) as unknown as CommentRow[])
  py.globals.set('_script', script)
  py.globals.set('_ctx', JSON.stringify({ ints: false, columns: {}, ...ctx, inTransaction: !!opts.inTransaction }))
  const statements: TranslatedStatement[] = foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_ctx)))')))
  const refused = statements.filter((st) => st.error).map((st) => String(st.error))
  const messages: string[] = []
  if (!refused.length) {
    for (const sql of runOrder(statements)) {
      try {
        duck.query(sql)
      } catch (e) {
        messages.push(sqlServerError(String(e), sql) ?? String(e).split('\n')[0])
      }
    }
    for (const c of fkCommentSql(statements)) duck.query(c)
  }
  return { statements, refused, messages, notes: allNotes(statements) }
}
const count = (t: string) => Number(rows(`SELECT count(*)::INT AS n FROM ${t}`)[0].n)
const festivals = () => ({ f: count('FESTIVALS'), e: count('EDITIONS'), c: count('CONCERTS'), t: count('TICKETS'), tNull: count('TICKETS WHERE IDEDITION IS NULL') })

const SCHEMA = [
  'DROP TABLE IF EXISTS REVIEWS; DROP TABLE IF EXISTS TICKETS; DROP TABLE IF EXISTS CONCERTS; DROP TABLE IF EXISTS EDITIONS; DROP TABLE IF EXISTS FESTIVALS;',
  'create table FESTIVALS (IDFESTIVAL int identity(1,1) primary key, NAME nvarchar(50) not null)',
  'create table EDITIONS (IDEDITION int primary key, IDFESTIVAL int not null,',
  '  constraint FK_EDITIONS_FESTIVALS foreign key (IDFESTIVAL) references FESTIVALS (IDFESTIVAL) on delete cascade)',
  'create table CONCERTS (IDCONCERT int primary key, IDEDITION int not null references EDITIONS on delete cascade, DURATION smallint)',
  'create table TICKETS (IDTICKET int primary key, IDEDITION int null constraint FK_TICKETS_EDITIONS references EDITIONS (IDEDITION) on delete set null)',
  'go',
  "insert into FESTIVALS (NAME) values (N'Bons Sons'), (N'Rock in Rio')",
  'insert into EDITIONS values (3, 1), (4, 2), (5, 2)',
  'insert into CONCERTS values (10, 3, 60), (13, 4, 90), (14, 4, 45), (15, 5, 75)',
  'insert into TICKETS values (1, 3), (2, 4), (3, 5), (4, NULL)',
].join('\n')

describe('T-SQL tab: ON DELETE CASCADE / SET NULL carried out by Lab', () => {
  it('a later Run: the actions come back from the column comments, down the chain, children first', () => {
    const made = tab(SCHEMA)
    expect(made.messages).toEqual([])
    expect(made.statements.flatMap((st) => st.fkActions ?? []).map((fk) => `${fk.childSql}.${fk.columns[0]} ${fk.onDelete}`)).toEqual(['EDITIONS.IDFESTIVAL CASCADE', 'CONCERTS.IDEDITION CASCADE', 'TICKETS.IDEDITION SET NULL'])
    expect(readFkComment(rows("SELECT comment FROM duckdb_columns() WHERE table_name = 'EDITIONS' AND column_name = 'IDFESTIVAL'")[0].comment)).toEqual([{ ref: 'festivals', cols: ['IDFESTIVAL'], del: 'CASCADE', upd: 'NO ACTION', name: 'FK_EDITIONS_FESTIVALS' }])
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 1 })
    const del = tab("DELETE FROM FESTIVALS WHERE NAME = N'Rock in Rio';")
    expect(del.messages).toEqual([])
    expect(del.notes).toMatch(/ON DELETE actions carried out by Lab.*CONCERTS: rows deleted \(CASCADE\); TICKETS: IDEDITION set to NULL \(SET NULL\); EDITIONS: rows deleted \(CASCADE\), then this DELETE/)
    // SQL Server: Rock in Rio, its editions 4 and 5, their concerts 13-15 gone; tickets of 4 and 5 kept with a NULL edition
    expect(festivals()).toEqual({ f: 1, e: 1, c: 1, t: 4, tNull: 3 })
    expect(rows("SELECT count(*)::INT AS n FROM duckdb_tables() WHERE table_name LIKE '__lab_cascade%'")).toEqual([{ n: 0 }])
  })

  it('the same script: keys made, rows loaded and the DELETE in one Run (F5)', () => {
    const r = tab(`${SCHEMA}\ngo\ndelete from EDITIONS where IDEDITION in (3, 4)`)
    expect(r.messages).toEqual([])
    expect(festivals()).toEqual({ f: 2, e: 1, c: 1, t: 4, tNull: 3 })
  })

  it('DELETE … FROM … JOIN, and a DELETE that hits no row (nothing happens, no error)', () => {
    tab(SCHEMA)
    expect(tab('DELETE FROM FESTIVALS WHERE IDFESTIVAL = 99').messages).toEqual([])
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 1 })
    const r = tab('DELETE f FROM FESTIVALS f JOIN EDITIONS e ON e.IDFESTIVAL = f.IDFESTIVAL WHERE e.IDEDITION = 3')
    expect(r.messages).toEqual([])
    expect(festivals()).toEqual({ f: 1, e: 2, c: 3, t: 4, tNull: 2 })
  })

  it('a WHERE that reads the children is taken before they go (the rows are written down first)', () => {
    tab(SCHEMA)
    // festivals that have an edition without concerts: none, so nothing is deleted, even though the cascade would empty editions first
    tab('DELETE FROM FESTIVALS WHERE IDFESTIVAL IN (SELECT e.IDFESTIVAL FROM EDITIONS e WHERE NOT EXISTS (SELECT 1 FROM CONCERTS c WHERE c.IDEDITION = e.IDEDITION))')
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 1 })
  })

  it('a key without an action stops the whole DELETE before any change, in SQL Server words', () => {
    tab(SCHEMA)
    tab('create table REVIEWS (IDREVIEW int primary key, IDCONCERT int constraint FK_REVIEWS_CONCERTS references CONCERTS (IDCONCERT))\ngo\ninsert into REVIEWS values (1, 14)')
    const r = tab("DELETE FROM FESTIVALS WHERE NAME = 'Rock in Rio'")
    expect(r.messages).toEqual([
      `Msg 547, Level 16: The DELETE statement conflicted with the REFERENCE constraint "FK_REVIEWS_CONCERTS". The conflict occurred in table "dbo.REVIEWS", column 'IDCONCERT'. The statement has been terminated. (Lab checked this before changing anything: no row was deleted.)`,
    ])
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 1 })
    // Bons Sons has no review: its delete goes through
    expect(tab("DELETE FROM FESTIVALS WHERE NAME = 'Bons Sons'").messages).toEqual([])
    expect(festivals()).toEqual({ f: 1, e: 2, c: 3, t: 4, tNull: 2 })
    duck.query('DROP TABLE REVIEWS')
  })

  it('SET NULL on a NOT NULL column fails before anything is deleted', () => {
    tab(SCHEMA.replace('IDEDITION int null constraint', 'IDEDITION int not null default 3 constraint').replace('(4, NULL)', '(4, 3)'))
    const r = tab('DELETE FROM EDITIONS WHERE IDEDITION = 4')
    expect(r.messages).toEqual([expect.stringMatching(/^Msg 515, Level 16: Cannot insert the value NULL into column 'IDEDITION', table 'dbo.TICKETS'; column does not allow nulls\. UPDATE fails/)])
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 0 })
  })

  it('a dataset schema (tables made into it, DELETE with the schema written)', () => {
    duck.query('CREATE SCHEMA IF NOT EXISTS fest; SET search_path = fest')
    tab(SCHEMA)
    duck.query("SET search_path = 'main'")
    expect(rows("SELECT count(*)::INT AS n FROM duckdb_columns() WHERE schema_name = 'fest' AND comment LIKE 'lab:fk%'")).toEqual([{ n: 3 }])
    expect(tab("DELETE FROM fest.FESTIVALS WHERE NAME = 'Rock in Rio'").messages).toEqual([])
    expect(rows('SELECT (SELECT count(*) FROM fest.EDITIONS)::INT AS e, (SELECT count(*) FROM fest.CONCERTS)::INT AS c')).toEqual([{ e: 1, c: 1 }])
  })

  it('outside the T-SQL tab (no context) nothing changes: the parent DELETE is rejected', () => {
    tab(SCHEMA)
    expect(run("DELETE FROM FESTIVALS WHERE NAME = 'Rock in Rio';").errors).toEqual([expect.stringMatching(/still referenced by a foreign key/)])
  })

  it('inside BEGIN TRAN: a note, and DuckDB rejects the chain (SQL Server would cascade)', () => {
    tab(SCHEMA)
    const r = tab("BEGIN TRAN\nDELETE FROM FESTIVALS WHERE NAME = 'Rock in Rio'\nROLLBACK")
    expect(r.notes).toMatch(/Inside BEGIN TRAN DuckDB still sees the child rows deleted earlier/)
    expect(r.messages[0]).toMatch(/still referenced|REFERENCE constraint/)
    expect(festivals()).toEqual({ f: 2, e: 3, c: 4, t: 4, tNull: 1 })
  })

  it('a key that refers to its own table with CASCADE is refused, as SQL Server refuses to make it', () => {
    py.globals.set('_script', 'DELETE FROM EMP WHERE ID = 1')
    const ctx = { ints: false, columns: {}, pks: { 'main.emp': ['ID'] }, fks: [{ child: 'main.emp', childSql: 'EMP', columns: ['BOSS'], parent: 'main.emp', refColumns: ['ID'], onDelete: 'CASCADE', onUpdate: 'NO ACTION', name: null }] }
    py.globals.set('_ctx', JSON.stringify(ctx))
    const [st] = JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_ctx)))'))
    expect(st).toMatchObject({ target: null, refused: true })
    expect(st.error).toMatch(/go round in a circle \(EMP → EMP\).*error 1785/)
  })

  it('ON UPDATE SET NULL before a key UPDATE; ON UPDATE CASCADE only a note', () => {
    tab([
      'DROP TABLE IF EXISTS B; DROP TABLE IF EXISTS A;',
      'create table A (ID int primary key)',
      'create table B (ID int primary key, AID int null references A (ID) on update set null)',
      'go',
      'insert into A values (1), (2)',
      'insert into B values (10, 1), (11, 2)',
    ].join('\n'))
    const r = tab('UPDATE A SET ID = 5 WHERE ID = 1')
    expect(r.messages).toEqual([])
    expect(rows('SELECT ID, AID FROM B ORDER BY ID')).toEqual([{ ID: 10, AID: null }, { ID: 11, AID: 2 }])
    expect(rows('SELECT ID FROM A ORDER BY ID')).toEqual([{ ID: 2 }, { ID: 5 }])
  })

  it('the script goes on after a failed statement, as in SSMS; each error in SQL Server words', () => {
    tab(SCHEMA)
    const r = tab([
      "insert into FESTIVALS (NAME) values (N'MEO Kalorama')",
      'insert into EDITIONS values (3, 1)',
      'insert into EDITIONS values (6, 42)',
      'insert into FESTIVALS (NAME) values (NULL)',
      'insert into EDITIONS values (7, 3)',
    ].join('\n'))
    expect(r.messages).toEqual([
      "Msg 2627, Level 14: Violation of PRIMARY KEY constraint. Cannot insert duplicate key in object 'dbo.EDITIONS'. The duplicate key value is (3). The statement has been terminated.",
      "Msg 547, Level 16: The INSERT statement conflicted with the FOREIGN KEY constraint. The conflict occurred in the referenced table, column 'IDFESTIVAL': no row has the value 42. The statement has been terminated.",
      "Msg 515, Level 16: Cannot insert the value NULL into column 'NAME', table 'dbo.FESTIVALS'; column does not allow nulls. INSERT fails. The statement has been terminated.",
    ])
    expect(festivals()).toMatchObject({ f: 3, e: 4 })
  })
})

describe('SQL Server wording of DuckDB constraint errors', () => {
  it('maps each kind, keeps others null', () => {
    expect(sqlServerError('Constraint Error: CHECK constraint failed on table P with expression CHECK((AGE >= 0))', 'INSERT INTO P VALUES (3, -1)')).toBe(
      'Msg 547, Level 16: The INSERT statement conflicted with the CHECK constraint (AGE >= 0). The conflict occurred in table "dbo.P". The statement has been terminated.',
    )
    expect(sqlServerError('Constraint Error: Duplicate key "NAME: a" violates unique constraint.', 'INSERT INTO music.P VALUES (3, 1)')).toMatch(/^Msg 2627, Level 14: Violation of UNIQUE KEY constraint\. Cannot insert duplicate key in object 'music\.P'\. The duplicate key value is \(a\)/)
    expect(sqlServerError('Constraint Error: PRIMARY KEY or UNIQUE constraint violation: duplicate key "1"', 'INSERT INTO P VALUES (1)')).toMatch(/^Msg 2627.*\(1\)/)
    expect(sqlServerError('Constraint Error: Violates foreign key constraint because key "PID: 1" is still referenced by a foreign key in a different table.', 'DELETE FROM P WHERE ID = 1')).toMatch(/^Msg 547, Level 16: The DELETE statement conflicted with the REFERENCE constraint\. The conflict occurred in a table that refers to "dbo\.P", column 'PID' \(value 1\)/)
    expect(sqlServerError('Constraint Error: NOT NULL constraint failed: P.N', 'UPDATE P SET N = NULL')).toMatch(/UPDATE fails/)
    expect(sqlServerError('Binder Error: Referenced column "x" not found', 'SELECT x FROM t')).toBeNull()
  })
})

describe('lesson questions: SQL Server arithmetic only where a question asks for it', () => {
  it("dialect 'tsql' reaches the options; the translator then gives 5 / 2 = 2, without it 2.5", () => {
    const q: VoteQuestion = { taskId: 't', question: 'q', right: 'SELECT 5 / 2', wrong: [{ sql: 'SELECT 1', why: 'w' }, { sql: 'SELECT 2', why: 'w' }, { sql: 'SELECT 3', why: 'w' }], why: 'y', dialect: 'tsql' }
    expect(voteOptions(q, 0).every((o) => o.dialect === 'tsql')).toBe(true)
    expect(voteOptions({ ...q, dialect: undefined }, 0).some((o) => 'dialect' in o)).toBe(false)
    const w: WarmQuestion = { id: 'x', topic: 't', level: 'easy', question: 'q', options: [{ text: 'a', why: 'w' }], right: 0, why: 'y' }
    expect(warmOptions(w).some((o) => 'dialect' in o)).toBe(false)
    py.globals.set('_script', 'SELECT 5 / 2 AS h')
    expect(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context={"ints": True, "columns": {}}))'))[0].target).toBe('SELECT 5 // 2 AS h')
    expect(JSON.parse(py.runPython('import json\njson.dumps(translate(_script))'))[0].target).toBe('SELECT 5 / 2 AS h')
  })
})
