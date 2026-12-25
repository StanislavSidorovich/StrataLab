// Rule 4 of River Kayaks: comparing the rows of one command. The format: docs/trigger-project-format.md.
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
  solutionNotes: [
    'The same trigger, extended: it replaces `trg_rentals_insert` on `rentals` and still runs `INSTEAD OF INSERT`.',
    null,
    'Switches off the "rows affected" messages of the trigger.',
    'Save into `rentals` six columns: `kayak_id`, `customer_id`, `start_at`, `hours`, `voucher_code`, `price`.',
    'Six values: the first four from the new row `i`, the code from `vouchers` (`v`), then the price: `hours` times `price_per_hour` of the rate `r`, times (100 minus `percent_off`), divided by 100. `COALESCE(x, 0)` gives x, or 0 when x is NULL.',
    null,
    'Read all the new rows from `inserted`, under the short name `i`.',
    'Join `kayaks` as `k` on the kayak of the new row.',
    'Join `rates` as `r`: the rate is for the same `kind` as the kayak.',
    'And the rate has begun: `valid_from` is the start day or earlier. `CAST(x AS DATE)` keeps the day of x and drops the time.',
    'And it has not ended: `valid_to` is NULL (no end) or is the start day or later. Put the OR in brackets.',
    '`LEFT JOIN` `vouchers` as `v`, its `code` against the `voucher_code` of the new row.',
    "The first rule again: only a kayak whose `status` is 'In'.",
    'The new rule: count the rows of this command that ask for the same kayak. Read `inserted` a second time, as `x`, and compare `kayak_id`. Keep the row only when the count is 1, that is, the row itself.',
    null,
  ],
  continues: [6],
  gaps: [
    { line: 6, text: 'COALESCE(v.percent_off, 0)', level: 'type', means: 'The percent off, and 0 when there is no voucher.' },
    { line: 7, text: 'inserted', level: 'type', means: 'The table that holds the new rows.' },
    { line: 12, text: 'LEFT JOIN', level: 'type', means: 'A join that keeps the rows with no match.' },
    { line: 13, text: "k.status = 'In'", level: 'type', means: 'The test of the first rule.' },
    { line: 14, text: 'COUNT(*)', level: 'type', means: 'How many rows there are.' },
    { line: 14, text: 'inserted', level: 'tiles', means: 'The rows of this command, read a second time.', decoys: ['rentals'] },
    { line: 14, text: 'x.kayak_id = i.kayak_id', level: 'tiles', means: 'Which rows count as asking for the same thing.', decoys: ['x.customer_id = i.customer_id'] },
    { line: 14, text: '= 1', level: 'tiles', means: 'How many rows may ask for one kayak, the row itself included.', decoys: ['<= 2'] },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the code run?', why: 'The same trigger as before, with one more job.' },
    { from: 4, to: 6, question: 'What do we save, and what does it cost?', why: 'The price is worked out here, the user never types it.' },
    { from: 7, to: 8, question: 'Which rows came in, and what kayak is each?', why: 'The first rule needs the kayak.' },
    { from: 9, to: 11, question: 'Which price is valid on that day?', why: 'The third rule stays.' },
    { from: 12, to: 12, question: 'Is there a discount?', why: 'A rental without a voucher must stay.' },
    { from: 13, to: 13, question: 'Is the kayak in the shop?', why: 'The first rule still holds.' },
    { from: 14, to: 14, question: 'Is this kayak asked for only once in the command?', why: 'The rows of one command must be compared with each other.' },
  ],
  defence: [
    {
      question: 'The kayak is checked to be In. Why is that not enough to stop two rows for one kayak?',
      short: 'All rows of one command see the same kayaks table. Nothing has changed yet, so both rows find the kayak In.',
      answer: 'A trigger runs once for the whole command, and its `SELECT` reads all the new rows against the tables as they are now. No row of the command has made the kayak Out yet. So the rows have to be compared with each other: the second read of `inserted`, as `x`, does that.',
    },
    {
      question: 'Two people send two separate INSERT commands for the same kayak, one after the other. Does this rule stop the second one?',
      short: "No. It compares the rows of one command only. The second command is stopped by another rule: a saved rental has to make the kayak Out, which the status rule does.",
      answer: "`inserted` holds the rows of one command. The second command has only its own row, so the count is 1. What stops it is the first rule together with the last one: the first rental makes the kayak 'Out', and the second command then finds it not 'In'. Two sessions sending their commands at the very same moment need locking, which is outside this project.",
    },
    {
      question: 'Where else would you have to compare the rows of one command with each other, and what other tool could do the job?',
      short: 'Wherever one command can bring two rows that clash: two bookings of one seat, two payments with one number. A UNIQUE constraint also stops them, but with an error that undoes the good rows too.',
      answer: 'Any import of many rows can hold its own clashes: two bookings of a seat, two sign-ups with one email, two payments with one reference. Checking each row against the table misses them, because neither is in the table yet. A `UNIQUE` constraint (no two rows may hold the same value) is simpler and safer, but it fails the whole command. The trigger is the choice when the other rows must still be saved.',
    },
  ],
  mistake: { wrong: 'not-compared', text: "Checking only `k.status = 'In'` lets every duplicate row through, because the kayak is still In while the INSERT runs. Both rows for the same kayak end up in `rentals`." },
}
