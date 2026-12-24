// The invented bike stand with a trigger as long as a real one (18 lines): the desk of the code has to stand in one screen, and
// its column lists are commands that run over several lines. For e2e/projectScreen.spec.ts and tests/projectLevels.test.ts.
import { tinyLevels } from './tinyLevels'

export const LONG_TRIGGER = `CREATE OR ALTER TRIGGER trg_loans_insert ON loans
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO loans
      (bike_id,
       rider)
  SELECT
      i.bike_id,
      i.rider
  FROM inserted i
  JOIN bikes b ON b.bike_id = i.bike_id
  WHERE b.broken = 0
    AND i.rider IS NOT NULL
    AND i.bike_id > 0;
  IF @@ROWCOUNT < (SELECT COUNT(*) FROM inserted)
    PRINT 'Some loans were not saved.';
END`

const NOTES = [
  'Make the trigger on `loans`.', 'It works in place of the INSERT.', null, 'No messages about row counts.',
  'Save into `loans` these two columns.', null, null,
  'Take from the new rows the same two columns.', null, null,
  'From the new rows.', 'Each row with its bike.', 'Only bikes that work.', 'The rider is named.', 'The bike has a real number.',
  'Did all the rows pass?', 'Say that some did not.', null,
]

export function longLevels() {
  const p = tinyLevels()
  const [map, step, script] = p.project.steps
  const lesson = p.lessons['loan-1']
  return {
    ...p,
    project: {
      ...p.project,
      steps: [map, { ...step, solution: [LONG_TRIGGER], wrong: [{ id: 'all', why: 'no filter', sql: [LONG_TRIGGER.replace('b.broken = 0', '1 = 1')] }] }, script],
    },
    lessons: {
      ...p.lessons,
      'loan-1': {
        ...lesson,
        start: LONG_TRIGGER.replace('b.broken = 0', '____'),
        solutionNotes: NOTES,
        /** the lines that go on with the command above them */
        continues: [6, 7, 9, 10],
        gaps: [
          { line: 2, text: 'INSTEAD OF INSERT', level: 'tiles', means: 'When the trigger runs.', decoys: ['AFTER INSERT'] },
          { line: 11, text: 'inserted', level: 'tiles', means: 'The new rows.', decoys: ['deleted'] },
          { line: 13, text: 'b.broken = 0', level: 'tiles', means: 'The bike works.' },
          { line: 14, text: 'i.rider IS NOT NULL', level: 'tiles', means: 'The rider is named.' },
          { line: 16, text: '@@ROWCOUNT', level: 'type', means: 'Rows saved.' },
          { line: 17, text: 'PRINT', level: 'type', means: 'Say it.' },
        ],
        blocks: [
          { from: 1, to: 4, question: 'When does the code run?', why: 'The name, the table and the event.' },
          { from: 5, to: 10, question: 'What do we save?', why: 'The same columns the person sent.' },
          { from: 11, to: 15, question: 'Which rows are good?', why: 'The new rows, compared with `bikes`.' },
          { from: 16, to: 17, question: 'Did all of them pass?', why: 'A person must learn that some did not.' },
        ],
      },
    },
  }
}
