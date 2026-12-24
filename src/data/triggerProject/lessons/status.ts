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
  mistake: { wrong: 'any-update', text: 'Without checking `d.returned_at IS NULL AND i.returned_at IS NOT NULL`, any UPDATE on `rentals` looks like a return. Changing only `hours` flips a kayak that is still on the river back to `In`.' },
}
