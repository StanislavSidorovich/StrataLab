// What a trigger project says of a mistake: the shape of the code before a run, one main mistake in plain words, capitals of a
// stored text, the CHECK lists beside a blank.
import { beforeAll, describe, expect, it } from 'vitest'
import { checkLists, disjoint, listsOf } from '../src/core/allowedValues'
import { brokenShape, codeSlips } from '../src/core/codeSlips'
import { plainError } from '../src/core/plainError'
import { fieldsAt, levelCode } from '../src/core/projectLevels'
import { ownSolution } from '../src/core/triggerProject'
import { caseSlips, fixCase, writtenTexts } from '../src/core/storedText'
import { readProjectFile } from '../src/core/projectFile'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { openProjectDb } from './helpers/projectDb'
import { tinyProject } from './helpers/tinyProject'

const tables = KAYAKS.tables
const step = (id: string) => KAYAKS.steps.find((s) => s.id === id)!
const trigger = (body: string) => `CREATE OR ALTER TRIGGER trg_rentals_status ON rentals
AFTER INSERT, UPDATE AS
BEGIN
  SET NOCOUNT ON;
${body}
END`

describe('the shape of the code', () => {
  const said = (code: string) => brokenShape(code)?.message ?? null
  it('names the line of the bracket, not the line the database gives up at', () => {
    const code = trigger('  IF EXISTS (SELECT 1 FROM inserted i\n             WHERE i.hours > 1\n  BEGIN\n    PRINT \'x\';\n  END')
    expect(said(code)).toBe('The bracket opened on line 5 is not closed.')
    expect(brokenShape(code)!.line).toBe(5)
  })
  it('several open brackets: the outer one first, one message', () => {
    expect(said('SELECT ((1\n+ (2')).toBe('The bracket opened on line 1 is not closed.')
  })
  it('BEGIN and CASE without END, an END without either', () => {
    expect(said('BEGIN\n  SELECT 1;\n')).toBe('The BEGIN opened on line 1 is not closed: it needs an END.')
    expect(said('SELECT CASE WHEN 1 = 1 THEN 2\nFROM t')).toBe('The CASE opened on line 1 is not closed: it needs an END.')
    expect(said('SELECT 1\nEND')).toBe('The END on line 2 has no BEGIN or CASE before it.')
  })
  it('BEGIN TRAN, TRY and CATCH, nested CASE: no mistake', () => {
    for (const code of ['BEGIN TRAN; UPDATE t SET a = 1; COMMIT;', 'BEGIN TRANSACTION\nROLLBACK', 'BEGIN TRY\n SELECT 1\nEND TRY\nBEGIN CATCH\n THROW\nEND CATCH', 'SELECT CASE WHEN a THEN CASE b WHEN 1 THEN 2 END ELSE 3 END'])
      expect(said(code), code).toBeNull()
  })
  it('words and brackets inside texts, comments and quoted names do not count', () => {
    expect(said("PRINT 'BEGIN (';  -- BEGIN ((\n/* END ) */ SELECT [end], [(] FROM t")).toBeNull()
    expect(said("PRINT 'open")).toBe('The quote opened on line 1 is not closed.')
    expect(said('')).toBeNull()
  })
  it('the sample of every rule has no mistake', () => {
    for (const s of KAYAKS.steps.filter((x) => !x.read)) expect(codeSlips(ownSolution(s)), s.id).toEqual([])
  })
})

describe('one main mistake in plain words', () => {
  const said = (body: string) => plainError(trigger(body), tables)
  it('a comma missing in SET', () => {
    expect(said("  UPDATE rentals SET hours = 2\n    price = 0;")).toEqual({ line: 5, message: 'A comma is missing before price: in SET, one comma stands between two changes.' })
  })
  it('_ where a dot belongs', () => {
    expect(said("  UPDATE kayaks SET status = 'Out'\n  WHERE kayak_id IN (SELECT i_kayak_id FROM inserted i);")!.message).toBe('i_kayak_id is read as one name. A dot is needed, not _: i.kayak_id.')
  })
  it('a table that is not in the FROM of this UPDATE', () => {
    expect(said("  UPDATE kayaks SET status = 'Out'\n  WHERE kayak_id = rentals.kayak_id;")).toEqual({ line: 6, message: 'rentals.kayak_id is used here, but it is not in the FROM of this UPDATE. Add it to FROM or to a JOIN, with the condition that links it.' })
  })
  it('a short name given elsewhere is not in this UPDATE either', () => {
    expect(said("  UPDATE kayaks SET status = 'Out' WHERE kayak_id IN (SELECT i.kayak_id FROM inserted i);\n  UPDATE kayaks SET status = 'In' WHERE kayak_id = i.kayak_id;")!.line).toBe(6)
  })
  it('code that is right gets nothing', () => {
    for (const s of KAYAKS.steps.filter((x) => !x.read)) expect(plainError(ownSolution(s), tables), s.id).toBeNull()
    expect(said("  UPDATE k SET status = 'Out', name = CASE WHEN k.kind = 'sea' THEN 'a' ELSE name END\n  FROM kayaks k JOIN inserted i ON i.kayak_id = k.kayak_id\n  WHERE k.status = 'In';")).toBeNull()
  })
  it('what is not recognised: nothing', () => {
    expect(said('  SELEC 1;')).toBeNull()
  })
})

