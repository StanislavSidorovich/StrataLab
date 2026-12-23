// The invented bike stand with everything of "How much is on you": a step that is only read, blanks for Tiles and Type, a note at
// every line, questions of the defence. For the unit tests and e2e/projectLevels.spec.ts.
import { tinyProject } from './tinyProject'

export const LEVEL_TRIGGER = `CREATE OR ALTER TRIGGER trg_loans_insert ON loans
INSTEAD OF INSERT AS
BEGIN
  INSERT INTO loans (bike_id, rider)
  SELECT i.bike_id, i.rider
  FROM inserted i JOIN bikes b ON b.bike_id = i.bike_id
  WHERE b.broken = 0;
END`

export function tinyLevels() {
  const p = tinyProject()
  const { 'loan-1': loan, 'docks-2': docks } = p.lessons
  const [step, script] = p.project.steps
  return {
    ...p,
    project: {
      ...p.project,
      steps: [
        {
          id: 'map-0', title: 'The bike stand', rule: 'Two tables, one rule.', tables: [],
          read: {
            blocks: [
              { title: 'The tables', text: ['A loan points at a `bike`.'], schema: [{ name: 'loans', columns: [{ name: 'loan_id', key: 'PK' }, { name: 'bike_id', key: 'FK', note: '→ bikes' }] }, { name: 'bikes', columns: [{ name: 'bike_id', key: 'PK' }] }] },
              { title: 'The rows', table: { columns: ['bike_id', 'broken'], rows: [['1', '0'], ['2', null]] }, after: ['Bike 2 is broken.'] },
            ],
            quiz: [
              { question: 'What does a loan point at?', options: [{ text: 'a bike', right: true, why: 'Yes.' }, { text: 'a dock', right: false, why: 'No.' }] },
              { question: 'Which bike stays?', options: [{ text: 'bike 1', right: false, why: 'It works.' }, { text: 'bike 2', right: true, why: 'It is broken.' }] },
            ],
          },
        },
        { ...step, solution: [LEVEL_TRIGGER], wrong: [{ id: 'all', why: 'no filter', sql: [LEVEL_TRIGGER.replace('b.broken = 0', '1 = 1')] }] },
        script,
      ],
    },
    lessons: {
      'loan-1': {
        ...loan,
        start: LEVEL_TRIGGER.replace('b.broken = 0', '____'),
        solutionNotes: ['Make the trigger `trg_loans_insert` on `loans`.', 'It works instead of the INSERT.', null, 'Save into `loans`: the bike and the rider.', 'Take the same two columns.', 'From the new rows, each with its bike.', 'Only bikes that are not broken.', null],
        gaps: [
          { line: 2, text: 'INSTEAD OF INSERT', level: 'tiles', means: 'When the trigger runs.', decoys: ['AFTER INSERT'] },
          { line: 6, text: 'inserted', level: 'tiles', means: 'The new rows.', decoys: ['deleted'] },
          { line: 7, text: 'b.broken = 0', level: 'tiles', means: 'The bike works.' },
          { line: 4, text: 'INSERT INTO', level: 'type', means: 'The command that saves rows.' },
        ],
        defence: [{ question: 'Why `INSTEAD OF`?', answer: 'Only the good rows are written.' }],
      },
      'docks-2': docks,
    },
  }
}
