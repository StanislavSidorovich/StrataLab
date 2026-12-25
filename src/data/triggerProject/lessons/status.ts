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
  guess: {
    prompt: 'All three triggers are active, and one INSERT asks for four kayaks. Which status changes to Out are saved?',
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
    'Makes `trg_rentals_status` on `rentals`, or replaces it. `AFTER INSERT, UPDATE AS` runs when the rows have been saved or changed.',
    null,
    'Switches off the "rows affected" messages of the trigger.',
    "Write to another table: in `kayaks`, set `status` to 'Out'.",
    'Only the kayaks whose `kayak_id` is `IN` a list. Build the list with a SELECT in brackets: `kayak_id` of the new or changed rows, `inserted`, under the name `i`.',
    '`LEFT JOIN` `deleted` (the rows as they were before) as `d`, matched by `rental_id`. A new rental has no old row, so `d` is NULL for it.',
    'Keep only new rentals (no old row: `d.rental_id` is NULL) that are still open (`returned_at` of `i` is NULL). Close the brackets and end the command.',
    null,
    "The second command: in `kayaks`, set `status` to 'In'.",
    'Again a list of `kayak_id` in brackets, from the rows of `inserted` as `i`.',
    'Join `deleted` as `d` by `rental_id`. A plain JOIN is right here: a return always has an old row.',
    'A return: in the old row `returned_at` was NULL, in the new row it `IS NOT NULL`. Close the brackets.',
    "And only a kayak that is still 'Out'. One that went to repair keeps its status.",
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
    { from: 1, to: 3, question: 'When does the code run?', why: 'This rule reacts to what was really saved.' },
    { from: 4, to: 7, question: 'Which kayaks have just gone out?', why: 'A new rental means the boat has left.' },
    { from: 9, to: 12, question: 'Which kayaks have just come back?', why: 'A return is a change of a rental, not a new one.' },
    { from: 13, to: 13, question: 'Which of them may become free again?', why: 'A broken boat must not look free.' },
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
  mistake: { wrong: 'any-update', text: 'Without checking `d.returned_at IS NULL AND i.returned_at IS NOT NULL`, any UPDATE on `rentals` looks like a return. Changing only `hours` flips a kayak that is still on the river back to `In`.' },
}
