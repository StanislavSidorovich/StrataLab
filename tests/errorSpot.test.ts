import { describe, expect, it } from 'vitest'
import { errorSpot } from '../src/core/errorSpot'

const code = `INSERT INTO pets (breed_id)
SELECT i.breed_id FROM inserted i
WHERE EXISTS (SELECT 1 FROM breeds b
  WHERE b.breed_id = i.breed_id
  AND b.species.id = i.species_id);`

describe('the place of an error', () => {
  it('finds a dot written for an underscore, not the first line of the statement', () => {
    expect(errorSpot(code, 'Referenced table "b" not found! (line 5)')).toEqual({ line: 5, text: 'AND b.species.id = i.species_id);', tip: 'b.species.id has two dots. Did you mean b.species_id?' })
  })
  it('finds a name written wrong on one line', () => {
    const c = code.replace('b.species.id = i.species_id', 'b.species_id = i.species_i')
    expect(errorSpot(c, 'Table "i" does not have a column named "species_i"')?.line).toBe(5)
    expect(errorSpot(c, 'Referenced column "species_i" not found')?.line).toBe(5)
    expect(errorSpot(c.replace('pets', 'pet'), 'Table with name pet does not exist!')?.line).toBe(1)
  })
  it('says nothing when there are several places, none, or another kind of error', () => {
    expect(errorSpot(code.replace('b.species.id', 'b.x'), 'Referenced column "breed_id" not found')).toBeNull()
    expect(errorSpot(code, 'Conversion failed')).toBeNull()
    expect(errorSpot("PRINT 'a.b.c' -- x.y.z", 'Referenced table "a" not found')).toBeNull()
  })
  it('finds a column the table does not have, when the database blames the alias', () => {
    const tables = [{ name: 'PETS', columns: 'PET_ID (IDENTITY), BREED_ID, SPECIES_ID' }, { name: 'BREEDS', columns: 'BREED_ID (IDENTITY), SPECIES_ID' }]
    const c = `CREATE TRIGGER t ON pets INSTEAD OF INSERT AS
INSERT INTO pets (breed_id) SELECT i.breed_id FROM inserted i
WHERE EXISTS (SELECT 1 FROM breeds b
  WHERE b.breeds_id = i.breeds_id
  AND b.species_id = i.species_id);`
    expect(errorSpot(c, 'Referenced table "b" not found!', tables)).toEqual({ line: 4, text: 'WHERE b.breeds_id = i.breeds_id', tip: 'BREEDS has no column breeds_id. Did you mean BREED_ID?' })
    expect(errorSpot(c.replace(/breeds_id/g, 'breed_id'), 'Referenced table "b" not found!', tables)).toBeNull()
  })
})
