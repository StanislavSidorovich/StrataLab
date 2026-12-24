// The skeletons of "What do you need to do now?" (src/data/triggerProject/recipes.ts): with the names of a small school put in and
// the blanks filled, each one runs in Lab's interpreter and gives the rows its idea promises. Also where one lands in the editor.
import { beforeAll, describe, expect, it } from 'vitest'
import { placeSnippet } from '../src/core/snippetPlace'
import { bare, draftProblem, rowsText } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { RECIPES, skeletonOf } from '../src/data/triggerProject/recipes'
import type { ProjectDb } from '../src/db/projectRun'
import { openProjectDb } from './helpers/projectDb'

const SETUP = `CREATE TABLE teachers (teacher_id INT PRIMARY KEY, active INT NOT NULL, hired_on DATE NOT NULL, left_on DATE NULL, taught INT NOT NULL);
CREATE TABLE lessons (lesson_id INT IDENTITY(1,1) PRIMARY KEY, teacher_id INT NULL, room INT NULL, start_hour INT NOT NULL, end_hour INT NOT NULL);
INSERT INTO teachers VALUES (1, 1, '2026-01-01', NULL, 0), (2, 0, '2026-01-01', '2026-06-30', 0);
INSERT INTO lessons (teacher_id, room, start_hour, end_hour) VALUES (1, 5, 9, 11), (1, 6, 12, 13);`

const NAMES = { your_table: 'lessons', parent_table: 'teachers', key_id: 'teacher_id', your_id: 'lesson_id', your_column: 'room', start_col: 'start_hour', end_col: 'end_hour' }

function fill(id: string, blanks: string[], names: Partial<typeof NAMES> = {}): string {
  let code = skeletonOf(RECIPES.find((r) => r.id === id)!)
  for (const [from, to] of Object.entries({ ...NAMES, ...names })) code = code.replace(new RegExp(`\\b${from}\\b`, 'g'), to)
  expect(code.split('____').length - 1, `blanks of ${id}`).toBe(blanks.length)
  for (const b of blanks) code = code.replace('____', () => b)
  return code
}

const onInsert = (body: string, when = 'INSTEAD OF INSERT') => `CREATE TRIGGER trg_t ON lessons ${when} AS\nBEGIN\n${body}\nEND`
const saveWhere = (condition: string) => onInsert(`INSERT INTO lessons (teacher_id, room, start_hour, end_hour)
SELECT i.teacher_id, i.room, i.start_hour, i.end_hour FROM inserted AS i
WHERE ${condition};`)
const add = (rows: string) => `INSERT INTO lessons (teacher_id, room, start_hour, end_hour) VALUES ${rows};`
/** the lessons added to the two of the setup */
const NEW = 'SELECT teacher_id, room, start_hour FROM lessons WHERE lesson_id > 2 ORDER BY teacher_id, start_hour, room'
const ALL = 'SELECT lesson_id, room FROM lessons ORDER BY lesson_id'
const TAUGHT = 'SELECT teacher_id, taught FROM teachers ORDER BY teacher_id'

interface Run {
  trigger: () => string
  do: string
  look: string
  expect: string
}

