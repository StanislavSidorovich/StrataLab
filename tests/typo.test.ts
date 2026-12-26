import { describe, expect, it } from 'vitest'
import { distance, findTypos } from '../src/core/typo'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const tables = [
  { name: 'visits', columns: 'visit_id (IDENTITY), actual_start, status' },
  { name: 'notes', columns: 'note_id, visit_id, written_at' },
]
const CODE = `CREATE OR ALTER TRIGGER trg ON notes INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO notes (visit_id, written_at)
  SELECT i.visit_id, i.written_at FROM inserted AS i
  WHERE EXISTS (SELECT 1 FROM visits v WHERE v.visit_id = i.visit_id AND v.status = 'Open' AND i.written_at >= v.actual_start);
END`
const found = (text: string) => findTypos(text, CODE, tables).map((t) => [t.word, t.near])

describe('a name or a word written wrong', () => {
  it('counts two swapped letters as one edit', () => {
    expect(distance('akutal', 'actual')).toBe(2)
    expect(distance('form', 'from')).toBe(1)
  })
  it('names the column that was meant', () => {
    expect(found('i.written_at >= v.akutal_start')).toEqual([['akutal_start', 'actual_start']])
    expect(found('akutal_start')).toEqual([['akutal_start', 'actual_start']])
    expect(findTypos('v.akutal_start', CODE, tables)[0].message).toBe('VISITS has no column akutal_start. Did you mean actual_start?')
  })
  it('names a table, a word of SQL and a short name', () => {
    expect(found('FROM vists v')).toEqual([['vists', 'visits']])
    expect(found('SELCT 1')).toEqual([['SELCT', 'SELECT']])
    expect(found('WEHRE EXSITS')).toEqual([['WEHRE', 'WHERE'], ['EXSITS', 'EXISTS']])
    expect(found('x.status')).toEqual([['x', null]])
  })
  it('says nothing of what is right, however it is written', () => {
    for (const text of [CODE, CODE.toUpperCase(), "v.status != 'akutal' -- akutal", 'ROLLBACK TRANSACTION; THROW 50001, @msg, 1;', 'v.actual_start <= i.written_at', 'SELECT COUNT(*) AS total FROM deleted d'])
      expect(found(text), text).toEqual([])
  })
  it('says nothing of any reference solution', () => {
    for (const step of KAYAKS.steps) {
      const code = step.solution.join('\n')
      expect(findTypos(code, code, KAYAKS.tables), step.id).toEqual([])
    }
  })
})

describe('slips in a name, and equalities either way round', () => {
  const staff = [{ name: 'kayaks', columns: 'kayakid, name' }, { name: 'rentals', columns: 'rentalid, kayakid' }]
  const sample = 'SELECT 1 FROM rentals r JOIN kayaks k ON k.kayakid = r.kayakid'
  const near = (text: string) => findTypos(text, sample, staff).map((t) => t.near)
  it('a letter too many in the name of a table', () => {
    for (const text of ['FROM kayakks', 'JOIN rentalls r ON 1 = 1', 'UPDATE kayaaks SET name = 1', 'kayakks.name']) expect(near(text), text).toHaveLength(1)
    expect(near('FROM kayakks')).toEqual(['kayaks'])
  })
  it('an underscore where the name has none', () => {
    for (const text of ['k.kayak_id = r.kayakid', 'kayak_id', 'r.rental_id', 'WHERE Rental_ID = 1']) expect(near(text), text).toHaveLength(1)
    expect(near('k.KAYAK_ID')).toEqual(['kayakid'])
  })
  it('takes either side of =', () => {
    for (const text of ['k.kayakid = r.kayakid', 'r.kayakid = k.kayakid']) expect(near(text), text).toEqual([])
  })
})
