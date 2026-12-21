// Step 1 of River Kayaks: a trigger that keeps the good rows of a batch. The format: docs/trigger-project-format.md.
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
  guess: {
    prompt: 'The rule is in place, and one INSERT asks for four kayaks. Which rows end up in `rentals`?',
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
  mistake: { wrong: 'after-rollback', text: 'An `AFTER INSERT` trigger with ROLLBACK looks like the same rule. But ROLLBACK undoes the whole command: one kayak in repair, and the good rentals beside it are gone too.' },
}
