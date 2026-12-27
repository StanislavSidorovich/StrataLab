// Rule 6 of River Kayaks: updating another table with AFTER INSERT, UPDATE. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_tasks_log ON tasks', 'Makes or replaces the trigger on `tasks`.'],
  ['AFTER INSERT, UPDATE AS', 'Runs after the rows are saved by an INSERT or changed by an UPDATE.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  INSERT INTO task_log (task_id, was, now)', 'The trigger writes to another table, not to `tasks`.'],
  ['  SELECT i.task_id, d.owner, i.owner', '`i` is the row as it is now, `d` the same row as it was before.'],
  ['  FROM inserted i', '`inserted` holds the new or changed rows.'],
  ['  LEFT JOIN deleted d ON d.task_id = i.task_id;', '`deleted` holds the old rows of an UPDATE and is empty on an INSERT, so `d.owner` is NULL for a new task.'],
  ['END'],
])

export const STATUS: StepLesson = {
  example: {
    title: 'A team keeps a log of who owns each task',
    setup: "CREATE TABLE tasks (task_id INT PRIMARY KEY, owner VARCHAR(20) NOT NULL);\nCREATE TABLE task_log (log_id INT IDENTITY(1,1) PRIMARY KEY, task_id INT NOT NULL, was VARCHAR(20) NULL, now VARCHAR(20) NOT NULL);",
    ...example,
    then: "INSERT INTO tasks VALUES (1, 'Ana'), (2, 'Bo');\nUPDATE tasks SET owner = 'Cy' WHERE task_id = 2;\nSELECT task_id, was, now FROM task_log ORDER BY task_id, log_id;",
    expect: '1|NULL|Ana;2|NULL|Bo;2|Bo|Cy',
    sees: 'The INSERT logged both tasks with nothing before. The UPDATE logged task 2 again, this time with the old owner Bo and the new owner Cy. Comparing the two tables tells what has just happened to a row.',
  },
  brief: {
    task: 'The status of a kayak must follow its rentals.',
    wrong: 'A kayak is on the river and still shown as In, so it can be rented again.',
    need: 'A new rental makes the kayak Out. A return makes it In, unless it is in repair. A change of hours changes nothing.',
    how: '`AFTER INSERT, UPDATE`: when the rows are saved, two UPDATEs write the status into `kayaks`.',
  },
  simple: 'When a new rental is saved, its kayak goes out. When the kayak comes back, it is free again, unless it went to repair. Changing the hours moves no kayak, so the status stays the same.',
  theory: [
    { text: 'Three words for the whole trigger: out, back, repair.',
      table: { columns: ['Word', 'What the trigger does', 'Which kayaks'], rows: [
        ['out', 'First `UPDATE`: sets Out.', 'Kayaks of new rentals.'],
        ['back', 'Second `UPDATE`: sets In.', 'Kayaks of returned rentals.'],
        ['repair', 'Leaves them as they are.', 'Returned kayaks that are not Out.'],
      ] } },
    { text: 'A part that finds no rows changes nothing. You already know `inserted`, the new rows. New here is `deleted` next to it. Think of a library book: it is lent, returned, or sent for repair.',
      code: 'new rental → first UPDATE only\nreturn     → second UPDATE only\nhours only → neither' },
    { text: 'The skeleton. Two commands, one for leaving and one for coming back.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_status ON rentals\nAFTER INSERT, UPDATE AS\nBEGIN\n  SET NOCOUNT ON;\n  UPDATE kayaks SET status = ...\n  WHERE kayak_id IN (SELECT ... FROM inserted i\n                     ... JOIN deleted d ON ...\n                     -- which rows are new rentals?\n                     WHERE ...);\n\n  UPDATE kayaks SET status = ...\n  WHERE kayak_id IN (SELECT ... FROM inserted i\n                     JOIN deleted d ON ...\n                     -- which rows are returns?\n                     WHERE ...)\n    -- which kayaks may be freed?\n    AND ...;\nEND', outline: true },
    { text: '`AFTER` runs when the rows are already saved. `deleted` holds the rows as they were before an UPDATE, and is empty for an INSERT.',
      code: 'new rental:  no row in deleted\nreturn:      returned_at NULL in deleted, a time in inserted\nhours only:  returned_at NULL in both' },
    { text: '`WHERE kayak_id IN (SELECT ...)` changes every kayak on the list at once, however many rows the command had.',
      code: 'two returns in one command → a list of 2 kayaks' },
  ],
  story: {
    pairs: [['a rental', 'a task'], ['inserted beside deleted', 'new owner beside old owner'], ['write to kayaks', 'write to task_log']],
    ask: 'The log records every change. Why can your trigger not do that?',
    answer: 'Only two kinds of change mean something for the kayak: a new rental and a return. So each UPDATE picks its own rows with `WHERE`, and a change of hours is picked by neither.',
  },
  quiz: [
    {
      question: 'A customer on the river adds one hour. Which part of the trigger changes the kayak?',
      options: [
        { text: 'The first `UPDATE`, which looks for new rentals', right: false, why: 'This rental already has an old row in `deleted`, so it is not new.' },
        { text: 'Neither of the two', right: true, why: 'The rental is not new and it still has no return time. The kayak stays Out.' },
        { text: 'The second `UPDATE`, which looks for returns', right: false, why: '`returned_at` is still empty, so it is not a return.' },
      ],
    },
    {
      question: 'A kayak is sent to repair while it is on the river. Then its rental is returned. What is its status?',
      options: [
        { text: 'In, because it has come back', right: false, why: 'The second `UPDATE` frees only a kayak that is still Out.' },
        { text: 'Out, because nothing changes it', right: false, why: 'The shop had already set it to Repair by hand.' },
        { text: 'Repair', right: true, why: 'It is not Out, so `status = \'Out\'` leaves it out of the second `UPDATE`.' },
      ],
    },
    {
      question: 'One command returns two rentals at once. What does the trigger do with their two kayaks?',
      options: [
        { text: 'Frees both in one run, if both are still Out', right: true, why: 'The `IN (SELECT ...)` list holds both kayaks, and one `UPDATE` changes all of them.' },
        { text: 'Runs once for each rental, one kayak each time', right: false, why: 'A trigger runs once for a whole command.' },
        { text: 'Frees one kayak, the first it finds', right: false, why: 'A variable would hold only one. A list after `IN` holds them all.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is one command with four new rentals on a busy morning, and all three triggers are in place. You write no code: tick the kayaks that end up as Out.',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES
  (1, 2, '2026-07-15T10:00:00', 1, NULL),
  (2, 3, '2026-07-15T10:00:00', 2, 'SUMMER10'),
  (4, 1, '2026-07-15T10:00:00', 2, NULL),
  (5, 1, '2026-12-10T10:00:00', 2, NULL);`,
    rows: [
      { label: 'kayak 1, Otter (In, July)', yes: true, key: '1|Out', why: 'The rental is saved, so the AFTER trigger marks Otter as Out.' },
      { label: 'kayak 2, Heron (In, July)', yes: true, key: '2|Out', why: 'The rental is saved, so the AFTER trigger marks Heron as Out.' },
      { label: 'kayak 4, Pike (Repair, July)', yes: false, why: 'The INSTEAD OF trigger refuses Pike, so the AFTER trigger never sees it.' },
      { label: 'kayak 5, Manta (In, December)', yes: false, why: 'Manta has no winter rate, so no rental is saved and its status stays In.' },
    ],
    look: "SELECT kayak_id, status FROM kayaks WHERE kayak_id IN (1, 2, 4, 5) AND status = 'Out' ORDER BY kayak_id",
    after: 'The AFTER trigger only sees rows that the INSTEAD OF trigger actually saved. Refused rentals never touch `kayaks`.',
  },
  flow: [['Kayak: In', 'a rental is saved', 'Kayak: Out'], ['Kayak: Out', 'returned, not in repair', 'Kayak: In'], ['Kayak: in repair', 'returned', 'stays in repair']],
  start: `CREATE OR ALTER TRIGGER trg_rentals_status ON rentals
AFTER INSERT, UPDATE AS
BEGIN
  SET NOCOUNT ON;
  UPDATE kayaks SET status = 'Out'
  WHERE kayak_id IN (SELECT i.kayak_id FROM inserted i
                     LEFT JOIN deleted d ON d.rental_id = i.rental_id
                     WHERE ____);

  UPDATE kayaks SET status = 'In'
  WHERE kayak_id IN (SELECT i.kayak_id FROM inserted i
                     JOIN deleted d ON d.rental_id = i.rental_id
                     WHERE ____)
    AND ____;
END`,
  hints: [
    'An `AFTER INSERT, UPDATE` trigger sees `inserted` and `deleted`. A brand-new rental has no matching row in `deleted`; a return changes `returned_at` from NULL to a value, and must not overwrite `Repair`.',
    'In the first UPDATE, check `d.rental_id IS NULL AND i.returned_at IS NULL`. In the second, check `d.returned_at IS NULL AND i.returned_at IS NOT NULL`, and guard `kayaks` so only `Out` kayaks become `In`.',
    "Fill the three blanks with `d.rental_id IS NULL AND i.returned_at IS NULL`, `d.returned_at IS NULL AND i.returned_at IS NOT NULL`, and `status = 'Out'`.",
  ],
  why: 'Because `trg_rentals_status` is an AFTER trigger, it runs only after the INSTEAD OF triggers have filtered the rows. Using `deleted` alongside `inserted` separates a new rental, a return, and a plain edit of hours.',
  solutionNotes: [
    'Make `trg_rentals_status`, or replace it. `AFTER INSERT, UPDATE`: the rows are already saved, the code adds what follows from them.',
    null,
    'No "rows affected" messages.',
    'First command, for kayaks that leave: write \'Out\' into `kayaks`.',
    'Which kayaks? The list in brackets: the `kayak_id` of the new or changed rows, `inserted`, called `i`.',
    'Beside each row, its old version from `deleted`, called `d`. `LEFT JOIN` keeps a row that has none: a new rental.',
    'No old row means a new rental, and an empty `returned_at` means the kayak has not come back. The list ends here.',
    null,
    'Second command, for kayaks that come back: write \'In\'.',
    'Again a list of kayaks, from the rows of `inserted`.',
    'A plain `JOIN`: a return is a change, so there is always an old row.',
    'A return: `returned_at` was empty before and has a value now. The list ends here.',
    'Only a kayak that is still \'Out\' is freed. One sent to repair keeps that status.',
    null,
  ],
  gaps: [
    { line: 1, text: 'AFTER INSERT, UPDATE', level: 'tiles', means: 'When the code runs: after the rows are written, for a new rental and for a change.', decoys: ['AFTER INSERT'] },
    { line: 4, text: "'Out'", level: 'type', means: 'The status of a kayak that has left.' },
    { line: 5, text: 'inserted', level: 'type', means: 'The table that holds the new and changed rows.' },
    { line: 6, text: 'LEFT JOIN', level: 'tiles', means: 'A join that keeps the rows with no old version.', decoys: ['JOIN'] },
    { line: 7, text: 'd.rental_id IS NULL', level: 'tiles', means: 'How you know that a rental is new.' },
    { line: 9, text: "'In'", level: 'type', means: 'The status of a kayak that is back.' },
    { line: 11, text: 'deleted', level: 'type', means: 'The table that holds the rows as they were.' },
    { line: 12, text: 'd.returned_at IS NULL AND i.returned_at IS NOT NULL', level: 'tiles', means: 'A return: empty before, filled now.', decoys: ['i.returned_at IS NULL'] },
    { line: 13, text: "status = 'Out'", level: 'tiles', means: 'Which kayaks may become free again.', decoys: ["status <> 'In'"] },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the trigger run: before or after the rental is saved?', why: 'It reacts to what was really saved.' },
    { from: 4, to: 7, question: 'Which kayaks do we mark Out? 1) the rental is new, 2) it has no return time.', why: 'A new rental means the boat has left.' },
    { from: 9, to: 12, question: 'Which kayaks came back? 1) the return time was empty, 2) now it is filled.', why: 'A return is a change of a rental, not a new one.' },
    { from: 13, to: 13, question: 'Which of these do we mark In? Only those that are still Out.', why: 'A broken boat must not look free.' },
  ],
  defence: [
    {
      question: 'How does the trigger tell a new rental from a return and from a change of the hours?',
      short: 'A new rental has no row in deleted. A return has returned_at empty in deleted and filled in inserted. Anything else changes no status.',
      answer: '`inserted` and `deleted` are matched by `rental_id`. No partner in `deleted` means an INSERT. A partner with `returned_at` NULL before and a value now means a return. A change of `hours` keeps `returned_at` NULL on both sides, so neither command picks the row.',
    },
    {
      question: 'One UPDATE returns two rentals, and one of the two kayaks has gone to repair. What happens?',
      short: 'The other kayak becomes In, the broken one stays Repair. The trigger works on all the rows at once, and status = Out keeps the broken one out of it.',
      answer: "The subquery lists both kayaks, because both rows are returns. `UPDATE kayaks ... WHERE kayak_id IN (...)` handles the whole list, and `AND status = 'Out'` leaves out the one in repair. A variable would hold only one of them and leave the other Out for ever.",
    },
    {
      question: 'Where else would a column have to follow another table, and what could you do instead of a trigger?',
      short: 'Stock after an order, a balance after a payment. A view could work the value out when it is read, then nothing can get out of step. Repair still has to be stored somewhere.',
      answer: 'Any stored copy of something that another table says can drift: stock and orders, a balance and payments, a counter of comments. A view (a saved query) computes it on reading and needs no trigger, at the price of computing it every time. Updating it from the app works until someone writes to the table by hand. The trigger runs for every change, in the same transaction as the change.',
    },
  ],
  conditions: [{
    title: 'Is the kayak still out on another rental?',
    intro: 'A stricter shop would ask one more thing before it marks a kayak In: is there NOT another open rental of the same kayak? `o` is any rental in the table, `i` the one that just came back.',
    looks: 'other',
    not: true,
    from: 'SELECT 1 FROM rentals o',
    table: { columns: ['rental_id', 'kayak_id', 'returned_at'], rows: [['1', '6', '2026-07-01 11:00'], ['7', '6', null], ['2', '1', '2026-06-20 13:00']] },
    lines: [
      { ask: 'Is it the same kayak?', left: 'o.kayak_id', op: '=', right: 'i.kayak_id', rights: ['i.customer_id'], lefts: ['o.customer_id'],
        why: 'Rental 1 came back with kayak 6. Only rentals of kayak 6 matter: rental 2 is kayak 1 and says nothing about kayak 6.',
        ops: { '<>': '`<>` asks about other kayaks. Rental 2 (kayak 1) would then count against kayak 6.' } },
      { ask: 'Is it another rental, not the one that just came back?', left: 'o.rental_id', op: '<>', right: 'i.rental_id',
        why: 'The returned rental 1 is in the table too. It must not count as a rental that still holds its kayak.',
        ops: { '=': '`=` finds rental 1 itself, the one that just came back, and never rental 7.' } },
      { ask: 'Is that rental still going on?', left: 'o.returned_at', op: 'IS NULL', lefts: ['i.returned_at'], rights: ['NULL'],
        why: 'Rental 7 has no return time, so kayak 6 is still out. A rental with a time (rental 2: 13:00) is over.',
        ops: { 'IS NOT NULL': '`IS NOT NULL` finds the finished rentals, the ones that no longer hold the kayak.', '=': 'Nothing equals NULL. A missing value is tested with `IS NULL`.' } },
    ],
  }],
  where: 'The pattern: compare before and after, then act only on the change that matters. For example, in a project office a task moves to Done, so its person becomes available, while a new deadline changes nothing; in an online shop an order becomes Paid, so the stock goes down, while a new delivery address changes nothing. In pandas: `both = new.merge(old, on="rental_id", suffixes=("", "_old"))`, then `back = both[both["returned_at_old"].isna() & both["returned_at"].notna()]`.',
  mistake: { wrong: 'any-update', text: 'Without checking `d.returned_at IS NULL AND i.returned_at IS NOT NULL`, any UPDATE on `rentals` looks like a return. Changing only `hours` flips a kayak that is still on the river back to `In`.' },
}
