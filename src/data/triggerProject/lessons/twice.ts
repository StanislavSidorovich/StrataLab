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
  brief: {
    task: 'One command must not rent the same kayak twice.',
    wrong: 'Two rows ask for Otter, both see it In, and both are saved: two people, one boat.',
    need: 'When two or more rows of one command ask for one kayak, save none of them. Save the other rows.',
    how: 'Count in `inserted` how many rows ask for the same kayak, and keep a row only when it is alone.',
  },
  simple: 'One command cannot give the same kayak to two rentals. If two or more rows ask for one kayak, none of them is saved. The other rows are saved as usual.',
  theory: [
    { text: 'Three words for the whole trigger: price, free, alone. It looks long, but only one line is new.',
      table: { columns: ['Word', 'What it does', 'Which rows'], rows: [
        ['price', 'Your trigger from rule 3: finds the rate and works out the price.', 'Each row of the command.'],
        ['free', 'Your test from rule 1: the kayak is In.', 'Rows for a busy or broken kayak go.'],
        ['alone', 'New: counts the rows of the command that ask for the same kayak.', 'All rows of a kayak asked for twice go.'],
      ] } },
    { text: 'What happens in one run. A row must pass every word. Think of one booking form for a group: if two guests pick the same seat, both picks are sent back, and the other seats are booked.',
      code: 'Otter once, In    → saved\nOtter twice       → both left out\nSeal twice, Heron → only Heron' },
    { text: 'The skeleton: rule 3 with one more question at the end.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals\nINSTEAD OF INSERT AS\nBEGIN\n  SET NOCOUNT ON;\n  INSERT INTO rentals (...)\n  SELECT ...\n  FROM inserted i\n  -- the joins of rules 1 to 3\n  ...\n  -- is the kayak In?\n  WHERE ...\n    AND (SELECT ... FROM inserted x WHERE ...)\n        -- how many rows may ask for one kayak?\n        ...;\nEND', outline: true },
    { text: 'The same table can be read twice in one query, under two names. `i` is the row we are deciding about, `x` is all rows of the command.',
      code: 'rows of the command: Otter, Otter, Heron\nfor the first Otter → x finds 2 rows → left out\nfor Heron           → x finds 1 row  → saved' },
  ],
  story: {
    pairs: [['two rows ask for one kayak', 'two guests ask for one seat'], ['leave both rows out', 'save both rows, with the count']],
    ask: 'The concert hall only writes the count down. What would you change to refuse the seats asked for twice?',
    answer: 'Move the count from the `SELECT` list to `WHERE` and keep the rows where it is 1. That is what your trigger does.',
  },
  quiz: [
    {
      question: 'One command has three rows: Otter, Otter and Heron, all free. How many rentals are saved?',
      options: [
        { text: 'Two: one for Otter and one for Heron', right: false, why: 'The trigger does not choose a winner: both rows for Otter are left out.' },
        { text: 'One: only Heron', right: true, why: 'Otter is asked for twice, so both its rows go. Heron is alone and stays.' },
        { text: 'None: the command is refused', right: false, why: 'There is no error and no `ROLLBACK`. The row for Heron is saved.' },
      ],
    },
    {
      question: 'Two rows of one command ask for Manta: one in July, one in December, when Manta has no price. What is saved for Manta?',
      options: [
        { text: 'The July rental, since December cannot be saved anyway', right: false, why: 'The count reads `inserted`, all rows of the command, also those another test drops. It finds 2.' },
        { text: 'Both rentals, the December one with no price', right: false, why: 'With no rate the December row is dropped, and the count of 2 drops the July row.' },
        { text: 'Nothing', right: true, why: 'The July row counts 2 rows for Manta in `inserted`, and the December row finds no rate.' },
      ],
    },
    {
      question: 'Why does the trigger count the rows in `inserted` and not in `rentals`?',
      options: [
        { text: 'The new rows are not in `rentals` yet, so it could not see them', right: true, why: 'The command of the user has not saved anything. Only `inserted` holds both rows.' },
        { text: 'Counting in `rentals` would be much slower', right: false, why: 'Speed is not the point here: the count would be wrong.' },
        { text: 'A trigger may not read its own table', right: false, why: 'It may. The new rows are just not there yet.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is one command with four rentals, and two of them ask for the same kayak. The trigger is already in place and you write no code: tick the rows that end up in `rentals`.',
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
    'The same trigger again: it replaces the version of rule 3.',
    null,
    'No "rows affected" messages.',
    'WHERE the values go: the six columns of rule 3.',
    'WHAT goes there, as in rule 3: four values of the new row, the real voucher code, the price.',
    null,
    'The new rows of this command, called `i`.',
    'The kayak of each new row.',
    'The rates for its `kind`.',
    'The rate has started.',
    'The rate has not ended, or has no end.',
    'The voucher, if there is one.',
    'Rule 1 still holds: only a kayak that is \'In\'.',
    'New: read `inserted` again, as `x`, and count the rows that ask for the kayak of row `i`. Keep the row only when the count is 1: itself.',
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
    { from: 1, to: 3, question: 'When does the trigger run, and for which command?', why: 'It is your trigger from rule 3, which works out the price, with one more test.' },
    { from: 4, to: 6, question: 'What do we save? 1) the new row, 2) the real voucher code, 3) the price.', why: 'As in your trigger from rule 3.' },
    { from: 7, to: 8, question: 'Where do the new rows come from, and what kayak is each?', why: 'The status and the kind of the kayak are needed.' },
    { from: 9, to: 11, question: 'Which rate fits the day?', why: 'As in your trigger from rule 3, which works out the price.' },
    { from: 12, to: 12, question: 'Is the voucher code real?', why: 'As in your trigger from rule 2, which saves a wrong code as empty.' },
    { from: 13, to: 13, question: 'Is the kayak In?', why: 'The test of your trigger from rule 1, which keeps only kayaks that are in the shop.' },
    { from: 14, to: 14, question: 'Which rows do we save? Only a row that alone asks for its kayak.', why: 'The rows of one command all see the same tables, so they have to be compared with each other.' },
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
  conditions: [{
    title: 'If a shop booked by the hour: does another booking of this kayak overlap?',
    intro: 'Not part of this rule, but the usual next question. There is a table of bookings with a start and an end hour. `i` is the new booking, `o` any booking already there.',
    looks: 'other',
    from: 'SELECT 1 FROM bookings o',
    table: { columns: ['booking_id', 'kayak_id', 'start_hour', 'end_hour'], rows: [['1', '3', '10', '12'], ['2', '3', '12', '13']] },
    lines: [
      { ask: 'Is it the same kayak?', left: 'o.kayak_id', op: '=', right: 'i.kayak_id', lefts: ['o.booking_id'], rights: ['i.booking_id'],
        why: 'A booking of kayak 1 cannot clash with one of kayak 3.' },
      { ask: 'Is it another booking?', left: 'o.booking_id', op: '<>', right: 'i.booking_id',
        why: 'The new booking is compared with the other ones. Booking 1 against itself (10 to 12) would always clash.',
        ops: { '=': '`=` finds only the booking itself, so it would always clash with itself.' } },
      { ask: 'Does the other one start before this one ends?', left: 'o.start_hour', op: '<', right: 'i.end_hour', rights: ['i.start_hour'], lefts: ['o.end_hour'],
        why: 'Take a new booking from 11 to 12 and booking 1 (10 to 12): 10 is before 12, so they can meet.',
        ops: { '<=': 'Booking 2 starts at 12. For a new booking that ends at 12, `<=` says 12 <= 12 is true: two bookings that only touch would be refused.' } },
      { ask: 'Does the other one end after this one starts?', left: 'o.end_hour', op: '>', right: 'i.start_hour',
        why: 'A booking that is over before the new one begins does not clash: booking 1 ends at 12, a new one from 13 is free.',
        ops: { '>=': 'Booking 1 ends at 12. For a new booking that starts at 12, `>=` says 12 >= 12 is true: two bookings that only touch would be refused.' } },
    ],
  }],
  where: 'The pattern: compare the rows of one command with each other, not only with the table. For example, a project office imports a plan where one room is booked twice for the same hour, and holds both rows back for a person to decide; an online shop finds one order number twice in a file and loads neither line. In pandas: `ok = new[~new.duplicated("kayak_id", keep=False)]`, where `keep=False` marks every copy, not only the second.',
  mistake: { wrong: 'not-compared', text: "Checking only `k.status = 'In'` lets every duplicate row through, because the kayak is still In while the INSERT runs. Both rows for the same kayak end up in `rentals`." },
}
