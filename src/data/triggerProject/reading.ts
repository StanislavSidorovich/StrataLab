// The two steps of River Kayaks that are only read: the tables and the rows they start with. The rows shown here are the rows of
// `setup` in kayaks.ts (tests/triggerProject.test.ts reads them from the database and compares).
import type { ProjectStep, ReadStep } from './types'

const read = (id: string, title: string, rule: string, tables: string[], page: ReadStep): ProjectStep =>
  ({ id, title, rule, tables, trigger: '', solution: [], cases: [], wrong: [], read: page })

export const TABLES_STEP = read(
  'tables', 'The tables of the shop',
  'Before you write a rule, find out where the data is: which table holds what, and how the tables point at each other.',
  ['rentals', 'kayaks', 'customers', 'rates', 'vouchers'],
  {
    stage: 2,
    blocks: [
      {
        title: 'Five tables',
        text: [
          'A table holds rows. A primary key (PK) is the column that tells one row from another. A foreign key (FK) is a column that points at the key of another table: the database refuses a value that is not there.',
        ],
        schema: [
          { name: 'rentals', about: 'Who took which kayak, and when.', columns: [
            { name: 'rental_id', key: 'PK', note: 'the database numbers it' },
            { name: 'kayak_id', key: 'FK', note: 'points at kayaks' },
            { name: 'customer_id', key: 'FK', note: 'points at customers' },
            { name: 'start_at', note: 'day and time' },
            { name: 'hours' },
            { name: 'voucher_code', note: 'a discount code, may be empty' },
            { name: 'price' },
            { name: 'returned_at', note: 'empty while the kayak is out' },
          ] },
          { name: 'kayaks', about: 'The boats.', columns: [
            { name: 'kayak_id', key: 'PK' },
            { name: 'name' },
            { name: 'kind', note: 'single, double or sea' },
            { name: 'status', note: "'In', 'Out' or 'Repair'" },
          ] },
          { name: 'customers', about: 'The people.', columns: [{ name: 'customer_id', key: 'PK' }, { name: 'full_name' }] },
          { name: 'rates', about: 'The price of one hour.', columns: [
            { name: 'rate_id', key: 'PK' },
            { name: 'kind', note: 'single, double or sea' },
            { name: 'valid_from', note: 'first day' },
            { name: 'valid_to', note: 'last day, empty: no end' },
            { name: 'price_per_hour' },
          ] },
          { name: 'vouchers', about: 'The discount codes.', columns: [{ name: 'code', key: 'PK' }, { name: 'percent_off' }] },
        ],
      },
      {
        title: 'Why the data is split',
        table: { columns: ['Table', 'Why it is a table of its own'], rows: [
          ['rentals', 'One row for each time a kayak goes out. It points to the kayak and the customer.'],
          ['kayaks', 'Each boat once, with its name, kind and status.'],
          ['customers', 'Each person once, however often they rent.'],
          ['rates', 'One kind of kayak has different prices in different periods.'],
          ['vouchers', 'The list of codes that really exist, to check a typed code against.'],
        ] },
        after: ['`rentals` points to `kayaks`: one kayak is rented many times, so its name and status are stored once, and each rental keeps only the id of the kayak.'],
      },
      {
        title: 'What a trigger is made of',
        text: ['A trigger is code that the database runs by itself when a table changes. Every trigger in this project has the same parts.'],
        table: { columns: ['Part', 'In the code', 'What it answers'], rows: [
          ['Name', 'CREATE OR ALTER TRIGGER trg_...', 'What is it called? Run it again and it is replaced.'],
          ['Table', 'ON rentals', 'Changes of which table start it?'],
          ['Moment', 'INSTEAD OF or AFTER', 'In place of the command, or after it has saved?'],
          ['Command', 'INSERT, UPDATE', 'Which commands start it?'],
          ['Body', 'BEGIN ... END', 'What does it do? BEGIN opens the code, END closes it.'],
          ['New rows', 'inserted', 'What did this command bring? Only its own rows.'],
          ['Old rows', 'deleted', 'What was there before an UPDATE? Empty for an INSERT.'],
        ] },
      },
      {
        title: 'The triggers you will write',
        table: { columns: ['Kind', 'Rules', 'Who saves the rows'], rows: [
          ['INSTEAD OF INSERT', '1 to 4', 'Your code. The command itself saves nothing.'],
          ['INSTEAD OF UPDATE', '5', 'Your code. The command itself changes nothing.'],
          ['AFTER INSERT, UPDATE', '6', 'The command. Your code then changes another table.'],
        ] },
      },
      {
        title: 'Who points at whom',
        diagram: {
          boxes: [
            { id: 'rentals', title: 'rentals', rows: ['kayak_id', 'customer_id'] },
            { id: 'kayaks', title: 'kayaks', rows: ['kayak_id'] },
            { id: 'customers', title: 'customers', rows: ['customer_id'] },
          ],
          arrows: [{ from: 'rentals', to: 'kayaks', label: 'kayak_id' }, { from: 'rentals', to: 'customers', label: 'customer_id' }],
        },
        after: [
          'Only these two links are foreign keys. `voucher_code` and `kind` also match a column of another table (`vouchers.code`, `rates.kind`), but no key guards them. There your code has to look.',
          'A trigger can do what keys cannot: look at other tables and decide what is saved.',
        ],
      },
    ],
    quiz: [
      { question: 'A new row for `rentals` arrives. Where do you find out whether its kayak is in the shop?', options: [
        { text: 'In the new row itself', right: false, why: 'The new row has only the `kayak_id`, not the status of that kayak.' },
        { text: 'In `kayaks`, by the `kayak_id` of the new row', right: true, why: 'The status is a column of `kayaks`, so the two tables have to be matched on `kayak_id`.' },
        { text: 'In `rates`', right: false, why: '`rates` holds prices, not the boats.' },
      ] },
      { question: 'What stops a voucher code that is not in `vouchers`?', options: [
        { text: 'A foreign key', right: false, why: '`voucher_code` has no foreign key.' },
        { text: 'Nothing yet: your code has to check it', right: true, why: 'With no key, any text of up to 12 characters is accepted.' },
        { text: 'The primary key of `rentals`', right: false, why: 'That key only tells the rentals apart.' },
      ] },
    ],
  })

