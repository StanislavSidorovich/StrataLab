// "River Kayaks": a rental shop whose rules are kept by triggers, one rule per step. Tables, rules, cases, reference solutions and
// typical wrong answers. Two steps that are only read (reading.ts) come before the six rules. Every solution passes the cases of its own step and of all earlier ones, every wrong answer fails at least
// one case of its step, on SQL Server 2025 and on Lab's interpreter (tests/triggerProject.test.ts). A case is never bent to fit Lab:
// where the two differ, the interpreter is what changes. The texts of a step: lessons/<step id>.ts.
import { CASE_SITUATIONS, STEP_WORDS } from './kayaksWords'
import { DATA_STEP, TABLES_STEP } from './reading'
import type { ProjectStep, TriggerProject } from './types'

const setup = `
CREATE TABLE customers (customer_id INT IDENTITY(1,1) PRIMARY KEY, full_name VARCHAR(60) NOT NULL);
CREATE TABLE kayaks (
  kayak_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, kind VARCHAR(10) NOT NULL,
  status VARCHAR(10) NOT NULL CHECK (status IN ('In', 'Out', 'Repair')));
CREATE TABLE rates (
  rate_id INT PRIMARY KEY, kind VARCHAR(10) NOT NULL, valid_from DATE NOT NULL, valid_to DATE NULL,
  price_per_hour DECIMAL(6,2) NOT NULL);
CREATE TABLE vouchers (code VARCHAR(12) PRIMARY KEY, percent_off INT NOT NULL);
CREATE TABLE rentals (
  rental_id INT IDENTITY(1,1) PRIMARY KEY,
  kayak_id INT NOT NULL REFERENCES kayaks(kayak_id),
  customer_id INT NOT NULL REFERENCES customers(customer_id),
  start_at DATETIME NOT NULL, hours INT NOT NULL,
  voucher_code VARCHAR(12) NULL, price DECIMAL(8,2) NULL, returned_at DATETIME NULL);
INSERT INTO customers (full_name) VALUES ('Rita Lopes'), ('Tomas Reis'), ('Ines Duarte');
INSERT INTO kayaks VALUES (1,'Otter','single','In'), (2,'Heron','single','In'), (3,'Seal','double','In'),
  (4,'Pike','single','Repair'), (5,'Manta','sea','In'), (6,'Eel','single','Out');
INSERT INTO rates VALUES (1,'single','2026-01-01','2026-05-31',8.00), (2,'single','2026-06-01',NULL,10.00),
  (3,'double','2026-01-01',NULL,15.00), (4,'sea','2026-04-01','2026-10-31',20.00);
INSERT INTO vouchers VALUES ('SUMMER10',10), ('FRIEND25',25);
INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code, price, returned_at) VALUES
  (6, 1, '2026-07-01T09:00:00', 2, NULL, 20.00, NULL),
  (1, 2, '2026-06-20T10:00:00', 3, NULL, 30.00, '2026-06-20T13:00:00');`

const ins = (rows: string) => `INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) VALUES ${rows};`
const D = "'2026-07-10T10:00:00'"
const newRows = (cols: string) => `SELECT ${cols} FROM rentals WHERE rental_id > 2 ORDER BY kayak_id, customer_id`
const trg = (body: string) => `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals INSTEAD OF INSERT AS\nBEGIN\n  SET NOCOUNT ON;\n${body}\nEND`

const s1 = trg(`  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  WHERE k.status = 'In';`)
const s2 = trg(`  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, v.code
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  LEFT JOIN vouchers v ON v.code = i.voucher_code
  WHERE k.status = 'In';`)
const priced = (extra = '', left = 'LEFT ', date = `r.valid_from <= CAST(i.start_at AS DATE)
   AND (r.valid_to IS NULL OR r.valid_to >= CAST(i.start_at AS DATE))`, off = 'COALESCE(v.percent_off, 0)') => trg(`  INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code, price)
  SELECT i.kayak_id, i.customer_id, i.start_at, i.hours, v.code,
         i.hours * r.price_per_hour * (100 - ${off}) / 100
  FROM inserted i
  JOIN kayaks k ON k.kayak_id = i.kayak_id
  JOIN rates r ON r.kind = k.kind
   AND ${date}
  ${left}JOIN vouchers v ON v.code = i.voucher_code
  WHERE k.status = 'In'${extra};`)
const once = `
    AND (SELECT COUNT(*) FROM inserted x WHERE x.kayak_id = i.kayak_id) = 1`
