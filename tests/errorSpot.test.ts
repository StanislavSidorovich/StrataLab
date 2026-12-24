import { describe, expect, it } from 'vitest'
import { errorSpot } from '../src/core/errorSpot'

const code = `INSERT INTO parcels (locker_id)
SELECT i.locker_id FROM inserted i
WHERE EXISTS (SELECT 1 FROM lockers l
  WHERE l.locker_id = i.locker_id
  AND l.max.weight >= i.weight_kg);`

describe('the place of an error', () => {
  it('finds a dot written for an underscore, not the first line of the statement', () => {
    expect(errorSpot(code, 'Referenced table "l" not found! (line 5)')).toEqual({ line: 5, text: 'AND l.max.weight >= i.weight_kg);', tip: 'l.max.weight has two dots. Did you mean l.max_weight?' })
  })
  it('finds a name written wrong on one line', () => {
    const c = code.replace('l.max.weight >= i.weight_kg', 'l.max_weight >= i.weight_k')
    expect(errorSpot(c, 'Table "i" does not have a column named "weight_k"')?.line).toBe(5)
    expect(errorSpot(c, 'Referenced column "weight_k" not found')?.line).toBe(5)
    expect(errorSpot(c.replace('parcels', 'parcel'), 'Table with name parcel does not exist!')?.line).toBe(1)
  })
  it('says nothing when there are several places, none, or another kind of error', () => {
    expect(errorSpot(code.replace('l.max.weight', 'l.x'), 'Referenced column "locker_id" not found')).toBeNull()
    expect(errorSpot(code, 'Conversion failed')).toBeNull()
    expect(errorSpot("PRINT 'a.b.c' -- x.y.z", 'Referenced table "a" not found')).toBeNull()
    expect(errorSpot('SELECT 1; -- x.y.z', 'Referenced table "x" not found')).toBeNull()
  })
  it('finds a column the table does not have, when the database blames the alias', () => {
    const tables = [{ name: 'PARCELS', columns: 'PARCEL_ID (IDENTITY), LOCKER_ID, WEIGHT_KG' }, { name: 'LOCKERS', columns: 'LOCKER_ID (IDENTITY), MAX_WEIGHT' }]
    const c = `CREATE TRIGGER t ON parcels INSTEAD OF INSERT AS
INSERT INTO parcels (locker_id) SELECT i.locker_id FROM inserted i
WHERE EXISTS (SELECT 1 FROM lockers l
  WHERE l.lockers_id = i.lockers_id
  AND l.max_weight >= i.weight_kg);`
    expect(errorSpot(c, 'Referenced table "l" not found!', tables)).toEqual({ line: 4, text: 'WHERE l.lockers_id = i.lockers_id', tip: 'LOCKERS has no column lockers_id. Did you mean LOCKER_ID?' })
    expect(errorSpot(c.replace(/lockers_id/g, 'locker_id'), 'Referenced table "l" not found!', tables)).toBeNull()
  })
})
