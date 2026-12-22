// An invented two-step project for the tests of "open project file" (unit and e2e): a bike stand. One trigger step on a table that
// is not `rentals`, one script step with constraints and a case that must be refused.
import { PROJECT_FORMAT, PROJECT_VERSION } from '../../src/core/projectFile'

export const TINY_TRIGGER = `CREATE OR ALTER TRIGGER trg_loans_insert ON loans INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO loans (bike_id, rider)
  SELECT i.bike_id, i.rider FROM inserted i JOIN bikes b ON b.bike_id = i.bike_id WHERE b.broken = 0;
END`

export const TINY_SCRIPT = `CREATE TABLE docks (dock_id INT PRIMARY KEY, bike_id INT NOT NULL, slot INT NOT NULL,
  CONSTRAINT ck_docks_slot CHECK (slot >= 1),
  CONSTRAINT uq_docks_bike UNIQUE (bike_id));`

const example = {
  title: 'A cloakroom counts its tickets',
  setup: 'CREATE TABLE tickets (n INT PRIMARY KEY);',
  code: 'CREATE OR ALTER TRIGGER trg_tickets ON tickets AFTER INSERT AS\nPRINT @@ROWCOUNT;',
  notes: ['Runs after an INSERT.', 'Says how many rows came.'],
  then: 'INSERT INTO tickets VALUES (1), (2);\nSELECT n FROM tickets ORDER BY n;',
  expect: '1;2',
  sees: 'Both rows are in.',
}

const lesson = (start: string) => ({
  example,
  guess: { prompt: 'Which rows are saved?', statement: 'SELECT 1;', rows: [{ label: 'the good bike', yes: true, why: 'It works.', key: '1' }, { label: 'the broken bike', yes: false, why: 'It is broken.' }], look: 'SELECT 1', after: 'Only good bikes go out.', words: ['Goes in.', 'Stays out.'] },
  start,
  hints: ['Join the parent table.', 'Filter on `broken`.', 'WHERE b.broken = 0'],
  why: 'A broken bike must not leave.',
  mistake: { wrong: 'all', text: 'Without the filter every row goes in.' },
})

export const tinyProject = () => ({
  format: PROJECT_FORMAT,
  version: PROJECT_VERSION,
  project: {
    id: 'bike-stand',
    title: 'Bike Stand',
    database: 'bike_stand',
    intro: 'An invented project.',
    setup: "CREATE TABLE bikes (bike_id INT PRIMARY KEY, broken INT NOT NULL);\nCREATE TABLE loans (loan_id INT IDENTITY(1,1) PRIMARY KEY, bike_id INT NOT NULL, rider VARCHAR(20) NOT NULL);\nINSERT INTO bikes VALUES (1, 0), (2, 1);",
    tables: [
      { name: 'loans', columns: 'loan_id (IDENTITY), bike_id, rider', about: 'Who has a bike.' },
      { name: 'bikes', columns: 'bike_id, broken', about: 'The bikes.' },
    ],
    steps: [
      {
        id: 'loan-1', title: 'A broken bike stays', rule: 'Lend only a bike that works.', tables: ['loans', 'bikes'], trigger: 'trg_loans_insert', solution: [TINY_TRIGGER],
        cases: [{ id: '1a', what: 'a good bike and a broken one', do: "INSERT INTO loans (bike_id, rider) VALUES (1, 'Ana'), (2, 'Bo');", look: 'SELECT bike_id, rider FROM loans ORDER BY bike_id', columns: ['bike_id', 'rider'], expect: '1|Ana' }],
        wrong: [{ id: 'all', why: 'no filter', sql: [TINY_TRIGGER.replace(' WHERE b.broken = 0', '')] }],
      },
      {
        id: 'docks-2', title: 'One dock per bike', rule: 'A slot starts at 1 and a bike stands once.', tables: ['bikes'], trigger: 'docks_rules', script: true, solution: [TINY_SCRIPT],
        cases: [
          { id: '2a', what: 'two good rows', do: 'INSERT INTO docks VALUES (1, 1, 1), (2, 2, 2);', look: 'SELECT COUNT(*) FROM docks', columns: ['rows'], expect: '2' },
          { id: '2b', what: 'slot 0 in a batch: the whole batch is refused', do: 'INSERT INTO docks VALUES (1, 1, 1), (2, 2, 0);', look: 'SELECT COUNT(*) FROM docks', columns: ['rows'], expect: '0', fails: true },
          { id: '2c', what: 'the same bike twice', do: 'INSERT INTO docks VALUES (1, 1, 1), (2, 1, 2);', look: 'SELECT COUNT(*) FROM docks', columns: ['rows'], expect: '0', fails: true },
        ],
        wrong: [{ id: 'all', why: 'no constraints', sql: ['CREATE TABLE docks (dock_id INT PRIMARY KEY, bike_id INT NOT NULL, slot INT NOT NULL);'] }],
      },
    ],
  },
  lessons: {
    'loan-1': {
      ...lesson(TINY_TRIGGER.replace('b.broken = 0', '____')),
      simple: 'Broken bikes are left out.',
      theory: ['`inserted` holds the new rows.'],
      quiz: [{ question: 'What does `inserted` hold?', options: [{ text: 'the new rows', right: true, why: 'Yes.' }, { text: 'the whole table', right: false, why: 'No, only the new ones.' }] }],
      solutionNotes: ['Makes the trigger.', null, null, 'Saves.', 'Only good bikes.', null],
      where: 'Check against a parent row.',
    },
    'docks-2': lesson('CREATE TABLE docks (dock_id INT PRIMARY KEY, bike_id INT NOT NULL, slot INT NOT NULL ____);'),
  },
})
