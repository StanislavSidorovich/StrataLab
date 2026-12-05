import { describe, expect, it } from 'vitest'
import { packCards, packLinkText, packTablesUsed, scriptForeignKeys, toNames } from '../src/core/packSchema'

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