const s3 = priced(), s4 = priced(once)
const upd = (where: string) => `CREATE OR ALTER TRIGGER trg_rentals_update ON rentals INSTEAD OF UPDATE AS
BEGIN
  SET NOCOUNT ON;
  UPDATE r
  SET hours = i.hours, returned_at = i.returned_at
  FROM rentals r
  JOIN inserted i ON i.rental_id = r.rental_id${where};
END`
const s5 = upd(`\n  WHERE r.returned_at IS NULL`)
const times = (same: string, keep = '= 1') => priced(`\n    AND (SELECT COUNT(*) FROM inserted x WHERE ${same}) ${keep}`)
const status = (back = `
                     WHERE d.returned_at IS NULL AND i.returned_at IS NOT NULL`, keep = `
    AND status = 'Out'`) => `CREATE OR ALTER TRIGGER trg_rentals_status ON rentals AFTER INSERT, UPDATE AS
BEGIN
  SET NOCOUNT ON;
  UPDATE kayaks SET status = 'Out'
  WHERE kayak_id IN (SELECT i.kayak_id FROM inserted i
                     LEFT JOIN deleted d ON d.rental_id = i.rental_id
                     WHERE d.rental_id IS NULL AND i.returned_at IS NULL);

  UPDATE kayaks SET status = 'In'
  WHERE kayak_id IN (SELECT i.kayak_id FROM inserted i
                     JOIN deleted d ON d.rental_id = i.rental_id${back})${keep};
END`
const s6 = status()