describe('the database refuses each of these', () => {
  let db: Awaited<ReturnType<typeof openProjectDb>>
  beforeAll(async () => {
    db = await openProjectDb(KAYAKS.database)
  }, 120_000)
  it.each([
    ["  UPDATE kayaks SET status = 'Out'\n    name = 'x';"],
    ["  UPDATE kayaks SET status = 'Out'\n  WHERE kayak_id IN (SELECT i_kayak_id FROM inserted i);"],
    ["  UPDATE kayaks SET status = 'Out'\n  WHERE kayak_id = rentals.kayak_id;"],
  ])('%s', async (body) => {
    const code = trigger(body)
    const problem = await db.tryDraft(KAYAKS, [], code, step('status'))
    const results = problem ? [] : [await db.runCase(KAYAKS, [code], step('status').cases[0])]
    expect(!!problem || results.some((r) => r.errors.length > 0)).toBe(true)
  }, 120_000)
})

describe('capitals of a stored text', () => {
  const known = ['In', 'Out', 'Repair']
  const said = (code: string) => caseSlips(code, known).map((s) => `${s.wrote}>${s.want}`)
  it('SET, VALUES and the list of an INSERT write; WHERE and a comparison only look', () => {
    expect(said("UPDATE kayaks SET status = 'out' WHERE status = 'IN'")).toEqual(['out>Out'])
    expect(said("INSERT INTO kayaks (name, status) VALUES ('a', 'repair')")).toEqual(['repair>Repair'])
    expect(said("INSERT INTO kayaks SELECT CASE WHEN status = 'out' THEN 'in' ELSE status END, 'REPAIR' FROM inserted")).toEqual(['in>In', 'REPAIR>Repair'])
    expect(said("UPDATE kayaks SET status = CASE WHEN status = 'out' THEN 'in' END")).toEqual(['in>In'])
  })
  it('exact capitals, other texts and variables: nothing', () => {
    expect(said("UPDATE kayaks SET status = 'Out', name = 'eel'; SET @x = 'out'; PRINT 'in'")).toEqual([])
    expect(said("UPDATE k SET status = 'In' WHERE k.status <> 'out' AND EXISTS (SELECT 1 FROM kayaks WHERE status = 'out')")).toEqual([])
  })
  it('sets only the capitals right', () => {
    const code = "UPDATE kayaks SET status = 'out' WHERE status = 'in'"
    expect(fixCase(code, caseSlips(code, known))).toBe("UPDATE kayaks SET status = 'Out' WHERE status = 'in'")
    expect(writtenTexts(code)).toEqual(['out'])
  })
})

describe('allowed values', () => {
  it('reads the CHECK lists of the tables of the rule', () => {
    expect(listsOf(checkLists(KAYAKS.setup), step('status').tables)).toEqual([{ table: 'kayaks', column: 'status', values: ['In', 'Out', 'Repair'] }])
    expect(listsOf(checkLists(KAYAKS.setup), ['rentals'])).toEqual([])
  })
  it('says when two lists share no value', () => {
    const lists = checkLists("CREATE TABLE a (s VARCHAR(9) CHECK (s IN ('Open', 'Done')));\nCREATE TABLE b (s VARCHAR(9), CHECK (s IN ('New', 'Gone')));")
    expect(lists.map((l) => l.table)).toEqual(['a', 'b'])
    expect(disjoint(lists)).toBe(true)
    expect(disjoint(lists.slice(0, 1))).toBe(false)
    expect(disjoint([lists[0], { ...lists[1], values: ['done'] }])).toBe(false)
  })
  it('a project file may give the meanings, and one without them opens', () => {
    expect(readProjectFile(JSON.stringify(tinyProject())).ok).toBe(true)
    const file = tinyProject() as unknown as { project: { valueWords?: unknown } }
    file.project.valueWords = { 'a.status': { Open: 'still going on' } }
    expect(readProjectFile(JSON.stringify(file)).ok).toBe(true)
  })
})

describe('the fields of Lines', () => {
  it('says which field a line of the made code is in', () => {
    const board = levelCode(step('status'), KAYAK_LESSONS.status!, 'lines')
    const at = fieldsAt(board, {})
    expect(at[0]).toBeNull()
    expect(at.filter((n) => n !== null).length).toBeGreaterThan(5)
  })
})
