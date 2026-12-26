import { describe, expect, it } from 'vitest'
import { keyColumns, litAt, modelTables, setupTables, tableMap, wordsOfLink } from '../src/core/projectSchema'
import { modelDdl } from '../src/core/modelLink'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const SETUP = `
CREATE TABLE staff (staff_id INT PRIMARY KEY, name VARCHAR(20) NOT NULL DEFAULT ('a, (b'));
-- CREATE TABLE ghost (x INT)
CREATE TABLE [desk_bookings] (
  id INT IDENTITY(1,1), booked_by INT NOT NULL, checked_in_by INT NULL REFERENCES staff, price DECIMAL(8,2), a INT, b INT, c INT, d INT,
  CONSTRAINT pk PRIMARY KEY (id)
);
ALTER TABLE desk_bookings ADD CONSTRAINT fk FOREIGN KEY (booked_by) REFERENCES staff(staff_id);
`
const tables = setupTables(SETUP)

describe('tables of the setup', () => {
  it('reads columns, keys and links from both places', () => {
    expect(tables.map((t) => t.name)).toEqual(['staff', 'desk_bookings'])
    expect(tables[0].columns.map((c) => c.name)).toEqual(['staff_id', 'name'])
    expect(tables[1].key).toEqual(['id'])
    expect(tables[1].links.map((l) => `${l.columns}>${l.to}.${l.toColumns}`)).toEqual(['checked_in_by>staff.staff_id', 'booked_by>staff.staff_id'])
  })
  it('shows the keys first and no more than a few', () => {
    expect(keyColumns(tables[1], ['d'])).toEqual(['id', 'booked_by', 'checked_in_by', 'price', 'd'])
  })
  it('says a link in words', () => {
    expect(wordsOfLink('checked_in_by', 'staff')).toBe('checked in by')
    expect(wordsOfLink('RECEPTIONIST_ID', 'EMPLOYEES')).toBe('receptionist')
    expect(wordsOfLink('kayak_id', 'kayaks')).toBe('')
  })
})

describe('the picture', () => {
  it('adds inserted with the links of its table', () => {
    const map = tableMap(tables, ['desk_bookings', 'staff'], { on: 'desk_bookings', words: { 'desk_bookings.booked_by': 'made by' } })
    expect(map.boxes.map((b) => b.id)).toEqual(['desk_bookings', 'inserted', 'staff'])
    expect(map.arrows.filter((a) => a.from === 'inserted').map((a) => a.label)).toEqual(['checked_in_by → staff_id (checked in by)', 'booked_by → staff_id (made by)'])
  })
  it('draws one table with no arrows, and a script with no new row', () => {
    expect(tableMap(tables, ['staff'], { on: 'staff' }).arrows).toEqual([])
    expect(tableMap(tables, ['staff'], { on: null }).boxes.map((b) => b.id)).toEqual(['staff'])
  })
  it('reads the kayaks and goes to Model', () => {
    const all = setupTables(KAYAKS.setup)
    expect(all.map((t) => t.name).sort()).toEqual(KAYAKS.tables.map((t) => t.name).sort())
    for (const t of KAYAKS.tables) expect(all.find((x) => x.name === t.name)!.columns.map((c) => c.name)).toEqual(t.columns.split(', ').map((c) => c.split(' ')[0]))
    const { sql, notes } = modelDdl(modelTables(all, ['rentals', 'kayaks']), 'x')
    expect(sql).toContain('REFERENCES kayaks')
    expect(sql).not.toContain(' text')
    expect(notes.join()).toContain('customers')
  })
})

describe('the alias under the cursor', () => {
  const sql = 'INSERT INTO x SELECT 1 FROM inserted i JOIN desk_bookings AS b ON b.id = i.id JOIN staff WHERE 1 = 1'
  const names = ['staff', 'desk_bookings']
  it('knows aliases, table names and inserted', () => {
    expect(litAt(sql, 'x = b.', '', names)).toEqual({ box: 'desk_bookings' })
    expect(litAt(sql, 'x = i.i', 'd AND', names)).toEqual({ box: 'inserted', column: 'id' })
    expect(litAt(sql, 'staff', '', names)).toEqual({ box: 'staff' })
    expect(litAt(sql, 'WHERE ', '', names)).toBeNull()
    expect(litAt(sql, 'z.', '', names)).toBeNull()
  })
})