const pack: ProjectStep[] = [
  TABLES_STEP,
  DATA_STEP,
  { id: 'only-in', title: 'Only a kayak that is in can go out',
    rule: "Rent out only a kayak whose status is 'In'. In one INSERT with several rows, the good rows are saved and the others are left out.",
    tables: ['rentals', 'kayaks'], trigger: 'trg_rentals_insert',
    teaches: 'inserted; INSTEAD OF INSERT; filter, no ROLLBACK; the IDENTITY column is not named', solution: [s1],
    cases: [
      { id: '1a', what: 'Otter is free and goes out', do: ins(`(1,1,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '1|1' },
      { id: '1b', what: 'Pike is in repair', do: ins(`(4,1,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '' },
      { id: '1c', what: 'four rentals at once: two good, one for a kayak in repair, one for a kayak already out', do: ins(`(1,1,${D},2,NULL),(4,2,${D},2,NULL),(6,2,${D},1,NULL),(3,3,${D},1,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '1|1;3|3' },
      { id: '1d', what: 'a command that brings no rows at all', do: 'INSERT INTO rentals (kayak_id, customer_id, start_at, hours) SELECT kayak_id, 1, ' + D + ", 1 FROM kayaks WHERE kind = 'raft';", look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '' }],
    wrong: [
      { id: 'after-rollback', why: 'one bad row undoes the good ones', sql: [`CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals AFTER INSERT AS\nBEGIN\n  IF EXISTS (SELECT 1 FROM inserted i JOIN kayaks k ON k.kayak_id = i.kayak_id WHERE k.status <> 'In') ROLLBACK;\nEND`] },
      { id: 'one-variable', why: 'a variable holds one row of the batch', sql: [trg(`  DECLARE @k INT = (SELECT MAX(kayak_id) FROM inserted);\n  IF (SELECT status FROM kayaks WHERE kayak_id = @k) = 'In'\n    INSERT INTO rentals (kayak_id, customer_id, start_at, hours, voucher_code) SELECT kayak_id, customer_id, start_at, hours, voucher_code FROM inserted;`)] }] },
  { id: 'voucher', title: 'A wrong voucher does not stop the rental',
    rule: 'A voucher is optional. If the code is not in vouchers, save the rental with voucher_code NULL.',
    tables: ['rentals', 'vouchers'], trigger: 'trg_rentals_insert',
    teaches: 'LEFT JOIN against JOIN; NULL; correcting a value instead of refusing the row', solution: [s2],
    cases: [
      { id: '2a', what: 'a real voucher', do: ins(`(1,1,${D},2,'SUMMER10')`), look: newRows("kayak_id, COALESCE(voucher_code,'-')"), columns: ['kayak_id', 'voucher_code'], expect: '1|SUMMER10' },
      { id: '2b', what: 'no voucher at all', do: ins(`(1,1,${D},2,NULL)`), look: newRows("kayak_id, COALESCE(voucher_code,'-')"), columns: ['kayak_id', 'voucher_code'], expect: '1|-' },
      { id: '2c', what: 'four at once: a real code, a code that does not exist, no code, a real code on a broken kayak', do: ins(`(1,1,${D},2,'FRIEND25'),(2,2,${D},2,'WINTER99'),(3,3,${D},2,NULL),(4,3,${D},2,'SUMMER10')`), look: newRows("kayak_id, COALESCE(voucher_code,'-')"), columns: ['kayak_id', 'voucher_code'], expect: '1|FRIEND25;2|-;3|-' }],
    wrong: [{ id: 'inner-join', why: 'JOIN drops every rental without a voucher', sql: [s2.replace('LEFT JOIN', 'JOIN')] }, { id: 'keeps-code', why: 'the unknown code is saved', sql: [s1] }] },
  { id: 'price', title: 'The price comes from the rate of that day',
    rule: 'price = hours × price_per_hour of the rate for the kind of kayak that is valid on the day the rental starts, less the voucher percent. valid_to is the last day of the rate; NULL means it has no end. No rate for that day: the row is left out.',
    tables: ['rentals', 'kayaks', 'rates', 'vouchers'], trigger: 'trg_rentals_insert',
    teaches: 'joining on a date range; open end; both border days; COALESCE', solution: [s3],
    cases: [
      { id: '3a', what: 'the current price, no voucher', do: ins(`(1,1,${D},2,NULL)`), look: newRows('kayak_id, price'), columns: ['kayak_id', 'price'], expect: '1|20.00' },
      { id: '3b', what: 'the evening of the last day of the old price', do: ins(`(1,1,'2026-05-31T18:30:00',2,NULL)`), look: newRows('kayak_id, price'), columns: ['kayak_id', 'price'], expect: '1|16.00' },
      { id: '3c', what: 'midnight, when the new price starts', do: ins(`(1,1,'2026-06-01T00:00:00',2,NULL)`), look: newRows('kayak_id, price'), columns: ['kayak_id', 'price'], expect: '1|20.00' },
      { id: '3d', what: 'three in December: two have a price, the sea kayak has none', do: ins(`(1,1,'2026-12-05T10:00:00',3,'FRIEND25'),(3,2,'2026-12-05T10:00:00',2,'WINTER99'),(5,3,'2026-12-05T10:00:00',2,NULL)`), look: newRows('kayak_id, price'), columns: ['kayak_id', 'price'], expect: '1|22.50;3|30.00' }],
    wrong: [
      { id: 'no-open-end', why: 'NULL >= date is never true', sql: [priced('', 'LEFT ', 'CAST(i.start_at AS DATE) BETWEEN r.valid_from AND r.valid_to')] },
      { id: 'time-of-day', why: '18:30 is later than midnight of the last day', sql: [priced('', 'LEFT ', 'r.valid_from <= i.start_at AND (r.valid_to IS NULL OR r.valid_to >= i.start_at)')] },
      { id: 'null-percent', why: 'a number minus NULL is NULL', sql: [priced('', 'LEFT ', undefined, 'v.percent_off')] }] },
  { id: 'twice', title: 'The same kayak twice in one statement',
    rule: 'If two or more rows of one INSERT ask for the same kayak, none of them is saved. The other rows are.',
    tables: ['rentals'], trigger: 'trg_rentals_insert',
    teaches: 'comparing the rows of a batch with each other', solution: [s4],
    cases: [
      { id: '4a', what: 'Otter is asked for twice, Heron once', do: ins(`(1,1,${D},2,NULL),(1,2,${D},1,NULL),(2,3,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '2|3' },
      { id: '4b', what: 'three different kayaks for one customer', do: ins(`(1,1,${D},2,NULL),(2,1,${D},2,NULL),(3,1,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '1|1;2|1;3|1' },
      { id: '4c', what: 'Seal asked for three times, Otter twice, Manta once', do: ins(`(3,1,${D},2,NULL),(3,1,${D},2,NULL),(3,2,${D},2,NULL),(1,1,${D},2,'SUMMER10'),(1,2,${D},2,NULL),(5,3,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '5|3' },
      { id: '4d', what: 'Manta asked for twice, once for a month with no price', do: ins(`(5,1,${D},2,NULL),(5,2,'2026-12-10T10:00:00',2,NULL),(2,3,${D},2,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '2|3' }],
    wrong: [
      { id: 'not-compared', why: 'the kayak is in for both rows, so both pass', sql: [s3] },
      { id: 'same-customer', why: 'two different people asking for one kayak are not seen', sql: [times('x.kayak_id = i.kayak_id AND x.customer_id = i.customer_id')] },
      { id: 'only-pairs', why: 'three rows for one kayak pass', sql: [times('x.kayak_id = i.kayak_id', '<> 2')] }] },
  { id: 'closed', title: 'A finished rental stays as it is',
    rule: 'While a rental is open, UPDATE may change hours and returned_at (other columns are ignored). Once returned_at is filled, no UPDATE changes the row.',
    tables: ['rentals'], trigger: 'trg_rentals_update',
    teaches: 'INSTEAD OF UPDATE; matching by the key; old and new values', solution: [s4, s5],
    cases: [
      { id: '5a', what: 'a kayak is brought back', do: "UPDATE rentals SET returned_at = '2026-07-01T11:00:00' WHERE rental_id = 1;", look: "SELECT rental_id, hours, CONVERT(VARCHAR(16), returned_at, 120) FROM rentals ORDER BY rental_id", columns: ['rental_id', 'hours', 'returned_at'], expect: '1|2|2026-07-01 11:00;2|3|2026-06-20 13:00' },
      { id: '5b', what: 'somebody edits a finished rental', do: 'UPDATE rentals SET hours = 9 WHERE rental_id = 2;', look: 'SELECT rental_id, hours FROM rentals ORDER BY rental_id', columns: ['rental_id', 'hours'], expect: '1|2;2|3' },
      { id: '5c', what: 'one command changes an open and a finished rental', do: 'UPDATE rentals SET hours = hours + 1;', look: 'SELECT rental_id, hours FROM rentals ORDER BY rental_id', columns: ['rental_id', 'hours'], expect: '1|3;2|3' },
      { id: '5d', what: 'somebody tries to reopen a finished rental', do: 'UPDATE rentals SET returned_at = NULL WHERE rental_id = 2;', look: 'SELECT COUNT(*) FROM rentals WHERE returned_at IS NULL', columns: ['open rentals'], expect: '1' },
      { id: '5e', what: 'a kayak is brought back, then the rental is edited', do: "UPDATE rentals SET returned_at = '2026-07-01T11:00:00' WHERE rental_id = 1;\nUPDATE rentals SET hours = 9 WHERE rental_id = 1;", look: 'SELECT rental_id, hours FROM rentals ORDER BY rental_id', columns: ['rental_id', 'hours'], expect: '1|2;2|3' },
      { id: '5f', what: 'one command also changes the kayak and the price', do: 'UPDATE rentals SET hours = hours + 1, kayak_id = 2, price = 0;', look: 'SELECT rental_id, kayak_id, hours, price FROM rentals ORDER BY rental_id', columns: ['rental_id', 'kayak_id', 'hours', 'price'], expect: '1|6|3|20.00;2|1|3|30.00' }],
    wrong: [
      { id: 'new-value', why: 'looks at the new returned_at, so nothing can be returned', sql: [s4, upd('\n  WHERE i.returned_at IS NULL')] },
      { id: 'no-filter', why: 'finished rentals change too', sql: [s4, upd('')] },
      { id: 'copies-more', why: 'columns that must not change are copied', sql: [s4, s5.replace('returned_at = i.returned_at', 'returned_at = i.returned_at, kayak_id = i.kayak_id, price = i.price')] },
      { id: 'rollback-all', why: 'one finished rental undoes the changes of the open ones', sql: [s4, upd('').replace('  UPDATE r\n', '  IF EXISTS (SELECT 1 FROM deleted WHERE returned_at IS NOT NULL) ROLLBACK;\n  UPDATE r\n')] }] },
  { id: 'status', title: 'The status of the kayak follows the rental',
    rule: "A saved rental makes its kayak 'Out'. A return makes it 'In', unless the kayak is in repair by then. Changing only the hours changes no status.",
    tables: ['rentals', 'kayaks'], trigger: 'trg_rentals_status',
    teaches: 'AFTER INSERT, UPDATE; writing to another table; a trigger fired by another trigger', solution: [s4, s5, s6],
    cases: [
      { id: '6a', what: 'two kayaks leave, the broken one is refused', do: ins(`(1,1,${D},2,NULL),(3,2,${D},2,NULL),(4,3,${D},2,NULL)`), look: 'SELECT kayak_id, status FROM kayaks ORDER BY kayak_id', columns: ['kayak_id', 'status'], expect: '1|Out;2|In;3|Out;4|Repair;5|In;6|Out' },
      { id: '6b', what: 'a kayak comes back', do: "UPDATE rentals SET returned_at = '2026-07-01T11:00:00' WHERE rental_id = 1;", look: 'SELECT status FROM kayaks WHERE kayak_id = 6', columns: ['status'], expect: 'In' },
      { id: '6c', what: 'a kayak breaks on the river, then comes back', do: "UPDATE kayaks SET status = 'Repair' WHERE kayak_id = 6;\nUPDATE rentals SET returned_at = '2026-07-01T11:00:00' WHERE rental_id = 1;", look: 'SELECT status FROM kayaks WHERE kayak_id = 6', columns: ['status'], expect: 'Repair' },
      { id: '6d', what: 'only the hours change', do: 'UPDATE rentals SET hours = 5 WHERE rental_id = 1;', look: 'SELECT status FROM kayaks WHERE kayak_id = 6', columns: ['status'], expect: 'Out' },
      { id: '6e', what: 'the same kayak is asked for again, a moment later', do: ins(`(2,1,${D},2,NULL)`) + '\n' + ins(`(2,3,${D},1,NULL)`), look: newRows('kayak_id, customer_id'), columns: ['kayak_id', 'customer_id'], expect: '2|1' },
      { id: '6f', what: 'Otter asked for twice, Seal once', do: ins(`(1,1,${D},2,NULL),(1,2,${D},2,NULL),(3,3,${D},2,NULL)`), look: 'SELECT kayak_id, status FROM kayaks WHERE kayak_id IN (1, 3) ORDER BY kayak_id', columns: ['kayak_id', 'status'], expect: '1|In;3|Out' },
      { id: '6g', what: 'two kayaks come back at once, one of them broken', do: ins(`(1,1,${D},2,NULL)`) + "\nUPDATE kayaks SET status = 'Repair' WHERE kayak_id = 6;\nUPDATE rentals SET returned_at = '2026-07-10T12:00:00' WHERE returned_at IS NULL;", look: 'SELECT kayak_id, status FROM kayaks WHERE kayak_id IN (1, 6) ORDER BY kayak_id', columns: ['kayak_id', 'status'], expect: '1|In;6|Repair' },
      { id: '6h', what: 'a return that also tries to change the kayak', do: "UPDATE rentals SET returned_at = '2026-07-01T11:00:00', hours = hours + 1, kayak_id = 2;", look: 'SELECT r.rental_id, r.kayak_id, r.hours, k.status FROM rentals r JOIN kayaks k ON k.kayak_id = r.kayak_id ORDER BY r.rental_id', columns: ['rental_id', 'kayak_id', 'hours', 'status'], expect: '1|6|3|In;2|1|3|In' }],
    wrong: [
      { id: 'any-update', why: 'every UPDATE counts as a return', sql: [s4, s5, status('')] },
      { id: 'repair-lost', why: 'a kayak in repair comes back as In', sql: [s4, s5, status(undefined, '')] },
      { id: 'one-kayak', why: 'a variable holds one kayak of the returns', sql: [s4, s5, s6.replace("UPDATE kayaks SET status = 'In'\n  WHERE kayak_id IN (SELECT i.kayak_id", "DECLARE @k INT = (SELECT MAX(i.kayak_id) FROM inserted i JOIN deleted d ON d.rental_id = i.rental_id);\n  UPDATE kayaks SET status = 'In'\n  WHERE kayak_id = @k AND kayak_id IN (SELECT i.kayak_id")] }] },
]

// the words a student reads about the data stand apart from the cases SQL Server was asked about
const steps = pack.map((step) => ({ ...step, ...STEP_WORDS[step.id], cases: step.cases.map((c) => ({ ...c, situation: CASE_SITUATIONS[c.id] })) }))

export const KAYAKS: TriggerProject = {
  valueWords: { 'kayaks.status': { In: 'in the shop', Out: 'on the river', Repair: 'being repaired' } },
  id: 'kayaks',
  title: 'River Kayaks',
  database: 'river_kayaks',
  intro: 'A small shop rents out kayaks. Its rules live in the database, so nobody can break them by mistake. You write them as triggers, one rule per step, and end up with one .sql file that runs in SQL Server.',
  setup,
  source: 'The shop, its people and every row are made up for this project.',
  tables: [
    { name: 'rentals', columns: 'rental_id (IDENTITY), kayak_id, customer_id, start_at, hours, voucher_code, price, returned_at', about: 'Who took which kayak. returned_at is NULL while the kayak is out.' },
    { name: 'kayaks', columns: 'kayak_id, name, kind, status', about: "status is 'In', 'Out' or 'Repair'." },
    { name: 'customers', columns: 'customer_id (IDENTITY), full_name', about: 'The three people who rent: Rita, Tomas and Ines.' },
    { name: 'rates', columns: 'rate_id, kind, valid_from, valid_to, price_per_hour', about: 'The price of an hour, per kind of kayak and period.' },
    { name: 'vouchers', columns: 'code, percent_off', about: 'Discounts.' },
  ],
  steps,
}
