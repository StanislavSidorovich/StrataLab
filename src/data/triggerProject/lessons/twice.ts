// Step 4 of River Kayaks: comparing the rows of one command. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_seat_requests_insert ON seat_requests', 'Makes or replaces the trigger on `seat_requests`.'],
  ['INSTEAD OF INSERT AS', 'Runs in place of the INSERT, so the trigger can add a number to each row.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  INSERT INTO seat_requests (seat_no, guest, asked_by)', 'Saves every request, plus how many guests wanted that seat.'],
  ['  SELECT i.seat_no, i.guest,', 'Takes each row of `inserted`, under the short name `i`.'],
  ['         (SELECT COUNT(*) FROM inserted x WHERE x.seat_no = i.seat_no)', 'Reads `inserted` a second time, as `x`, and counts the rows that name the same seat as row `i`.'],
  ['  FROM inserted i;', '`inserted` holds all the rows of the command.'],
  ['END'],
])

export const TWICE: StepLesson = {
  example: {
    title: 'A concert hall notes how many guests asked for the same seat',
    setup: 'CREATE TABLE seat_requests (request_id INT IDENTITY(1,1) PRIMARY KEY, seat_no VARCHAR(6) NOT NULL, guest VARCHAR(30) NOT NULL, asked_by INT NULL);',
    ...example,
    then: "INSERT INTO seat_requests (seat_no, guest) VALUES ('A1', 'Lina'), ('B4', 'Omar'), ('A1', 'Sora'), ('C2', 'Mila');\nSELECT seat_no, guest, asked_by FROM seat_requests ORDER BY seat_no, guest;",
    expect: 'A1|Lina|2;A1|Sora|2;B4|Omar|1;C2|Mila|1',
    sees: 'Lina and Sora asked for seat A1 in the same command, so both rows got the number 2. Omar and Mila were alone on their seats and got 1. A trigger can compare the rows of one command with each other.',
  },
  guess: {
    prompt: 'The duplicate rule is in place, and one INSERT asks for four rentals. Which rows end up in `rentals`?',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES
  (1, 2, '2026-07-14T09:00:00', 1, NULL),
  (3, 1, '2026-07-14T09:00:00', 2, NULL),
  (3, 3, '2026-07-14T11:00:00', 1, NULL),
  (5, 2, '2026-07-14T09:00:00', 2, 'SUMMER10');`,
    rows: [
      { label: 'kayak 1, Otter for customer 2', yes: true, key: '1|2', why: 'Otter appears only once in the command and is in.' },
      { label: 'kayak 3, Seal for customer 1', yes: false, why: 'Seal is asked for twice in this INSERT, so neither row for Seal is saved.' },
      { label: 'kayak 3, Seal for customer 3', yes: false, why: 'Seal is asked for twice in this INSERT, so this row is left out too.' },
      { label: 'kayak 5, Manta for customer 2', yes: true, key: '5|2', why: 'Manta appears only once in the command and has a July rate.' },
    ],
    look: 'SELECT kayak_id, customer_id FROM rentals WHERE rental_id > 2 ORDER BY kayak_id',
    after: 'When two rows in one INSERT ask for the same kayak, both are dropped rather than picking one at random. The other rows of the command are unaffected.',
  },
  start: `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code, price)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, v.code,
         i.hours * r.price_per_hour * (100 - COALESCE(v.percent_off, 0)) / 100
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  JOIN rates r ON r.kind = k.kind
   AND r.valid_from <= CAST(i.start_at AS DATE)
   AND (r.valid_to IS NULL OR r.valid_to >= CAST(i.start_at AS DATE))
  LEFT JOIN vouchers v ON v.code = i.voucher_code
  WHERE k.status = 'In'
    AND ____;
END`,
  hints: [
    'Checking `kayaks` is not enough, because the kayak is still In for every row in the same INSERT. Count how many rows in `inserted` ask for the same kayak.',
    'Add a condition to WHERE that counts rows in `inserted` with the same `kayak_id`: `AND (SELECT COUNT(*) FROM inserted x WHERE x.… = i.…) = 1`.',
    'Add `AND (SELECT COUNT(*) FROM inserted x WHERE x.kayak_id = i.kayak_id) = 1` to the WHERE clause.',
  ],
  why: 'All rows of one INSERT see the same starting state of `kayaks`: a status does not change between them. Without comparing `inserted` with itself, two requests for the same kayak in one command would both pass and double-book it.',
  mistake: { wrong: 'not-compared', text: "Checking only `k.status = 'In'` lets every duplicate row through, because the kayak is still In while the INSERT runs. Both rows for the same kayak end up in `rentals`." },
}
