// Rule 3 of River Kayaks: computing a value from a date-range table and an optional discount. The format: docs/trigger-project-format.md.
import { annotate } from '../../../core/annotated'
import type { StepLesson } from '../types'

const example = annotate([
  ['CREATE OR ALTER TRIGGER trg_stays_insert ON stays', 'Makes or replaces the trigger on `stays`.'],
  ['INSTEAD OF INSERT AS', 'Runs in place of the INSERT, so the trigger can look up the fee before saving.'],
  ['BEGIN'],
  ['  SET NOCOUNT ON;', 'No extra "rows affected" messages.'],
  ['  INSERT INTO stays (plate, entered_at, extra, fee)', 'Includes `fee`, which the trigger fills in. `stay_id` is filled by IDENTITY.'],
  ['  SELECT i.plate, i.entered_at, i.extra,', 'What the command sent, kept as it is.'],
  ['         t.day_fee + COALESCE(i.extra, 0)', '`COALESCE(x, 0)` gives `x`, or 0 when `x` is NULL. Without it, no extra would make the whole fee NULL.'],
  ['  FROM inserted i', '`inserted` holds all the rows of the command.'],
  ['  JOIN tariffs t', 'A plain JOIN leaves out any row that has no tariff for that day.'],
  ['    ON t.starts_on <= CAST(i.entered_at AS DATE)', '`CAST(... AS DATE)` drops the time of day, so evening times still match the date.'],
  ['   AND (t.ends_on IS NULL OR t.ends_on >= CAST(i.entered_at AS DATE));', '`ends_on IS NULL` means the tariff has no end date; parentheses keep the OR together.'],
  ['END'],
])

