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
  brief: {
    task: 'A finished rental is history: nobody may change it.',
    wrong: 'Somebody can edit the hours of an old rental, or reopen it.',
    need: 'An open rental may change `hours` and `returned_at` only. A returned rental stays as it is, also inside one command with open ones.',
    how: '`INSTEAD OF UPDATE`: the command changes nothing, and our own UPDATE changes only open rows and only two columns.',
  },
  simple: 'A rental that is still going can change: it can get more hours, and its return time can be written in. Once the kayak is back, the rental is history and nobody changes it. Other changes to a rental are ignored.',
  theory: [
    { text: 'The skeleton. Build it in this order: the head, what may change, which row is which, the question.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_update ON rentals\nINSTEAD OF UPDATE AS\nBEGIN\n  SET NOCOUNT ON;\n  UPDATE r\n  -- which columns may change?\n  SET ...\n  FROM rentals r\n  -- which new row belongs to which stored row?\n  JOIN inserted i ON ...\n  -- which stored rows are still open?\n  WHERE ...;\nEND', outline: true },
    { text: 'In an `INSTEAD OF UPDATE` trigger the table still holds the old rows, and `inserted` holds the rows as the command wants them.',
      code: 'UPDATE: set hours to 9 on rental 2\nrentals (r):  hours 3, returned 20 June 13:00\ninserted (i): hours 9, returned 20 June 13:00' },
    { text: 'Ask the old row whether it was finished. The new row says what somebody wants, not what is true now.',
      code: 'return rental 1: r.returned_at is NULL, i.returned_at has a value' },
  ],
  story: {
    pairs: [['a rental', 'a club member'], ['only an open rental changes', 'points only go up'], ['copy hours and returned_at', 'copy points']],
    ask: 'The club compares the new value with the old one. What does your trigger look at instead?',
    answer: 'Only the old value: whether `r.returned_at` is NULL. What the command wants in it does not matter.',
  },
  quiz: [
    {
      question: 'Rental 1 is open. Somebody changes its kayak to Heron. What happens?',
      options: [
        { text: 'The kayak changes, because the rental is open', right: false, why: 'An open rental lets only its hours and return time change.' },
        { text: 'The command ends with an error', right: false, why: 'The trigger raises none. It just does not copy that column.' },
        { text: 'Nothing changes, and there is no error', right: true, why: '`SET` copies `hours` and `returned_at` only, so the new kayak is ignored.' },
      ],
    },
    {
      question: 'One command adds an hour to every rental. Rental 1 is open, rental 2 is finished. What happens?',
      options: [
        { text: 'Only rental 1 gets the hour', right: true, why: 'The `WHERE` picks open rows one by one, so rental 2 is left as it was.' },
        { text: 'Nothing changes, because rental 2 is finished', right: false, why: 'That would be `ROLLBACK`, which undoes the whole command.' },
        { text: 'Both rentals get the hour', right: false, why: 'Rental 2 has a return time, so it is closed.' },
      ],
    },
    {
      question: 'A signed contract must not change either. Which version of the row do you ask whether it is signed?',
      options: [
        { text: 'The new one, as the command wants it', right: false, why: 'It says what somebody wants, which may be to remove the signature.' },
        { text: 'The stored one, as it was before the command', right: true, why: 'Only the stored row says what was true when the command arrived.' },
        { text: 'Either one, since they say the same', right: false, why: 'They differ exactly when somebody changes whether it is signed.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is closing time: somebody sends one command that marks both rentals as returned after 4 hours. The trigger is already in place and you write no code: tick the changes that are saved.',
    statement: "UPDATE rentals SET hours = 4, returned_at = '2026-07-01T13:00:00';",
    rows: [
      { ref: '1', label: 'rental 1 (open): hours to 4 and returned_at filled', yes: true, key: '1|4', why: 'Rental 1 was still open, so both hours and returned_at are updated.' },
      { ref: '2', label: 'rental 2 (already returned): hours to 4 and returned_at changed', yes: false, why: 'Rental 2 already had a return time, so the trigger ignores the change.' },
    ],
    look: 'SELECT rental_id, hours FROM rentals WHERE hours = 4 ORDER BY rental_id',
    words: ['Saved.', 'Left as it was.'],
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
    'Make `trg_rentals_update`, or replace it. `INSTEAD OF UPDATE`: the command changes nothing, only the code below does.',
    null,
    'No "rows affected" messages.',
    'Change the table that is called `r` two lines below. This does not start the trigger again.',
    'Only these two columns take the wanted value from `i`. Whatever else the command changes is ignored.',
    'The stored rows, called `r`. They still hold the old values.',
    '`inserted`, the rows as the command wants them, called `i`. `rental_id` pairs each wanted row with its stored row.',
    'Ask the stored row: is it still open? NULL means no value, and only `IS NULL` can test for it.',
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
    { from: 1, to: 3, question: 'When does the trigger run, and for which command?', why: 'A new trigger, for `UPDATE`. Your trigger from rules 1 to 4 checks only new rentals.' },
    { from: 4, to: 5, question: 'Which columns of a rental may change?', why: 'The shop lets two things change: the hours and the return time.' },
    { from: 6, to: 7, question: 'Which stored row does each new row belong to?', why: 'The stored row and the wanted row are matched by the key.' },
    { from: 8, to: 8, question: 'Which rows may still change? Only those not returned yet.', why: 'Ask the stored row: what was true before the command.' },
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
  conditions: [{
    title: 'Was this rental already finished before the command?',
    intro: 'Another way to say rule 5: change a row only when there is NOT an old version of it that already had a return time. `deleted` holds the rows as they were; `r` is the row in `rentals`.',
    looks: 'same',
    not: true,
    from: 'SELECT 1 FROM deleted d',
    table: { columns: ['rental_id', 'returned_at in deleted'], rows: [['1', null], ['2', '2026-06-20 13:00']] },
    lines: [
      { ask: 'Is it the same rental?', left: 'd.rental_id', op: '=', right: 'r.rental_id', rights: ['r.kayak_id'], lefts: ['d.kayak_id'],
        why: 'The old version of rental 2 has `rental_id` 2, like the row `r`. With `<>` the query would find the OTHER rentals: rental 1 would be judged by the history of rental 2.',
        ops: { '<>': '`<>` looks for other rentals. For rental 1 it would find rental 2, which has a return time, so the open rental 1 could not be changed.' } },
      { ask: 'Had the kayak already come back then?', left: 'd.returned_at', op: 'IS NOT NULL', lefts: ['r.returned_at', 'd.hours'], rights: ['NULL'],
        why: 'Rental 2 had a return time (13:00) before the command, so it is history. Rental 1 had none (NULL), so it may change. `= NULL` is never true, not even for an empty value.',
        ops: { 'IS NULL': '`IS NULL` finds the rows that were still open, so this `NOT EXISTS` would protect the open rentals and change the finished ones.', '=': 'Nothing equals NULL, not even NULL. Test a missing value with `IS NULL` or `IS NOT NULL`.' } },
    ],
  }],
  where: 'The pattern: before you change a stored row, ask how it is now, not how the command wants it. For example, a project office can edit the time sheet of an open week but not of a closed one; an online shop keeps the lines of a shipped order as they are. In pandas, with both tables indexed by `rental_id`: `is_open = table["returned_at"].isna()`, then `table.loc[is_open, "hours"] = wanted.loc[is_open, "hours"]`.',
  mistake: { wrong: 'new-value', text: 'Filtering on `i.returned_at IS NULL` looks at the new value instead of the old one. When someone fills in `returned_at` to return a kayak, `i.returned_at` is no longer NULL, so the return itself is blocked.' },
}
