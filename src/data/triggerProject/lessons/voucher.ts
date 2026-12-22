// Step 2 of River Kayaks: a trigger that cleans an optional value with LEFT JOIN. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_runners_insert ON runners', 'Makes or replaces the trigger on `runners`.'],
  ['INSTEAD OF INSERT AS', 'Runs in place of the INSERT, so the trigger can fill in a value before saving.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  INSERT INTO runners (name, team_code, captain)', 'Saves the completed rows. `runner_id` is filled by IDENTITY.'],
  ['  SELECT i.name, i.team_code, t.captain', 'Takes `captain` from `teams`. When no team matches, there is nothing to take, so it is NULL.'],
  ['  FROM inserted i', '`inserted` holds all the rows of the command.'],
  ['  LEFT JOIN teams t ON t.team_code = i.team_code;', '`LEFT JOIN` keeps every row from `inserted`, even when no team matches or the code is NULL.'],
  ['END'],
])

export const VOUCHER: StepLesson = {
  example: {
    title: 'A race notes the captain of each runner\'s team',
    setup: "CREATE TABLE teams (team_code VARCHAR(10) PRIMARY KEY, captain VARCHAR(30) NOT NULL);\nCREATE TABLE runners (runner_id INT IDENTITY(1,1) PRIMARY KEY, name VARCHAR(30) NOT NULL, team_code VARCHAR(10) NULL, captain VARCHAR(30) NULL);\nINSERT INTO teams VALUES ('NORTH', 'Ida'), ('COAST', 'Raul');",
    ...example,
    then: "INSERT INTO runners (name, team_code) VALUES ('Eva', 'NORTH'), ('Tom', 'WEST'), ('Nia', NULL);\nSELECT name, captain FROM runners ORDER BY name;",
    expect: 'Eva|Ida;Nia|NULL;Tom|NULL',
    sees: 'All three runners were saved. Eva named a real team, so its captain Ida was noted. Tom named an unknown team and Nia named none, so their captain is NULL, and neither was dropped.',
  },
  guess: {
    prompt: 'With both rules in place, one INSERT asks for four kayaks. Which rows end up in `rentals`?',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES
  (2, 1, '2026-07-12T11:00:00', 1, 'SUMMER10'),
  (3, 2, '2026-07-12T11:00:00', 2, 'BOAT20'),
  (5, 3, '2026-07-12T11:00:00', 1, NULL),
  (6, 1, '2026-07-12T11:00:00', 2, 'FRIEND25');`,
    rows: [
      { label: 'kayak 2, Heron (In), voucher SUMMER10', yes: true, key: '2|SUMMER10', why: 'Heron is in and SUMMER10 is a real voucher, so the code is kept.' },
      { label: 'kayak 3, Seal (In), voucher BOAT20', yes: true, key: '3|NULL', why: 'Seal is in; BOAT20 is unknown, so it is saved with voucher_code NULL.' },
      { label: 'kayak 5, Manta (In), no voucher', yes: true, key: '5|NULL', why: 'A voucher is optional, so Manta goes out with voucher_code NULL.' },
      { label: 'kayak 6, Eel (Out), voucher FRIEND25', yes: false, why: 'A real voucher does not override step 1: Eel is already out.' },
    ],
    look: 'SELECT kayak_id, voucher_code FROM rentals WHERE rental_id > 2 ORDER BY kayak_id',
    after: 'A wrong or missing voucher never stops a rental; it only clears `voucher_code` to NULL. Step 1 still applies, so Eel is left out.',
  },
  start: `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, ____
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  ____
  WHERE k.status = 'In';
END`,
  hints: [
    'Join `vouchers` so every row from `inserted` stays even when no voucher matches, then save the code from `vouchers` instead of the one the user typed.',
    'Add `LEFT JOIN vouchers v ON v.… = i.…` after the `kayaks` join, and replace `i.voucher_code` in the SELECT with the matching column from `v`.',
    'Use `LEFT JOIN vouchers v ON v.code = i.voucher_code` and select `v.code` as the fifth column.',
  ],
  why: 'Not every bad value should reject a whole row. With `LEFT JOIN`, the database checks the code against `vouchers` and turns any unknown one into NULL in the same query. The rental still goes through, and `rentals` never stores a bogus code.',
  mistake: { wrong: 'inner-join', text: 'A plain `JOIN` only keeps rows that match a row in `vouchers`. Every rental with no voucher or an unknown code has no match, so those rows are silently dropped.' },
}
