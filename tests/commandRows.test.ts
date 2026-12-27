import { describe, expect, it } from 'vitest'
import { commandOf, commandQueries, commandTable, writtenRows } from '../src/core/commandRows'
import { nameQuery, namesOf } from '../src/core/projectNames'
import { setupTables } from '../src/core/projectSchema'

const tables = setupTables(`
  CREATE TABLE people (person_id INT PRIMARY KEY, first_name VARCHAR(20), last_name VARCHAR(20));
  CREATE TABLE coaches (coach_id INT PRIMARY KEY REFERENCES people(person_id), since DATE);
  CREATE TABLE halls (hall_id INT PRIMARY KEY, name VARCHAR(30));
  CREATE TABLE lessons (lesson_id INT PRIMARY KEY, coach_id INT REFERENCES coaches(coach_id), hall_id INT REFERENCES halls(hall_id),
    starts_at DATETIME, lesson_status VARCHAR(10), note VARCHAR(100));`)

describe('names of ids', () => {
  it('goes along the links to the first column that names a row', () => {
    expect(nameQuery(tables, 'lessons', 'coach_id')).toBe('SELECT a0.coach_id, a1.first_name FROM coaches a0 JOIN people a1 ON a1.person_id = a0.coach_id')
    expect(nameQuery(tables, 'lessons', 'hall_id')).toBe('SELECT a0.hall_id, a0.name FROM halls a0')
  })
  it('gives nothing for a column that is no link, or a link to nowhere named', () => {
    expect(nameQuery(tables, 'lessons', 'starts_at')).toBeNull()
    expect(nameQuery(setupTables('CREATE TABLE a (id INT PRIMARY KEY); CREATE TABLE b (a_id INT REFERENCES a(id));'), 'b', 'a_id')).toBeNull()
    expect(namesOf([[1, 'Ann'], [2, null]])).toEqual(new Map([['1', 'Ann']]))
  })
})

describe('the rows of a command', () => {
  const header = ['lesson_id', 'coach_id', 'hall_id', 'starts_at', 'lesson_status', 'note']
  const before = { header, rows: [[1, 7, 1, '2026-12-10 09:00:00', 'Planned', 'a'], [2, 7, 1, '2026-12-10 10:00:00', 'Done', 'b']] }
  const lessons = tables[3]
  it('reads the kind, the table, the written columns and the condition', () => {
    expect(commandOf("-- where\nUPDATE lessons SET lesson_status = 'x, where', starts_at = CASE lesson_id WHEN 1 THEN 2 END WHERE lesson_id IN (1, 2);")).toEqual({ kind: 'update', table: 'lessons', columns: ['lesson_status', 'starts_at'], where: 'lesson_id IN (1, 2)' })
    expect(commandOf('INSERT INTO dbo.lessons (lesson_id, coach_id) VALUES (3, 7)')).toMatchObject({ kind: 'insert', columns: ['lesson_id', 'coach_id'] })
    expect(commandOf('DELETE FROM lessons WHERE hall_id = 1')).toMatchObject({ kind: 'delete', where: 'hall_id = 1' })
    expect(commandOf('SELECT 1')).toBeNull()
    expect(commandQueries(commandOf('UPDATE nowhere SET a = 1')!, tables)).toBeNull()
  })
  it('an UPDATE shows the picked rows, what stood and what is written, with names', () => {
    const command = commandOf("UPDATE lessons SET lesson_status = 'Done' WHERE lesson_id IN (1, 2)")!
    const after = { header, rows: before.rows.map((r) => [...r.slice(0, 4), 'Done', r[5]]) }
    const table = commandTable(command, lessons, before, after, [[1], [2]], { coach_id: new Map([['7', 'Ines']]) })!
    expect(table.columns).toEqual(['lesson_id', 'coach_id', 'hall_id', 'lesson_status', 'starts_at'])
    expect(table.rows[0].cells.map((c) => c.value)).toEqual(['1', '7 · Ines', '1', 'Done', '2026-12-10 09:00'])
    expect(table.rows[0].cells[3].was).toBe('Planned')
    expect(table.rows[1].cells[3].was).toBeUndefined()
  })
  it('an INSERT that cannot run is shown as written', () => {
    const sql = "INSERT INTO lessons (lesson_id, coach_id, starts_at, note) VALUES (3, 7, '2026-12-10 11:00', 'it''s on'), (3, 7, NULL, 'b');"
    const table = writtenRows(commandOf(sql)!, lessons, sql, { coach_id: new Map([['7', 'Ines']]) })!
    expect(table.rows.map((r) => r.cells.map((c) => c.value)[table.columns.indexOf('note')])).toEqual(["it's on", 'b'])
    const free = 'INSERT INTO lessons (coach_id, note) VALUES (7, \'it\'\'s on\'), (7, NULL)'
    expect(writtenRows(commandOf(free)!, lessons, free, { coach_id: new Map([['7', 'Ines']]) })!.rows.map((r) => r.cells.map((c) => c.value))).toEqual([['1', '7 · Ines', "it's on"], ['2', '7 · Ines', null]])
    const computed = 'INSERT INTO lessons (coach_id) VALUES (abs(1))'
    expect(writtenRows(commandOf(computed)!, lessons, computed, {})).toBeNull()
  })
  it('an INSERT shows the new rows, a DELETE the removed ones, nothing to show is null', () => {
    const more = { header, rows: [...before.rows, [3, 7, 1, null, 'Planned', null]] }
    expect(commandTable(commandOf('INSERT INTO lessons (lesson_id, coach_id, lesson_status) VALUES (3, 7, 1)')!, lessons, before, more, null, {})!.rows.map((r) => r.key)).toEqual(['3'])
    expect(commandTable(commandOf('DELETE FROM lessons')!, lessons, before, { header, rows: [] }, null, {})!.rows).toHaveLength(2)
    expect(commandTable(commandOf('UPDATE lessons SET note = note')!, lessons, before, before, null, {})).toBeNull()
  })
})