export const PRICE: StepLesson = {
  example: {
    title: 'A parking lot picks the daily tariff active when a car enters',
    setup: "CREATE TABLE tariffs (tariff_id INT PRIMARY KEY, starts_on DATE NOT NULL, ends_on DATE NULL, day_fee DECIMAL(6,2) NOT NULL);\nCREATE TABLE stays (stay_id INT IDENTITY(1,1) PRIMARY KEY, plate VARCHAR(10) NOT NULL, entered_at DATETIME NOT NULL, extra DECIMAL(6,2) NULL, fee DECIMAL(6,2) NULL);\nINSERT INTO tariffs VALUES (1, '2026-01-01', '2026-03-31', 5.00), (2, '2026-04-01', NULL, 7.00);",
    ...example,
    then: "INSERT INTO stays (plate, entered_at, extra) VALUES\n  ('AA-10', '2026-03-31T21:15:00', NULL),\n  ('BB-20', '2026-04-01T08:00:00', 2.50),\n  ('CC-30', '2025-12-20T10:00:00', NULL);\nSELECT plate, fee FROM stays ORDER BY plate;",
    expect: 'AA-10|5.00;BB-20|9.50',
    sees: 'AA-10 entered late on the last day of the old tariff and still got 5.00 because the time was dropped. BB-20 matched the tariff with no end and paid 2.50 extra. CC-30 had no tariff for 2025, so it was left out.',
  },
  brief: {
    task: 'Work out the price of each new rental and save it.',
    wrong: 'The price is empty, or whatever somebody typed.',
    need: 'Hours × the hourly rate for this kind of kayak on the start day, less the voucher percent. No rate: leave the row out.',
    how: 'Join `rates` by kind and by day, take the voucher with `LEFT JOIN`, and calculate in the `SELECT`.',
  },
  simple: 'Nobody types a price. The shop works it out: the hours, times the hourly price of this kind of kayak on the day the rental starts, less the discount of a real voucher. If there is no price for that day, the rental is not saved.',
  theory: [
    { text: 'Three words for the whole trigger: find, count, keep. Each part below is small.',
      table: { columns: ['Word', 'What it does', 'Which rows'], rows: [
        ['find', 'Puts beside each new row its kayak, the rate of that day and the voucher, if any.', 'The rows of this command.'],
        ['count', 'Works out the price: hours × rate, less the percent.', 'One price for each row.'],
        ['keep', 'Saves a row only if its kayak is In and a rate was found.', 'The others are left out, without an error.'],
      ] } },
    { text: 'What happens to one row in one run. You already know two parts: your trigger from rule 1 keeps only kayaks that are In, and your trigger from rule 2 saves a wrong code as empty. New are the rate by kind and day, and the sum. Think of a cinema ticket: the price depends on the day, and a coupon takes some off.',
      code: 'In, rate found → saved, priced\nno rate        → left out\nno or bad code → saved, 0% off' },
    { text: 'The skeleton: rule 2 with one more column and one more join.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals\nINSTEAD OF INSERT AS\nBEGIN\n  SET NOCOUNT ON;\n  INSERT INTO rentals (..., price)\n  -- how is the price worked out?\n  SELECT ..., ...\n  FROM inserted i\n  JOIN kayaks k ON ...\n  -- which rate fits this kayak on that day?\n  JOIN rates r ON ...\n  LEFT JOIN vouchers v ON v.code = i.voucher_code\n  WHERE ...;\nEND', outline: true },
    { text: '`CAST(x AS DATE)` keeps the day of x and drops the time. A date alone means midnight at the start of that day.',
      code: 'start 31 May 18:30, valid_to 31 May\nwith the time: 18:30 is after 00:00 → no rate\nas a date:     31 May is not after 31 May → rate 8.00' },
    { text: 'NULL means no value, and a comparison or a sum with NULL gives no answer. An empty `valid_to` needs `IS NULL`. `COALESCE(x, 0)` gives x, or 0 when x is NULL.',
      code: 'valid_to NULL → valid_to >= day is never true\nno voucher    → 100 - NULL is NULL → price lost' },
  ],
  story: {
    pairs: [['a rental', 'a car in a parking lot'], ['a rate from valid_from to valid_to', 'a tariff from starts_on to ends_on'], ['no voucher', 'no extra']],
    ask: 'The parking lot has no `kayaks` table. Which join of your trigger disappears?',
    answer: 'The join to `kayaks`. It was needed for the kind of the kayak and for its status. A car has neither, so the tariff is found by the date alone.',
  },
  quiz: [
    {
      question: 'A single kayak goes out on 31 May at 23:00 for 3 hours, past midnight. Which hourly price counts?',
      options: [
        { text: 'The new price, because the rental ends in June', right: false, why: 'The rule looks at the day the rental starts, not the day it ends.' },
        { text: 'Old for the first hour, new for the other two', right: false, why: 'One rental gets one rate, the price of its start day.' },
        { text: 'The old price, because the rental starts on 31 May', right: true, why: 'The start day decides, and `CAST` makes all of 31 May part of the old rate.' },
      ],
    },
    {
      question: 'Seal (15.00 an hour) goes out for 2 hours with a code that is not a voucher. What is the price?',
      options: [
        { text: '30.00', right: true, why: 'No voucher is found, so `percent_off` is NULL and `COALESCE` turns it into 0.' },
        { text: 'Empty (NULL), because the discount is unknown', right: false, why: 'That would happen without `COALESCE`: a number less NULL is NULL.' },
        { text: 'No price, the rental is left out', right: false, why: '`LEFT JOIN` keeps a rental that finds no voucher.' },
      ],
    },
    {
      question: 'The shop buys a kayak of a new kind, `tandem`, but nobody enters its hourly price. Somebody rents it. What happens?',
      options: [
        { text: 'It is saved with the price 0', right: false, why: 'No price is made up. With no rate the row finds no partner.' },
        { text: 'It is not saved, with no error', right: true, why: 'The plain `JOIN` to `rates` finds nothing for the row, so it is not selected.' },
        { text: 'It is saved at the price of a single kayak', right: false, why: 'The `JOIN` matches the kind exactly: a tandem rate or nothing.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is one command with four rentals on different days of the year, some with a voucher. The trigger is already in place and you write no code: tick the rows that end up in `rentals`.',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES
  (2, 1, '2026-05-31T19:00:00', 2, 'SUMMER10'),
  (3, 2, '2026-08-15T14:00:00', 2, NULL),
  (5, 3, '2026-03-15T10:00:00', 2, 'FRIEND25'),
  (5, 1, '2026-10-31T17:30:00', 1, 'NOPE');`,
    rows: [
      { label: 'kayak 2, Heron (single), 31 May 19:00, 2h, SUMMER10', yes: true, key: '2|14.40', why: '31 May is still on the 8.00 rate, and 10 percent off gives 14.40.' },
      { label: 'kayak 3, Seal (double), 15 Aug 14:00, 2h, no voucher', yes: true, key: '3|30.00', why: 'The double rate has no end date, and no voucher means 0 percent off.' },
      { label: 'kayak 5, Manta (sea), 15 Mar 10:00, 2h, FRIEND25', yes: false, why: 'The sea rate starts on 1 April, so there is no rate for 15 March.' },
      { label: 'kayak 5, Manta (sea), 31 Oct 17:30, 1h, voucher NOPE', yes: true, key: '5|20.00', why: '31 October is the last day of the sea rate, and an unknown voucher gives 0 percent off.' },
    ],
    look: 'SELECT kayak_id, price FROM rentals WHERE rental_id > 2 ORDER BY kayak_id',
    after: 'Casting `start_at` to `DATE` keeps the last day of a rate valid until midnight, and `COALESCE` turns a missing voucher into 0 percent off. A row with no matching rate is left out.',
  },
  start: `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code, price)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, v.code,
         ____
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  JOIN rates r ON ____
  LEFT JOIN vouchers v ON v.code = i.voucher_code
  WHERE k.status = 'In';
END`,
  hints: [
    'Join `rates` on the kayak kind and the start date (without the time of day), allowing a NULL `valid_to` as an open end. Use `COALESCE(x, 0)`, which gives 0 when `x` is NULL, so a missing voucher counts as 0 percent off.',
    'Add `JOIN rates r ON r.kind = k.kind AND r.valid_from <= CAST(i.start_at AS DATE) AND (r.valid_to IS NULL OR …)`, then compute `i.hours * r.price_per_hour * (100 - COALESCE(…, 0)) / 100`.',
    'Join with `r.valid_to >= CAST(i.start_at AS DATE)` inside the parentheses, and select `i.hours * r.price_per_hour * (100 - COALESCE(v.percent_off, 0)) / 100`.',
  ],
  why: 'Date ranges with a NULL end and timestamps with a time of day are two of the most common SQL traps. Casting to `DATE` keeps the last day whole until midnight, and `COALESCE` stops a missing voucher from turning the whole price into NULL.',
  solutionNotes: [
    'The same trigger again, with one more job: it replaces the version of rule 2.',
    null,
    'No "rows affected" messages.',
    'WHERE the values go: `price` is new. A column left out of this list would stay empty.',
    'WHAT goes there. The price is last: `hours` × `price_per_hour`, then `percent_off` taken off. `COALESCE(v.percent_off, 0)`: no voucher means 0 percent.',
    null,
    'The new rows of this command, called `i`.',
    'The kayak of each new row. It gives the status and also the `kind`, which decides the rate.',
    'The rates for that `kind`. A plain JOIN: a row with no rate is left out.',
    'The rate has started: its first day is the start day or earlier. `CAST` compares a day with a day.',
    'The rate has not ended: no end at all (`IS NULL`), or the last day is the start day or later. The brackets keep the OR together.',
    'The voucher, as in rule 2: the rental stays when there is none.',
    'Rule 1 still holds: only a kayak that is \'In\'.',
    null,
  ],
  continues: [6],
  gaps: [
    { line: 4, text: 'price', level: 'type', means: 'The column that is new in this rule.' },
    { line: 5, text: 'v.code', level: 'type', means: 'The code to save: the real one, or NULL.' },
    { line: 6, text: 'i.hours * r.price_per_hour', level: 'type', means: 'The cost before the discount.' },
    { line: 6, text: 'COALESCE(v.percent_off, 0)', level: 'tiles', means: 'The percent off, and 0 when there is no voucher.', decoys: ['v.percent_off'] },
    { line: 9, text: 'r.kind = k.kind', level: 'tiles', means: 'Which rates fit this kayak.' },
    { line: 10, text: 'CAST(i.start_at AS DATE)', level: 'type', means: 'The day the rental starts, without the time.' },
    { line: 11, text: 'r.valid_to IS NULL', level: 'tiles', means: 'A rate with no end.' },
    { line: 11, text: 'r.valid_to >= CAST(i.start_at AS DATE)', level: 'tiles', means: 'The last day of the rate counts as a whole day.', decoys: ['r.valid_to >= i.start_at'] },
    { line: 12, text: 'LEFT JOIN', level: 'tiles', means: 'A join that keeps the rows with no match.', decoys: ['JOIN'] },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the trigger run, and for which command?', why: 'It is your trigger from rule 2, which saves a wrong voucher code as empty, with one more job.' },
    { from: 4, to: 6, question: 'What do we save? 1) the new row, 2) the real voucher code, 3) the price.', why: 'The price is worked out here, nobody types it.' },
    { from: 7, to: 8, question: 'Where do the new rows come from, and what kind is each kayak?', why: 'The kind of the kayak decides the price.' },
    { from: 9, to: 11, question: 'Which rate fits? 1) same kind, 2) it has started, 3) it has not ended.', why: 'One kind has different prices in different periods.' },
    { from: 12, to: 12, question: 'Is the voucher code real?', why: 'As in your trigger from rule 2. A rental without a voucher must stay.' },
    { from: 13, to: 13, question: 'Which rows do we save? Only those whose kayak is In.', why: 'The test of your trigger from rule 1 still holds.' },
  ],
  defence: [
    {
      question: 'Why is the start time cut to a date, and why is `valid_to IS NULL` written apart?',
      short: 'valid_to is a day: without CAST the evening of the last day is already too late. A comparison with NULL is never true, so the open end needs its own test.',
      answer: 'A date compared with a date and time means midnight at the start of that day, so 18:30 on the last day would be after it. `CAST` compares day with day. `valid_to >= x` is not true when `valid_to` is NULL, so `IS NULL OR` lets the rate with no end through. The brackets keep the `OR` from mixing with the `AND`.',
    },
    {
      question: 'What would happen if two rates of the same kind covered the same day?',
      short: 'The join would find both, and one rental would be saved twice with two prices. The rates must not overlap, and something else has to guard that.',
      answer: 'A join gives one result row per match, so the trigger would insert the rental once for each rate. This trigger trusts the `rates` table. Keeping periods apart is a rule of its own, for a trigger on `rates`.',
    },
    {
      question: 'Where else could the price be worked out, and why is it a trigger here?',
      short: 'A view could work it out when it is read, but an old price would change when the rate changes. The app could, but an import would skip it. The trigger writes the price once, at the moment of the rental.',
      answer: 'A computed column cannot read the rate from another table (short of a function). A view (a saved query) could, but then an old rental would get a new price when a rate is edited. The app could send the price, but it can be wrong or missing. The trigger takes the rate of that day and stores the result for every `INSERT`.',
    },
  ],
  where: 'The pattern: pick the line of a price list that was valid on that day, then calculate from it. For example, a project office costs a day of work with the hourly cost the person had on that date; an online shop prices an order by the price list of the order day, so a later price change leaves it alone. In pandas, when `new` already has the columns `kind` and `day`: `m = new.merge(rates, on="kind")`, then `m = m[(m["valid_from"] <= m["day"]) & (m["valid_to"].isna() | (m["day"] <= m["valid_to"]))]`.',
  mistake: { wrong: 'no-open-end', text: '`BETWEEN r.valid_from AND r.valid_to` fails whenever `valid_to` is NULL, because comparing a date with NULL is never true. Every rental under an open-ended rate is left out.' },
}
