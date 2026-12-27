// Rule 2 of River Kayaks: a trigger that cleans an optional value with LEFT JOIN. The format: docs/trigger-project-format.md.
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
  brief: {
    task: 'A rental may come with a voucher code. Keep the code only when it is a real voucher.',
    wrong: 'A typo such as `WINTER99` is stored as if it were a discount.',
    need: 'An unknown or empty code: the rental is still saved, with `voucher_code` NULL (no value).',
    how: '`LEFT JOIN vouchers`, and save the code found there, not the code that was typed.',
  },
  simple: 'A discount code never stops a rental. A real code is kept with the rental. A wrong or missing one is simply not written down.',
  theory: [
    { text: 'The skeleton: the trigger of rule 1 with one new join and one changed value.',
      code: 'CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals\nINSTEAD OF INSERT AS\nBEGIN\n  SET NOCOUNT ON;\n  INSERT INTO rentals (...)\n  -- which code do we save: typed or found?\n  SELECT ...\n  FROM inserted i\n  -- as in rule 1\n  JOIN kayaks k ON ...\n  -- what if there is no such voucher?\n  ... JOIN vouchers v ON ...\n  -- as in rule 1\n  WHERE ...;\nEND', outline: true },
    { text: '`JOIN` keeps only rows that find a partner. `LEFT JOIN` keeps every row on its left and gives NULL where nothing was found.',
      code: 'WINTER99, JOIN      → no partner → the rental is lost\nWINTER99, LEFT JOIN → v.code is NULL → saved' },
  ],
  story: {
    pairs: [['a rental', 'a runner in a race'], ['a voucher code', 'a team code'], ['save the found code', 'save the captain of the found team']],
    ask: 'A runner names a team that does not exist. What is saved in `captain`, and is the runner saved?',
    answer: 'The runner is saved, with `captain` NULL. `LEFT JOIN` keeps the row and finds nothing to take.',
  },
  quiz: [
    {
      question: 'Seal is In. Tomas rents it and types `SUMER10`, with one M. What is saved?',
      options: [
        { text: 'The rental, with `SUMER10` as its code', right: false, why: 'The trigger saves the code it found in `vouchers`, not the text that was typed.' },
        { text: 'The rental, with the code left empty (NULL)', right: true, why: 'There is no such voucher, so `v.code` is NULL, and `LEFT JOIN` keeps the row.' },
        { text: 'Nothing, because the code is wrong', right: false, why: '`LEFT JOIN` keeps a row that finds no voucher.' },
      ],
    },
    {
      question: 'Somebody writes `JOIN` instead of `LEFT JOIN`. Which rentals of kayaks that are In get lost?',
      options: [
        { text: 'Those with a wrong code, but not those with no code', right: false, why: 'A rental with no code finds no voucher either: NULL matches nothing.' },
        { text: 'None of them, only the code becomes empty', right: false, why: 'That is what `LEFT JOIN` does. `JOIN` keeps only rows with a partner.' },
        { text: 'Those with a wrong code and those with no code', right: true, why: 'Both find no row in `vouchers`, and `JOIN` keeps only rows that find one.' },
      ],
    },
    {
      question: 'A rental may also name a guide. A name that is not in the table `guides` should be left empty. What do you do?',
      options: [
        { text: 'Add a `LEFT JOIN` to `guides` and save the name found there', right: true, why: 'The same move as with the voucher: the value is cleaned and the row stays.' },
        { text: 'Add a `JOIN` to `guides` and save the typed name', right: false, why: 'Rentals with no guide would be lost.' },
        { text: 'Add a `WHERE` that keeps only known guides', right: false, why: 'That refuses the rental. The wish is to keep it and clear the name.' },
      ],
    },
  ],
  guess: {
    prompt: 'This is one command with four new rentals, some with a discount code typed at the counter. The trigger is already in place and you write no code: tick the rows that end up in `rentals`.',
    statement: `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES
  (2, 1, '2026-07-12T11:00:00', 1, 'SUMMER10'),
  (3, 2, '2026-07-12T11:00:00', 2, 'BOAT20'),
  (5, 3, '2026-07-12T11:00:00', 1, NULL),
  (6, 1, '2026-07-12T11:00:00', 2, 'FRIEND25');`,
    rows: [
      { label: 'kayak 2, Heron (In), voucher SUMMER10', yes: true, key: '2|SUMMER10', why: 'Heron is in and SUMMER10 is a real voucher, so the code is kept.' },
      { label: 'kayak 3, Seal (In), voucher BOAT20', yes: true, key: '3|NULL', why: 'Seal is in; BOAT20 is unknown, so it is saved with voucher_code NULL.' },
      { label: 'kayak 5, Manta (In), no voucher', yes: true, key: '5|NULL', why: 'A voucher is optional, so Manta goes out with voucher_code NULL.' },
      { label: 'kayak 6, Eel (Out), voucher FRIEND25', yes: false, why: 'A real voucher does not override the first rule: Eel is already out.' },
    ],
    look: 'SELECT kayak_id, voucher_code FROM rentals WHERE rental_id > 2 ORDER BY kayak_id',
    after: 'A wrong or missing voucher never stops a rental; it only clears `voucher_code` to NULL. The first rule still applies, so Eel is left out.',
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
  solutionNotes: [
    'The same trigger as in rule 1: `CREATE OR ALTER` replaces the old version with this one.',
    null,
    'No "rows affected" messages.',
    'WHERE the values go: the same five columns.',
    'WHAT goes there. Only the fifth is new: `v.code`, the code found in `vouchers`. With no match it is NULL, so a wrong code is never stored.',
    'The new rows of this command, called `i`.',
    'The kayak of each new row, as in rule 1.',
    '`LEFT JOIN`: look for the typed code among the real vouchers, and keep the rental when there is none.',
    'Rule 1 still holds: only a kayak that is \'In\'.',
    null,
  ],
  gaps: [
    { line: 4, text: 'voucher_code', level: 'type', means: 'The column of `rentals` that keeps the code.' },
    { line: 5, text: 'v.code', level: 'tiles', means: 'The code to save: from the table of real codes.', decoys: ['i.voucher_code'] },
    { line: 6, text: 'inserted', level: 'type', means: 'The table that holds the new rows.' },
    { line: 7, text: 'k.kayak_id = i.kayak_id', level: 'type', means: 'Which kayak belongs to which new row.' },
    { line: 8, text: 'LEFT JOIN', level: 'tiles', means: 'A join that keeps the rows with no match.', decoys: ['JOIN'] },
    { line: 8, text: 'v.code = i.voucher_code', level: 'tiles', means: 'When a voucher belongs to a new row.', decoys: ['v.code <> i.voucher_code'] },
    { line: 9, text: "k.status = 'In'", level: 'tiles', means: 'The test of the first rule.' },
  ],
  blocks: [
    { from: 1, to: 3, question: 'When does the trigger run, and for which command?', why: 'It is your trigger from rule 1, which saves only kayaks that are In, with one more job.' },
    { from: 4, to: 5, question: 'What do we save, and which voucher code goes with it?', why: 'One value is now taken from the list of real codes.' },
    { from: 6, to: 7, question: 'Where do the new rows come from, and where is the status of each kayak?', why: 'The test of your trigger from rule 1 needs it.' },
    { from: 8, to: 8, question: 'Is the voucher code real?', why: 'A code is real only if it is in the list. A rental without one must stay.' },
    { from: 9, to: 9, question: 'Which rows do we save? Only those whose kayak is In.', why: 'The voucher does not change the test from rule 1.' },
  ],
  defence: [
    {
      question: 'Why `LEFT JOIN` and not `JOIN`? Think of a rental with no voucher.',
      short: 'JOIN keeps only rows that find a voucher. An empty or unknown code finds none, so the rental would be lost. LEFT JOIN keeps it.',
      answer: 'NULL is not equal to anything, not even to another NULL, so a rental with no code never matches. `JOIN` would drop it, and the rule says a voucher is optional. `LEFT JOIN` keeps the row and gives NULL in the columns of `v`.',
    },
    {
      question: 'Why does the trigger save `v.code` and not `i.voucher_code`?',
      short: 'i.voucher_code is what was typed, even a wrong code. v.code exists only when the code is real, else it is NULL.',
      answer: '`i.voucher_code` is the text the user sent. `v.code` comes from the list of real vouchers: it is the same code when there is a match and NULL when there is none. One column does the cleaning, with no `IF` and no second `UPDATE`.',
    },
    {
      question: 'Where else could this rule be kept, and why is it a trigger here?',
      short: 'A foreign key on voucher_code would keep wrong codes out, but with an error that stops the whole command. The rule wants the rental saved without the code, so a trigger does it.',
      answer: 'A foreign key (a column that must match a key of another table) is the simplest guard and allows NULL. But it refuses an unknown code with an error, and the good rows of the same command are lost with it. The app could clean the code, but an import would skip it. The trigger changes the value and lets the rental through.',
    },
  ],
  where: 'The pattern: look up an optional value in a list, keep it if it is there, and keep the row either way. For example, a project office records the hours of a time sheet even when its cost code is unknown, with the code left empty; an online shop takes an order with a mistyped promo code, at the full price. In pandas: `m = new.merge(vouchers, left_on="voucher_code", right_on="code", how="left")`, then `m["voucher_code"] = m["code"]`.',
  mistake: { wrong: 'inner-join', text: 'A plain `JOIN` only keeps rows that match a row in `vouchers`. Every rental with no voucher or an unknown code has no match, so those rows are silently dropped.' },
}
