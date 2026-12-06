import { describe, expect, it } from 'vitest'
import { packCards, packLinkText, packTablesLoaded, packTablesNeeded, packTablesUsed, packOwnTables, onlyPackTables, scriptForeignKeys, staticCards, toNames } from '../src/core/packSchema'

const tables = [
  { name: 'FESTIVALS', columns: [{ name: 'IDFESTIVAL', type: 'INTEGER' }, { name: 'NAME', type: 'VARCHAR' }] },
  { name: 'CONCERTS', columns: [{ name: 'IDCONCERT', type: 'INTEGER' }, { name: 'IDFESTIVAL', type: 'INTEGER' }, { name: 'IDMAINARTIST', type: 'INTEGER' }] },
]

describe('packCards', () => {
  it('puts the primary key and foreign keys on their table', () => {
    const cards = packCards(tables, [
      { table: 'festivals', type: 'PRIMARY KEY', columns: ['IDFESTIVAL'] },
      { table: 'CONCERTS', type: 'PRIMARY KEY', columns: ['IDCONCERT'] },
      { table: 'CONCERTS', type: 'FOREIGN KEY', columns: ['IDFESTIVAL'], refTable: 'FESTIVALS', refColumns: ['IDFESTIVAL'] },
      { table: 'CONCERTS', type: 'FOREIGN KEY', columns: ['IDMAINARTIST'], refTable: 'ARTISTS', refColumns: ['IDARTIST'] },
      { table: 'OTHER', type: 'PRIMARY KEY', columns: ['X'] },
    ])
    expect(cards.map((c) => c.name)).toEqual(['FESTIVALS', 'CONCERTS'])
    expect(cards[0].key).toEqual(['IDFESTIVAL'])
    expect(cards[1].links).toHaveLength(2)
    expect(packLinkText('CONCERTS', cards[1].links[0])).toBe('CONCERTS.IDFESTIVAL → FESTIVALS')
    expect(packLinkText('CONCERTS', cards[1].links[1])).toBe('CONCERTS.IDMAINARTIST → ARTISTS.IDARTIST')
  })
  it('works with no constraints and no tables', () => {
    expect(packCards(tables, [])[0]).toMatchObject({ key: [], links: [] })
    expect(packCards([], [])).toEqual([])
  })
})

describe('packTablesUsed', () => {
  it('finds tables after FROM and JOIN, any case, with a schema or brackets, not in strings or comments', () => {
    const names = ['FESTIVALS', 'CONCERTS', 'ARTISTS']
    expect(packTablesUsed(['select * from concerts c join [dbo].[FESTIVALS] f on 1=1'], names)).toEqual(['FESTIVALS', 'CONCERTS'])
    expect(packTablesUsed(["SELECT 'from ARTISTS' FROM CONCERTS -- join ARTISTS"], names)).toEqual(['CONCERTS'])
    expect(packTablesUsed(['SELECT * FROM CONCERTSX'], names)).toEqual([])
    expect(packTablesUsed([], names)).toEqual([])
  })
})

describe('scriptForeignKeys', () => {
  it('reads PowerDesigner ALTER TABLE foreign keys, any case, brackets and schema', () => {
    const script = `alter table CONCERTS
   add constraint FK_CONCERTS_MAIN foreign key (IDMAINARTIST)
      references ARTISTS (IDARTIST)
go
ALTER TABLE [dbo].[CITIES] WITH CHECK ADD CONSTRAINT [FK_X] FOREIGN KEY([IDCOUNTRY]) REFERENCES [dbo].[COUNTRIES] ([IDCOUNTRY])
-- alter table A add constraint F foreign key (x) references B (y)
alter table CONCERTS drop constraint FK_CONCERTS_MAIN`
    const fks = scriptForeignKeys(script)
    expect(fks).toEqual([
      { table: 'CONCERTS', type: 'FOREIGN KEY', columns: ['IDMAINARTIST'], refTable: 'ARTISTS', refColumns: ['IDARTIST'] },
      { table: 'CITIES', type: 'FOREIGN KEY', columns: ['IDCOUNTRY'], refTable: 'COUNTRIES', refColumns: ['IDCOUNTRY'] },
    ])
    expect(scriptForeignKeys('')).toEqual([])
  })
  it('a key both in the database and in the script shows once', () => {
    const fk = { table: 'CONCERTS', type: 'FOREIGN KEY', columns: ['IDFESTIVAL'], refTable: 'FESTIVALS', refColumns: ['IDFESTIVAL'] }
    expect(packCards(tables, [fk, { ...fk, columns: ['idfestival'] }])[1].links).toHaveLength(1)
  })
})

describe('toNames', () => {
  it('reads arrays, vectors and nulls', () => {
    expect(toNames(['A'])).toEqual(['A'])
    expect(toNames({ toArray: () => ['B', 'C'] })).toEqual(['B', 'C'])
    expect(toNames(null)).toEqual([])
  })
})

