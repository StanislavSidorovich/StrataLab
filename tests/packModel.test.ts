// The model slide of a question pack (v0.95.0): columns of boxes, script types, short DuckDB types, and the plan's default slides.
import { describe, expect, it } from 'vitest'
import { packCards, packLayers, scriptColumnTypes, scriptForeignKeys, shortType, type PackCard } from '../src/core/packSchema'
import { addBeforeResults, withPackSlides } from '../src/core/lessonPack'

// Music Festivals as PowerDesigner writes it (our own short copy of the shape, not the course script)
const SETUP = `
create table ARTISTS (
   IDARTIST             numeric              identity,
   NAME                 varchar(50)          not null,
   constraint PK_ARTISTS primary key nonclustered (IDARTIST)
)
go
create table [dbo].[CITIES] ( IDCITY numeric identity, IDCOUNTRY numeric not null, CITY varchar(30) null, constraint PK_CITIES primary key (IDCITY) )
create table COUNTRIES ( IDCOUNTRY numeric identity, COUNTRY varchar(30) null, constraint PK_COUNTRIES primary key (IDCOUNTRY) )
create table CONCERTS ( IDCONCERT numeric identity, IDSTAGE numeric null, IDEDITION numeric not null, IDMAINARTIST numeric not null, PRICE decimal(8, 2) null, constraint PK_CONCERTS primary key (IDCONCERT) )
create table EDITIONS ( IDEDITION numeric identity, IDFESTIVAL numeric not null, IDCITY numeric not null, constraint PK_EDITIONS primary key (IDEDITION) )
create table FESTIVALS ( IDFESTIVAL numeric identity, NAME varchar(50) not null, constraint PK_FESTIVALS primary key (IDFESTIVAL) )
create table STAGES ( IDSTAGE numeric identity, NAME varchar(50) not null, constraint PK_STAGES primary key (IDSTAGE) )
alter table CITIES add constraint FK_CITIES_COUNTRY foreign key (IDCOUNTRY) references COUNTRIES (IDCOUNTRY)
alter table CONCERTS add constraint FK_CONCERTS_MAIN foreign key (IDMAINARTIST) references ARTISTS (IDARTIST)
alter table CONCERTS add constraint FK_CONCERTS_WHEN foreign key (IDEDITION) references EDITIONS (IDEDITION)
alter table CONCERTS add constraint FK_CONCERTS_WHERE foreign key (IDSTAGE) references STAGES (IDSTAGE)
alter table EDITIONS add constraint FK_EDITIONS_FESTIVAL foreign key (IDFESTIVAL) references FESTIVALS (IDFESTIVAL)
alter table EDITIONS add constraint FK_EDITIONS_CITY foreign key (IDCITY) references CITIES (IDCITY)
`

const types = scriptColumnTypes(SETUP)
const cards: PackCard[] = packCards(
  Object.entries(types).map(([name, cols]) => ({ name: name.toUpperCase(), columns: Object.entries(cols).map(([c, t]) => ({ name: c.toUpperCase(), type: t })) })),
  scriptForeignKeys(SETUP),
)

describe('packLayers', () => {
  it('puts the tables that hold keys left of the tables they point at', () => {
    const layers = packLayers(cards)!
    const col = (n: string) => layers.findIndex((c) => c.includes(n))
    expect(layers.length).toBe(4)
    expect(col('CONCERTS')).toBe(0)
    for (const c of cards) for (const l of c.links) expect(col(l.to)).toBeGreaterThan(col(c.name))
    expect(layers.flat().sort()).toEqual(cards.map((c) => c.name).sort())
    expect(col('COUNTRIES')).toBe(3)
  })
  it('gives null without links (a pack without setup: boxes in a grid)', () => {
    expect(packLayers(cards.map((c) => ({ ...c, links: [] })))).toBeNull()
    expect(packLayers([])).toBeNull()
  })
  it('cuts a cycle and a self link instead of looping', () => {
    const a: PackCard = { name: 'A', columns: [], key: [], links: [{ columns: ['b'], to: 'b', toColumns: [] }, { columns: ['a'], to: 'A', toColumns: [] }] }
    const b: PackCard = { name: 'B', columns: [], key: [], links: [{ columns: ['a'], to: 'A', toColumns: [] }] }
    const layers = packLayers([a, b])!
    expect(layers.flat().sort()).toEqual(['A', 'B'])
    expect(layers.length).toBe(2)
  })
  it('matches table names whatever their case', () => {
    const lower = cards.map((c) => ({ ...c, links: c.links.map((l) => ({ ...l, to: l.to.toLowerCase() })) }))
    expect(packLayers(lower)!.length).toBe(4)
  })
})

describe('scriptColumnTypes', () => {
  it('reads the course types, brackets and dbo. dropped, keys lower-case', () => {
    expect(types.artists).toEqual({ idartist: 'numeric', name: 'varchar(50)' })
    expect(types.cities).toEqual({ idcity: 'numeric', idcountry: 'numeric', city: 'varchar(30)' })
    expect(types.concerts.price).toBe('decimal(8,2)')
    expect(Object.keys(types)).toHaveLength(7)
  })
  it('gives nothing for an empty or table-less script', () => {
    expect(scriptColumnTypes('')).toEqual({})
    expect(scriptColumnTypes('select 1')).toEqual({})
  })
})

describe('shortType', () => {
  it('names DuckDB types the way the course does', () => {
    expect(shortType('DECIMAL(18,0)')).toBe('numeric')
    expect(shortType('DECIMAL(8,2)')).toBe('decimal(8,2)')
    expect(shortType('TIMESTAMP')).toBe('datetime')
    expect(shortType('VARCHAR')).toBe('varchar')
    expect(shortType('INTEGER')).toBe('int')
    expect(shortType('SMALLINT')).toBe('smallint')
  })
})

describe('plan slides for a pack', () => {
  type It = { kind: string; n?: number }
  const s: It = { kind: 's' }
  const r: It = { kind: 'r' }
  it('adds the model slide first and Results last, once', () => {
    expect(withPackSlides([{ kind: 'p', n: 1 }], s, r, 20).map((x) => x.kind)).toEqual(['s', 'p', 'r'])
    expect(withPackSlides([r, { kind: 'p', n: 1 }, s], s, r, 20).map((x) => x.kind)).toEqual(['r', 'p', 's'])
    expect(withPackSlides([], s, r, 20).map((x) => x.kind)).toEqual(['s', 'r'])
  })
  it('keeps the plan size limit', () => {
    const full = Array.from({ length: 19 }, (_, i) => ({ kind: 'p', n: i + 1 }))
    expect(withPackSlides(full, s, r, 20).map((x) => x.kind)).toEqual(['s', ...full.map(() => 'p')])
    expect(withPackSlides([...full, { kind: 'p', n: 20 }], s, r, 20)).toHaveLength(20)
  })
  it('adds new items before a Results slide that ends the plan', () => {
    expect(addBeforeResults([s, { kind: 'p', n: 1 }, r], [{ kind: 'p', n: 2 }]).map((x) => x.kind + (x.n ?? ''))).toEqual(['s', 'p1', 'p2', 'r'])
    expect(addBeforeResults([s, r, { kind: 'p', n: 1 }], [{ kind: 'p', n: 2 }]).map((x) => x.kind + (x.n ?? ''))).toEqual(['s', 'r', 'p1', 'p2'])
    expect(addBeforeResults([], [r])).toEqual([r])
  })
})