const RUNS: Record<string, Run> = {
  'keep-good': { trigger: () => onInsert(fill('keep-good', ['i.room > 0'], { your_column: 'room, start_hour, end_hour' }).replace('i.room, start_hour, end_hour', 'i.room, i.start_hour, i.end_hour')), do: add('(1, 3, 14, 15), (1, -1, 16, 17)'), look: NEW, expect: '1|3|14' },
  parent: { trigger: () => saveWhere(fill('parent', ['active = 1'])), do: add('(1, 3, 14, 15), (2, 4, 14, 15)'), look: NEW, expect: '1|3|14' },
  'allow-null': { trigger: () => saveWhere(fill('allow-null', ['i.room > 0'])), do: add('(1, NULL, 14, 15), (1, 3, 16, 17), (1, -1, 18, 19)'), look: NEW, expect: '1|NULL|14;1|3|16' },
  'exists-already': { trigger: () => saveWhere(fill('exists-already', ['t.room = i.room'])), do: add('(1, 5, 14, 15), (1, 7, 16, 17)'), look: NEW, expect: '1|7|16' },
  'exclude-self': {
    trigger: () => `CREATE TRIGGER trg_t ON lessons INSTEAD OF UPDATE AS
BEGIN
UPDATE t SET t.room = i.room FROM lessons AS t JOIN inserted AS i ON i.lesson_id = t.lesson_id
WHERE ${fill('exclude-self', ['t.room = i.room'])};
END`,
    // lesson 2 asks for the room of lesson 1 (refused), lesson 1 for its own room plus a new one
    do: 'UPDATE lessons SET room = 5 WHERE lesson_id = 2; UPDATE lessons SET room = 8 WHERE lesson_id = 1;',
    look: ALL,
    expect: '1|8;2|6',
  },
  'same-command': { trigger: () => saveWhere(fill('same-command', ['j.start_hour = i.start_hour'])), do: add('(1, 1, 14, 15), (1, 2, 14, 15), (1, 3, 16, 17)'), look: NEW, expect: '1|3|16' },
  overlap: { trigger: () => saveWhere(fill('overlap', ['i.teacher_id'])), do: add('(1, 1, 10, 12), (1, 2, 11, 12), (2, 3, 10, 12)'), look: NEW, expect: '1|2|11;2|3|10' },
  'valid-on-date': { trigger: () => saveWhere(fill('valid-on-date', ["'2026-09-01'", "'2026-09-01'"], { start_col: 'hired_on', end_col: 'left_on' })), do: add('(1, 3, 14, 15), (2, 4, 14, 15)'), look: NEW, expect: '1|3|14' },
  'update-by-key': {
    trigger: () => `CREATE TRIGGER trg_t ON lessons INSTEAD OF UPDATE AS\nBEGIN\n${fill('update-by-key', ['i.room > 0'])}\nEND`,
    do: 'UPDATE lessons SET room = CASE WHEN lesson_id = 1 THEN 8 ELSE -1 END;',
    look: ALL,
    expect: '1|8;2|6',
  },
  'change-other': { trigger: () => onInsert(fill('change-other', ['p.taught + 1'], { your_column: 'taught' }), 'AFTER INSERT'), do: add('(1, 3, 14, 15), (1, 4, 16, 17)'), look: TAUGHT, expect: '1|1;2|0' },
  'column-changed': {
    trigger: () => `CREATE TRIGGER trg_t ON lessons AFTER UPDATE AS\nBEGIN\n${fill('column-changed', ['UPDATE teachers SET taught = taught + 1;'])}\nEND`,
    do: 'UPDATE lessons SET room = 5 WHERE lesson_id = 1; UPDATE lessons SET start_hour = 8 WHERE lesson_id = 1; UPDATE lessons SET room = 7;',
    look: TAUGHT,
    expect: '1|1;2|1',
  },
}

let db: ProjectDb
beforeAll(async () => {
  db = await openProjectDb('school')
}, 120_000)

it('there are eleven questions, each with a run', () => {
  expect(RECIPES).toHaveLength(11)
  expect(Object.keys(RUNS)).toEqual(RECIPES.map((r) => r.id))
})

describe.each(RECIPES)('$id', { timeout: 60_000 }, (r) => {
  it('is a skeleton, not an answer: blanks that Check names, a note per line, general names, plain text', () => {
    expect(draftProblem(skeletonOf(r), 'trg_t')?.kind).toBe('blank')
    for (const [code, note] of r.lines) {
      expect(code.trim()).not.toBe('')
      expect(note.length).toBeGreaterThan(10)
    }
    for (const t of KAYAKS.tables) expect(bare(skeletonOf(r))).not.toMatch(new RegExp(`\\b${t.name}\\b`, 'i'))
    expect(bare(skeletonOf(r))).not.toMatch(/\b(tran|transaction|cursor|merge|left|outer)\b/i)
    expect(JSON.stringify(r)).not.toMatch(/[\u2013\u2014]/)
  })

  it('runs with names and blanks filled, and keeps the rows it says', async () => {
    const run = RUNS[r.id]
    await db.fresh(SETUP, [run.trigger()])
    expect((await db.run(run.do)).errors).toEqual([])
    const got = await db.run(run.look)
    expect(got.errors).toEqual([])
    expect(rowsText(got.table!.rows)).toBe(run.expect)
  })
})

describe('where a skeleton goes', () => {
  const put = (doc: string, from: number, snippet: string, to = from) => {
    const p = placeSnippet(doc, from, to, snippet)
    const next = doc.slice(0, p.from) + p.insert + doc.slice(p.to)
    return { next, selected: next.slice(p.select.anchor, p.select.head), after: next.slice(0, p.select.head) }
  }

  it('an empty editor takes it as it is, the first blank selected', () => {
    const r = put('', 0, 'A ____\n  B ____')
    expect(r.next).toBe('A ____\n  B ____')
    expect(r.selected).toBe('____')
    expect(r.after).toBe('A ____')
  })

  it('in the middle of a text it takes lines of its own with the indent of the line', () => {
    expect(put('BEGIN\n  X y\nEND', 9, 'A\n B').next).toBe('BEGIN\n  X\n  A\n   B\n   y\nEND')
    expect(put('BEGIN\n  \nEND', 8, 'A\nB').next).toBe('BEGIN\n  A\n  B\nEND')
    expect(put('WHERE ;', 6, 'A').next).toBe('WHERE \nA;')
  })

  it('a selection is kept; only a selected blank is filled', () => {
    expect(put('keep me', 0, 'A', 7).next).toBe('keep me\nA')
    expect(put('WHERE ____;', 6, 'A = ____', 10).next).toBe('WHERE \nA = ____;')
  })
})