export const DATA_STEP = read(
  'data', 'The rows you test with',
  'Look at the rows the tables start with. Some of them are there to catch a mistake.',
  ['rentals', 'kayaks', 'customers', 'rates', 'vouchers'],
  {
    stage: 3,
    blocks: [
      {
        title: 'kayaks',
        table: { columns: ['kayak_id', 'name', 'kind', 'status'], rows: [
          ['1', 'Otter', 'single', 'In'], ['2', 'Heron', 'single', 'In'], ['3', 'Seal', 'double', 'In'],
          ['4', 'Pike', 'single', 'Repair'], ['5', 'Manta', 'sea', 'In'], ['6', 'Eel', 'single', 'Out'],
        ] },
        after: ['Pike is being repaired and Eel is on the river. A rental of either one must not be saved.'],
      },
      {
        title: 'rates',
        table: { columns: ['rate_id', 'kind', 'valid_from', 'valid_to', 'price_per_hour'], rows: [
          ['1', 'single', '2026-01-01', '2026-05-31', '8.00'], ['2', 'single', '2026-06-01', null, '10.00'],
          ['3', 'double', '2026-01-01', null, '15.00'], ['4', 'sea', '2026-04-01', '2026-10-31', '20.00'],
        ] },
        after: [
          'NULL means that there is no value. An empty `valid_to` is a rate with no end.',
          'Watch the borders: 31 May is the last day of the old single rate, 1 June the first day of the new one. The sea rate is only valid from April to October.',
        ],
      },
      {
        title: 'vouchers',
        table: { columns: ['code', 'percent_off'], rows: [['SUMMER10', '10'], ['FRIEND25', '25']] },
        after: ['Any other code is not a voucher.'],
      },
      {
        title: 'rentals and customers',
        table: { columns: ['rental_id', 'kayak_id', 'customer_id', 'start_at', 'hours', 'voucher_code', 'price', 'returned_at'], rows: [
          ['1', '6', '1', '2026-07-01 09:00', '2', null, '20.00', null],
          ['2', '1', '2', '2026-06-20 10:00', '3', null, '30.00', '2026-06-20 13:00'],
        ] },
        after: [
          'Rental 1 is open: `returned_at` is empty, so Eel is still out. Rental 2 is finished.',
          'The customers are 1 Rita Lopes, 2 Tomas Reis and 3 Ines Duarte. Every check starts from exactly these rows, so a new rental gets `rental_id` 3 or higher.',
        ],
      },
    ],
    quiz: [
      { question: 'A single kayak starts on 31 May at 18:30. What does one hour cost?', options: [
        { text: '8.00', right: true, why: 'The old rate is valid to 31 May, and that day counts until midnight.' },
        { text: '10.00', right: false, why: 'The new rate starts on 1 June.' },
        { text: 'Nothing: no rate is valid', right: false, why: 'Rate 1 covers 31 May.' },
      ] },
      { question: 'A sea kayak starts on 5 December. Which rate applies?', options: [
        { text: 'The sea rate, 20.00', right: false, why: 'It ends on 31 October.' },
        { text: 'No rate', right: true, why: 'No sea rate covers December, so there is no price.' },
        { text: 'The rate with no end', right: false, why: 'The rates with no end are for single and double kayaks.' },
      ] },
      { question: 'Which of these kayaks can go out now?', options: [
        { text: 'Pike', right: false, why: 'Pike is in repair.' },
        { text: 'Eel', right: false, why: 'Eel is out: rental 1 is open.' },
        { text: 'Seal', right: true, why: 'Its status is In.' },
      ] },
    ],
  })
