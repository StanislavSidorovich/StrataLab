// Rule 5 of River Kayaks: protecting finished rows with INSTEAD OF UPDATE. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_members_update ON members', 'Makes or replaces the trigger on `members`.'],
  ['INSTEAD OF UPDATE AS', 'Runs in place of the UPDATE: nothing changes unless the trigger changes it.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  UPDATE m', 'Writes to the real table. This does not start the trigger again: an `INSTEAD OF` trigger is not fired by its own write.'],
  ['  SET points = i.points', 'Copies only the column that may change. A new `name` is ignored.'],
  ['  FROM members m', '`members` still holds the rows as they were before the UPDATE.'],
  ['  JOIN inserted i ON i.member_id = m.member_id', '`inserted` holds the requested new rows; the primary key pairs each with its old row.'],
  ['  WHERE i.points > m.points;', 'Compares new with old: only a higher number of points gets in.'],
  ['END'],
])

export const CLOSED: StepLesson = {
  example: {
    title: 'A club lets member points only go up',
    setup: "CREATE TABLE members (member_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, points INT NOT NULL);\nINSERT INTO members VALUES (1, 'Ada', 40), (2, 'Ben', 90);",
    ...example,
    then: "UPDATE members SET points = 60, name = 'X';\nSELECT member_id, name, points FROM members ORDER BY member_id;",
    expect: '1|Ada|60;2|Ben|90',
    sees: 'One UPDATE aimed at both members. Ada went up from 40 to 60. Ben had 90, so 60 was refused without an error. Neither name changed, because the trigger does not copy it.',
  },
  guess: {
    prompt: 'The rule is in place, and one UPDATE tries to change both rentals. Which changes are saved?',
    statement: "UPDATE rentals SET hours = 4, returned_at = '2026-07-01T13:00:00';",
    rows: [
      { label: 'rental 1 (open): hours to 4 and returned_at filled', yes: true, key: '1|4', why: 'Rental 1 was still open, so both hours and returned_at are updated.' },
      { label: 'rental 2 (already returned): hours to 4 and returned_at changed', yes: false, why: 'Rental 2 already had a return time, so the trigger ignores the change.' },
    ],
    look: 'SELECT rental_id, hours FROM rentals WHERE hours = 4 ORDER BY rental_id',
    after: 'The trigger checks `r.returned_at` in the table before the UPDATE. Open rentals can be edited or returned, while finished rentals stay locked.',
  },
  start: `CREATE OR ALTER TRIGGER trg_rentals_update ON rentals
INSTEAD OF UPDATE AS
BEGIN
  SET NOCOUNT ON;
  UPDATE r
  SET ____
  FROM rentals r
  JOIN inserted i ON ____
  WHERE ____;
END`,
  hints: [
    'In an `INSTEAD OF UPDATE` trigger, `rentals` still holds the old row and `inserted` holds the requested new values. Match them by `rental_id` and update only rows that are still open.',
    'Copy only `hours` and `returned_at` from `i`, join on `i.rental_id = r.rental_id`, and check `r.returned_at` in WHERE.',
    'Write `SET hours = i.hours, returned_at = i.returned_at`, `ON i.rental_id = r.rental_id`, and `WHERE r.returned_at IS NULL`.',
  ],
  why: 'Checking the stored table `r` instead of `inserted` lets you decide from the state before the UPDATE. That way an open rental can receive its return time once, and no later UPDATE changes it.',
  solutionNotes: [
    'Makes `trg_rentals_update` on `rentals`, or replaces it. `INSTEAD OF UPDATE AS` runs in place of the UPDATE: nothing changes unless the code changes it.',
    null,
    'Switches off the "rows affected" messages of the trigger.',
    'Change rows of the table that gets the short name `r` below. This does not start the trigger again.',
    'Copy only `hours` and `returned_at` from the wanted row `i`. Every other column of the command is ignored.',
    'Read the stored rows from `rentals` under the name `r`: their values are still the old ones.',
    'Join `inserted`, the rows as the user wants them, under the name `i`, and pair the two by `rental_id`.',
    'Only a rental that is still open: `returned_at` of the stored row is NULL, which means no value. Test it with `IS NULL`.',
    null,
  ],
  gaps: [
    { line: 1, text: 'INSTEAD OF UPDATE', level: 'tiles', means: 'When the code runs: in place of the command.', decoys: ['AFTER UPDATE'] },
    { line: 5, text: 'hours = i.hours', level: 'type', means: 'The first column that may change, taken from the wanted row.' },
    { line: 5, text: 'returned_at = i.returned_at', level: 'type', means: 'The second column that may change.' },
    { line: 6, text: 'rentals', level: 'type', means: 'The table that holds the rows as they are now.' },
    { line: 7, text: 'inserted', level: 'tiles', means: 'The rows as the command wants them.', decoys: ['deleted'] },
    { line: 7, text: 'i.rental_id = r.rental_id', level: 'tiles', means: 'Which wanted row belongs to which stored row.' },
    { line: 8, text: 'r.returned_at IS NULL', level: 'tiles', means: 'The test a stored row must pass before it may change.', decoys: ['i.returned_at IS NULL'] },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the code run?', why: 'It names the trigger, its table and the event.' },
    { from: 4, to: 5, question: 'What may change?', why: 'The shop lets only two things change.' },
    { from: 6, to: 7, question: 'Which rows did the command aim at?', why: 'The old row and the wanted row are matched by the key.' },
    { from: 8, to: 8, question: 'Which rows may still change?', why: 'A finished rental is closed for good.' },
  ],
  defence: [
    {
      question: 'Why does the trigger test `r.returned_at` and not `i.returned_at`?',
      short: 'r is the row before the change, i is what is asked for. At the moment of a return i.returned_at already has a value, so testing it would block the return itself.',
      answer: '`rentals`, read as `r`, has not been touched: the trigger runs instead of the command. `inserted`, read as `i`, holds the row as it would be afterwards. The rule asks whether the rental was already finished, and only the old row knows that. Testing `i` would also let someone reopen a finished rental by writing NULL.',
    },
    {
      question: 'One UPDATE changes `hours` and `kayak_id` of an open rental and of a finished one. What is saved?',
      short: 'Only the new hours of the open rental. kayak_id is not copied, and the finished row stays exactly as it was.',
      answer: 'The `SET` list names `hours` and `returned_at` only, so the new `kayak_id` is ignored without an error. The `WHERE` leaves the finished rental out, so none of its columns change. No ROLLBACK is used, which is why the open row is still updated.',
    },
    {
      question: 'Where else could this rule be kept, and why is it a trigger here?',
      short: 'Permissions work on tables and columns, not on finished rows, and a CHECK cannot see the old value. The app could test it, but a query typed by hand would not. A trigger guards every UPDATE.',
      answer: 'The same need appears with a paid invoice or a shipped order: a record that is finished must not change. `GRANT` (who may do what) cannot tell finished rows from open ones. A `CHECK` sees only the new row. The app or a stored procedure (saved code called by name) can be bypassed. The trigger stays with the table and lets the open rows of the same command through.',
    },
  ],
  mistake: { wrong: 'new-value', text: 'Filtering on `i.returned_at IS NULL` looks at the new value instead of the old one. When someone fills in `returned_at` to return a kayak, `i.returned_at` is no longer NULL, so the return itself is blocked.' },
}
