// Rule 1 of River Kayaks: a trigger that keeps the good rows of a batch. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_signups_insert ON signups', 'Makes the trigger, or replaces it if it is already there. It belongs to the table `signups`.'],
  ['INSTEAD OF INSERT AS', 'It runs in place of the INSERT: nothing is saved unless the trigger saves it.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  INSERT INTO signups (child, age)', 'This INSERT is the one that saves. `signup_id` is not named: IDENTITY fills it.'],
  ['  SELECT i.child, i.age', 'The same columns, in the same order as in the list above.'],
  ['  FROM inserted i', '`inserted` is a table with all the rows of the command: three, one or none.'],
  ['  WHERE i.age >= 8;', 'The rows that pass are saved, the others are left out. No error, no ROLLBACK.'],
  ['END'],
])

export const ONLY_IN: StepLesson = {
  example: {
    title: 'A swimming course takes children from 8 years old',
    setup: 'CREATE TABLE signups (signup_id INT IDENTITY(1,1) PRIMARY KEY, child VARCHAR(30) NOT NULL, age INT NOT NULL);',
    ...example,
    then: "INSERT INTO signups (child, age) VALUES ('Ana', 9), ('Leo', 6), ('Mia', 12);\nSELECT signup_id, child, age FROM signups ORDER BY signup_id;",
    expect: '1|Ana|9;2|Mia|12',
    sees: 'One command brought three rows, and the trigger ran once for all of them. It saved two. Leo is 6, so that row was left out, without an error.',
  },
  brief: {
    task: 'Save a new rental only when its kayak is In.',
    wrong: 'The database accepts a rental for a kayak that is in repair or already on the river.',
    need: 'One command can bring many rows: keep the good ones, leave out the bad ones, no error.',
    how: '`INSTEAD OF INSERT`: the command saves nothing, and our own INSERT saves only the good rows.',
  },
  simple: 'The shop rents out a kayak only when it is in. Somebody may ask for several kayaks at once: the good rentals are saved, and the others are quietly left out.',
  theory: [
    { text: 'The skeleton. Build it in this order: the head, what we save, where the rows come from, the question.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals\nINSTEAD OF INSERT AS\nBEGIN\n  SET NOCOUNT ON;\n  -- which columns do we fill?\n  INSERT INTO rentals (...)\n  -- the same values, from the new rows\n  SELECT ...\n  FROM inserted i\n  -- where is the status of each kayak?\n  JOIN ... ON ...\n  -- which rows may be saved?\n  WHERE ...;\nEND', outline: true },
    { text: '`INSERT INTO` says where the values go, `SELECT` says which values go there. They are paired by position, not by name: first to first, second to second. `SELECT *` would not work: it would bring the columns of both joined tables.',
      code: 'INSERT INTO rentals (kayak_id, customer_id, start_at, ...)\nSELECT              i.kayak_id, i.customer_id, i.start_at, ...\none row:            1           1              10 July 10:00' },
    { text: '`inserted` holds only the rows of this one command. It is not a copy of `rentals`. The trigger runs once, however many rows there are.',
      code: 'one INSERT with 4 rows → one run → 4 rows in inserted' },
  ],
  story: {
    pairs: [['a rental', 'a sign-up for a course'], ['the kayak must be In', 'the child must be at least 8'], ['the status is read in kayaks', 'the age is in the new row itself']],
    ask: 'Which lines of your trigger are not needed for the course?',
    answer: 'The `JOIN`. The age is in the new row, so `WHERE` can test it directly. In the shop the status is in another table.',
  },
  quiz: [
    {
      question: 'One command asks for Otter (In) and Pike (Repair). What is in `rentals` afterwards?',
      options: [
        { text: 'Nothing new, because Pike spoils the whole command', right: false, why: 'That is what `ROLLBACK` would do. This trigger writes the rows itself and only skips Pike.' },
        { text: 'Only the Otter rental', right: true, why: 'The `SELECT` gives one row, the one for Otter, and that is what the trigger saves.' },
        { text: 'Both rentals, and the trigger marks Pike as bad', right: false, why: 'The trigger adds no mark. A row is either selected and saved, or not.' },
      ],
    },
    {
      question: 'An `INSTEAD OF INSERT` trigger does nothing but `SET NOCOUNT ON`. Somebody inserts a rental for Otter. What happens?',
      options: [
        { text: 'The rental is saved as usual', right: false, why: '`INSTEAD OF` runs in place of the command, so the `INSERT` of the user saves nothing.' },
        { text: 'The command ends with an error', right: false, why: 'A body that writes nothing is allowed. The command just finishes.' },
        { text: 'Nothing is saved, and there is no error', right: true, why: 'The `INSERT` of the user never runs. Only code in the trigger could save the row, and there is none.' },
      ],
    },
    {
      question: 'The shop also wants to leave out rentals longer than 8 hours, and still keep the good rows. Where does that test go?',
      options: [
        { text: 'In `WHERE`, next to the status test, with `AND`', right: true, why: '`WHERE` decides row by row, so a long rental is skipped and the others are saved.' },
        { text: 'In an `IF` that stops the trigger before it saves', right: false, why: 'An `IF` decides once for the whole command: one long rental would stop all of them.' },
        { text: 'In the list of values after `SELECT`', right: false, why: 'That list says which values are saved, not which rows.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is the shop screen sending four new rentals in one command, one for each customer at the counter. The trigger is already in place and you write no code: tick the rows that end up in `rentals`.',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours) VALUES
  (2, 3, '2026-07-10T10:00:00', 1),
  (4, 1, '2026-07-10T10:00:00', 2),
  (5, 2, '2026-07-10T10:00:00', 2),
  (6, 3, '2026-07-10T10:00:00', 1);`,
    rows: [
      { label: 'kayak 2, Heron: In', yes: true, key: '2|3', why: 'Heron is in. The bad rows beside it do not matter.' },
      { label: 'kayak 4, Pike: Repair', yes: false, why: 'Pike is in repair, so its row is left out.' },
      { label: 'kayak 5, Manta: In', yes: true, key: '5|2', why: 'Manta is in.' },
      { label: 'kayak 6, Eel: Out', yes: false, why: 'Someone is already on the river with Eel.' },
    ],
    look: 'SELECT kayak_id, customer_id FROM rentals WHERE rental_id > 2 ORDER BY kayak_id',
    after: '`inserted` holds all four rows at once. The trigger passes on the two whose kayak is in, and the command ends without an error.',
  },
  start: `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code
  FROM ____ i
  JOIN kayaks k ON ____
  WHERE ____;
END`,
  hints: [
    'To refuse a row, leave it out of the SELECT. The status is not in the new row, it is in `kayaks`: that is why the two tables are joined.',
    'The new rows are in `inserted`. The JOIN finds the kayak of each one: `FROM inserted i JOIN kayaks k ON k.… = i.…`. Then WHERE looks at `k.status`.',
    "The JOIN is `ON k.kayak_id = i.kayak_id`, and the whole rule is one line: `WHERE k.status = 'In'`.",
  ],
  why: 'A trigger runs once per command, not once per row. An import or an app often sends many rows in one command, as case 1c does. Code that thinks of one row passes a quick test and loses data later.',
  solutionNotes: [
    'Make `trg_rentals_insert` on `rentals`, or replace it. `INSTEAD OF INSERT`: this code runs in place of the command, so nothing is saved unless the code saves it.',
    null,
    'Do not report "rows affected" from inside the trigger.',
    'WHERE the values go: five columns of `rentals`. A column left out here does not keep what was sent: `rental_id` is left out on purpose, the database numbers it.',
    'WHAT goes there, in the same order. The values come from `i`, a short name for `inserted`, given in the next line.',
    '`inserted` holds only the new rows of this command: many, one or none. From here on it is called `i`.',
    'The status is not in the new row. Find the kayak of each new row: the same `kayak_id`. `kayaks` is called `k`.',
    'Which rows may be saved: those whose kayak is \'In\'. The others are just not selected, so there is no error.',
    null,
  ],
  gaps: [
    { line: 1, text: 'INSTEAD OF INSERT', level: 'tiles', means: 'When the code runs: in place of the command.', decoys: ['AFTER INSERT'] },
    { line: 4, text: 'INSERT INTO', level: 'type', means: 'The command that saves rows into a table.' },
    { line: 6, text: 'inserted', level: 'tiles', means: 'The table that holds the new rows.', decoys: ['deleted'] },
    { line: 7, text: 'JOIN', level: 'type', means: 'The word that puts the rows of two tables side by side.' },
    { line: 7, text: 'k.kayak_id = i.kayak_id', level: 'tiles', means: 'Which kayak belongs to which new row.' },
    { line: 8, text: "k.status = 'In'", level: 'tiles', means: 'The test a row must pass.', decoys: ["k.status <> 'Repair'"] },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the trigger run, and for which command?', why: 'It names the trigger, its table and the event.' },
    { from: 4, to: 5, question: 'Which columns of a rental do we save ourselves?', why: 'The command of the user never runs, so our own `INSERT` has to write the rows.' },
    { from: 6, to: 7, question: 'Where do the new rows come from, and where is the status of each kayak?', why: 'The status is not in the new row: it is in another table.' },
    { from: 8, to: 8, question: 'Which rows do we save? Only those whose kayak is In.', why: 'This is the rule of the shop.' },
  ],
  defence: [
    {
      question: 'One command brings four rentals and two of them are bad. Why does this trigger not use `ROLLBACK`?',
      short: 'ROLLBACK undoes the whole command. The rule says the good rows are saved, so the bad rows are just not selected.',
      answer: 'A trigger runs once for a whole command. `ROLLBACK` would undo all four rows, also the two good ones. Here the trigger writes the rows itself and leaves the bad ones out of its `SELECT`.',
    },
    {
      question: 'What happens when the command brings no rows at all, or when the script of the trigger is run a second time?',
      short: 'With no rows, inserted is empty and nothing is saved, without an error. CREATE OR ALTER replaces the trigger, so a second run works too.',
      answer: 'The trigger still runs, but `inserted` is empty, so the `INSERT ... SELECT` writes zero rows and no `IF` is needed. A plain `CREATE TRIGGER` would fail on the second run, because the name is taken. `CREATE OR ALTER` replaces it.',
    },
    {
      question: 'Where else could this rule be kept, and why is it a trigger here?',
      short: 'In the app or in a stored procedure, but only people who use them would follow it. A CHECK or a foreign key cannot easily read the status in another table. A trigger guards every INSERT.',
      answer: "The app could check the status, or a stored procedure (saved code that you call by name) could. Both can be bypassed: an import or a query typed by hand goes straight to the table. A `CHECK` sees only its own row, and reading `kayaks` needs a function, which is fragile. A foreign key only says the kayak exists. A trigger runs for every `INSERT`, whoever sends it, and can leave single rows out. It guards `INSERT` only: a later rule has to guard `UPDATE`.",
    },
  ],
  where: 'The pattern: check each new row against another table and keep only the rows that pass. For example, a project office imports a plan of who does which task and loads only the lines for people who are still on the project; an online shop takes only the order lines for products still on sale. In pandas: `m = new.merge(kayaks, on="kayak_id")`, then `ok = m[m["status"] == "In"]`.',
  mistake: { wrong: 'after-rollback', text: 'An `AFTER INSERT` trigger with ROLLBACK looks like the same rule. But ROLLBACK undoes the whole command: one kayak in repair, and the good rentals beside it are gone too.' },
}