describe('packTablesNeeded', () => {
  it('takes the tables the setup creates, whatever the options name', () => {
    const setup = 'create table ARTISTS (id int)\ngo\nCREATE TABLE [dbo].[CONCERTS] (id int)\n-- create table OLD (x int)\ncreate table if not exists "STAGES" (id int)'
    expect(packTablesNeeded(['SELECT * FROM nothing_here'], setup)).toEqual(['ARTISTS', 'CONCERTS', 'STAGES'])
  })
  it('without setup: the tables the right options read or write, once, case-blind', () => {
    const sqls = [
      'SELECT c.name FROM CONCERTS c JOIN dbo.ARTISTS a ON a.id = c.artist',
      "select * from concerts where note = 'from fake'",
      'UPDATE [STAGES] SET x = 1',
      'INSERT INTO cities VALUES (1)',
      'DELETE FROM main.EDITIONS',
    ]
    expect(packTablesNeeded(sqls)).toEqual(['CONCERTS', 'ARTISTS', 'STAGES', 'cities', 'EDITIONS'])
  })
  it('leaves out CTEs, subqueries, table functions, other schemas and tables the query makes', () => {
    const sqls = [
      'WITH t AS (SELECT 1), u (a) AS (SELECT 2) SELECT * FROM t JOIN u ON 1=1',
      'SELECT * FROM (SELECT 1) x, generate_series(1, 3)',
      'SELECT * FROM information_schema.tables',
      "SELECT * FROM read_csv ('x.csv')",
      'CREATE TABLE tmp (a int); INSERT INTO tmp VALUES (1)',
      'SELECT * FROM FESTIVALS /* FROM ghost */',
    ]
    expect(packTablesNeeded(sqls)).toEqual(['FESTIVALS'])
  })
  it('the pack schema counts as its own', () => {
    expect(packTablesNeeded(['SELECT * FROM music_festivals.CONCERTS, other.X'], undefined, 'music_festivals')).toEqual(['CONCERTS'])
  })
  it('no queries: nothing to wait for', () => {
    expect(packTablesNeeded(['', 'SELECT 1'])).toEqual([])
    expect(packTablesLoaded([], [])).toBe(true)
  })
})

describe('packTablesLoaded', () => {
  it('needs every table, case-blind; leftovers do not count', () => {
    expect(packTablesLoaded(['CONCERTS', 'ARTISTS'], ['concerts', 'artists', 'leftover'])).toBe(true)
    expect(packTablesLoaded(['CONCERTS', 'ARTISTS'], ['leftover', 'ARTISTS'])).toBe(false)
  })
})

describe('packOwnTables / onlyPackTables: the model slide shows the pack, not leftovers in its schema', () => {
  const catalog = [{ name: 'mini_customers' }, { name: 'ARTISTS' }, { name: 'CONCERTS' }, { name: 'student_data' }, { name: 'STAGES' }]
  it('setup tables plus every table any option names, leftovers in main left out', () => {
    const setup = 'CREATE TABLE ARTISTS (id int)\nGO\nCREATE TABLE CONCERTS (id int)'
    const own = packOwnTables(['SELECT * FROM concerts', 'SELECT * FROM STAGES s JOIN ARTISTS a ON 1 = 1'], setup)
    expect(own).toEqual(['ARTISTS', 'CONCERTS', 'STAGES'])
    expect(onlyPackTables(catalog, own).map((t) => t.name)).toEqual(['ARTISTS', 'CONCERTS', 'STAGES'])
  })
  it('without setup: the tables the options name, wrong options too', () => {
    expect(onlyPackTables(catalog, packOwnTables(['SELECT 1 FROM artists', 'DELETE FROM Concerts']))).toEqual([{ name: 'ARTISTS' }, { name: 'CONCERTS' }])
  })
  it('a pack that names no table: the whole schema', () => {
    const own = packOwnTables(['SELECT 1', ''], undefined)
    expect(own).toEqual([])
    expect(onlyPackTables(catalog, own)).toHaveLength(5)
  })
  it('the links come only from the tables kept (packCards drops constraints of a table not drawn)', () => {
    const kept = onlyPackTables(catalog, ['ARTISTS', 'CONCERTS'])
    const cards = packCards(
      kept.map((t) => ({ name: t.name, columns: [] })),
      [
        { table: 'CONCERTS', type: 'FOREIGN KEY', columns: ['IDARTIST'], refTable: 'ARTISTS', refColumns: ['IDARTIST'] },
        { table: 'student_data', type: 'FOREIGN KEY', columns: ['x'], refTable: 'mini_customers', refColumns: ['id'] },
      ],
    )
    expect(cards.map((c) => c.name)).toEqual(['ARTISTS', 'CONCERTS'])
    expect(cards.flatMap((c) => c.links.map((l) => l.to))).toEqual(['ARTISTS'])
  })
})

describe('staticCards (Lab\'s own tables as the pack\'s model)', () => {
  it('keeps the key, the links and the columns; types come from the loader or stay empty', () => {
    const cards = staticCards(
      [
        { name: 'orders', columns: ['order_id', 'customer_id'], key: 'order_id', links: [{ from: 'customer_id', to: 'customers', toColumn: 'customer_id' }] },
        { name: 'customers', columns: ['customer_id'], key: 'customer_id', links: [] },
      ],
      (t, c) => (t === 'orders' && c === 'order_id' ? 'INTEGER' : ''),
    )
    expect(cards.map((c) => c.name)).toEqual(['orders', 'customers'])
    expect(cards[0].key).toEqual(['order_id'])
    expect(cards[0].links).toEqual([{ columns: ['customer_id'], to: 'customers', toColumns: ['customer_id'] }])
    expect(cards[0].columns).toEqual([{ name: 'order_id', type: 'INTEGER' }, { name: 'customer_id', type: '' }])
    expect(staticCards([])).toEqual([])
  })
})
