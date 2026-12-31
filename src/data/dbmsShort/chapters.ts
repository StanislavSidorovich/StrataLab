// "DBMS: Theory in short" (`#practice=exam&theory=<chapter>&tab=<tab>`, src/ui/DbmsTheory.tsx): eight chapters, the whole course
// in about an hour, in the shape of the Data Mining one (src/core/dmShort.ts). Our own examples (a gym, a bike shop), not the
// course's cases. Every SQL block here was run on SQL Server 2025. Figures: figures/*.svg, by scripts/dbms-short-figures.mjs.
import type { ShortChapter } from '../../core/dmShort'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** a block of SQL */
const code = (sql: string) => `<pre class="th-code"><code>${esc(sql.trim())}</code></pre>`
/** a small table of rows; cells are our own HTML */
const data = (head: string[], rows: string[][]) =>
  `<div class="th-scroll"><table class="th-data"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
/** the main ideas, each with its small picture when one helps */
const ideas = (list: [string, string?][]) =>
  `<ol class="ideas ideas-fig">${list.map(([t, f]) => `<li><div class="th-idea"><div>${t}</div>${f ? `<!--fig:${f}-->` : ''}</div></li>`).join('')}</ol>`
/** pictures in a row (one column on a phone) */
const figs = (...names: string[]) => `<div class="th-figs">${names.map((n) => `<!--fig:${n}-->`).join('')}</div>`
/** the technique: the sentence first, then the steps or the code and what its lines do */
const howto = (sentence: string, body: string) => `<p><b>${sentence}</b></p>${body}`
const steps = (list: string[]) => `<ol class="th-steps">${list.map((s) => `<li>${s}</li>`).join('')}</ol>`
/** text on the left, code or a picture on the right */
const split = (a: string, b: string) => `<div class="th-split"><div>${a}</div><div>${b}</div></div>`

const conceptual: ShortChapter = {
  id: 'er',
  title: 'Conceptual model',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>An entity is a class of things with the same attributes.</b> One thing of that class is an instance. The <i>primary identifier</i> (<code>&lt;pi&gt;</code>) is what tells instances apart.', 'er-entity'],
    ['<b>A relationship connects entities and has no attributes of its own.</b> Each end says how many: minimum (0 or 1) and maximum (1 or many, written <code>n</code>).', 'er-rel'],
    ['<b>A dependent entity is identified through its parent.</b> A small triangle points to the parent, and the side of the parent is always <code>1,1</code>.', 'er-dependent'],
    ['<b>Many-to-many with its own attribute becomes a third entity</b> that depends on both. It gets its own identifier only if the same pair can repeat.', 'er-assoc'],
    ['<b>Inheritance keeps shared attributes in the parent</b> and special ones in each child. Use it when the children differ in attributes or relationships.', 'er-inherit'],
  ]),
  topics: [
    {
      id: 'symbols',
      label: 'Line ends',
      title: 'How to read the ends of a line',
      html: split(
        `<p>Read the end next to entity B to answer: <b>how many B does one A have?</b></p>
<p>The <i>conceptual model</i> (CDM) says what the data is, with no DBMS (database program) in mind. The <i>physical model</i> (PDM) says how it is stored in tables (chapter 2).</p>
<p class="note">The label says the same as the symbol: <code>0,n</code> = minimum 0, maximum many.</p>`,
        '<!--fig:er-symbols-->',
      ),
    },
    {
      id: 'howto',
      label: 'How to',
      title: 'From a business text to a model',
      html: howto(
        'Name the things first, then their facts, then how many of one go with one of the other.',
        steps([
          'List the things with an identity of their own: the <b>entities</b>.',
          'List the facts about each: <b>attributes</b>; mark the <b>primary identifier</b>.',
          'A thing that cannot be identified without a parent (a line of an invoice) is a <b>dependent entity</b>.',
          'Draw the <b>relationships</b> and write minimum and maximum on <b>both</b> ends.',
          'Many-to-many with attributes, or one that another entity points to: make it a <b>third entity</b>.',
          'Shared attributes, different extras: <b>inheritance</b>.',
          'Remove a relationship that can be read through two others (a loop lets data contradict itself).',
          '"No two with the same ..." is an <b>alternate identifier</b> (<code>&lt;ai&gt;</code>): unique, but not the primary one.',
        ]),
      ),
    },
  ],
  mix: [
    { a: 'Entity', x: 'The class of things: <b>Member</b>.', b: 'Instance', y: 'One thing of the class: member 1, Ana.' },
    { a: 'Minimum', x: '0 = optional, 1 = mandatory.', b: 'Maximum', y: '1 = at most one, n = many.' },
    { a: 'Relationship', x: 'A line between entities; it holds no attributes.', b: 'Third (associative) entity', y: 'Holds the attributes of a many-to-many pair; depends on both.' },
    { a: 'Third entity with own id', x: 'The same pair may repeat (two visits of one member).', b: 'Without own id', y: 'Each pair at most once.' },
    { a: 'Entity', x: 'Stands on its own identifier.', b: 'Dependent entity', y: "Needs the parent's identifier; its side of the parent is 1,1." },
  ],
  reminder: `<h3>Remember</h3>
<p>A bike shop: a customer owns <code>0,n</code> bikes, each bike has <code>1,1</code> owner.</p>
<p>Parts used in a repair have a quantity, so <b>UsedPart</b> is a third entity between Repair and Part.</p>`,
  question: `<p><b>A gym.</b> Draw the conceptual model: entities, identifiers, relationships, cardinalities.</p>
<ul>
<li>Members have a number, a name and a unique email. Trainers have a staff number and a name.</li>
<li>A group class (code, title) is led by exactly one trainer; a trainer may lead none or many.</li>
<li>Members book classes. A member books a class at most once; the booking date is stored.</li>
<li>A member is a regular member (monthly fee) or a student member (school), never both.</li>
</ul>`,
  answer: `<ol class="th-parts">
<li><b>Entities:</b> Member (<code>member_no &lt;pi&gt;</code>, name, email <code>&lt;ai&gt;</code>), Trainer (<code>staff_no &lt;pi&gt;</code>, name), GroupClass (<code>class_code &lt;pi&gt;</code>, title).</li>
<li><b>Inheritance:</b> RegularMember (monthly_fee) and StudentMember (school_name) under Member, exclusive: only one of them (Quaera draws a cross for it).</li>
<li><b>Leads:</b> one trainer leads <code>0,n</code> classes; one class has <code>1,1</code> trainer.</li>
<li><b>Booking</b> (booked_on) is a third entity, dependent on Member and on GroupClass. No identifier of its own: a pair appears once.</li>
<li><b>Ends:</b> a member has <code>0,n</code> bookings, a class has <code>0,n</code> bookings, a booking has <code>1,1</code> member and <code>1,1</code> class.</li>
</ol>`,
  also: [
    { term: 'Three levels', text: 'Conceptual (independent of the DBMS), logical, physical.' },
    { term: 'Notation', text: "This course draws crow's-foot lines; Quaera Model draws the same." },
  ],
  links: [{ topic: 'library', name: 'The library tables' }],
}

const physical: ShortChapter = {
  id: 'pdm',
  title: 'Physical model',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Each piece of the model has its place in tables.</b> Entity → table, attribute → column, instance → row, primary identifier → <i>primary key</i> (PK).'],
    ['<b>A relationship becomes a <i>foreign key</i> (FK):</b> a column that holds a PK value of another table. In one-to-many it sits on the "many" side.', 'pdm-rel'],
    ['<b>Many-to-many needs a <i>junction table</i></b> with both keys. A dependent entity gets the parent key inside its own primary key.'],
    ['<b>Inheritance becomes one table for the parent and one per child.</b> The child key is the parent key.'],
    ['<b>An <i>alternate key</i> (<code>UNIQUE</code>) holds a second uniqueness rule.</b> Prefer a number as PK: names repeat and change.'],
  ]),
  topics: [
    {
      id: 'tables',
      label: 'To tables',
      title: 'Many-to-many, dependent entity, inheritance',
      html: '<p>How three shapes of the conceptual model become tables of the physical model. <b>PK</b> = primary key (identifies a row), <b>FK</b> = foreign key (points to the key of another table), <b>M:N</b> = many-to-many. An arrow points from the table with the FK to the table it refers to.</p>' + figs('pdm-junction', 'pdm-dependent', 'pdm-inherit'),
    },
    {
      id: 'normal',
      label: 'Normal forms',
      title: 'Normal forms: one fact in one place',
      html: split(
        `<p><i>Normalization</i> splits a table until each fact is written once. Each form includes the one before.</p>
<ol class="th-steps">
<li><b>First (1NF):</b> one value in a cell. A cell with two book titles breaks it.</li>
<li><b>Second (2NF):</b> every non-key column depends on the <b>whole</b> key. With the key (author, book), a publisher that depends on the book alone breaks it.</li>
<li><b>Third (3NF):</b> no non-key column depends on another non-key column. book → publisher → address breaks it: move the address to a Publisher table.</li>
</ol>
<p class="note">A break shows up as an <i>anomaly</i>: a wrong effect of an ordinary change.</p>`,
        '<!--fig:pdm-anomaly-->',
      ),
    },
    {
      id: 'howto',
      label: 'How to',
      title: 'From the model to the tables',
      html: howto(
        'Make the tables for the entities first, then let each relationship add a key.',
        steps([
          'Each entity: a table, typed columns, a primary key.',
          'One-to-many: copy the PK of the "one" side into the "many" side as FK. <code>NOT NULL</code> when the minimum is 1.',
          'One-to-one: put the FK on one side.',
          'Many-to-many: a junction table, its PK = the two FKs.',
          'Dependent entity: PK = parent key + own number.',
          'Inheritance: parent table, child tables whose PK is also an FK to the parent.',
          'Add <code>UNIQUE</code> for alternate identifiers. An FK must point to a PK or <code>UNIQUE</code> key, with all of its columns.',
        ]),
      ),
    },
  ],
  mix: [
    { a: 'Primary key', x: 'One per table, never NULL.', b: 'Alternate key (UNIQUE)', y: 'Any number per table; may allow NULL.' },
    { a: 'Junction table', x: 'Its key is two FKs, for many-to-many.', b: 'Dependent table', y: "Its key is one parent's key plus its own number." },
    { a: 'Surrogate key', x: 'A number made only to identify (<code>IDENTITY</code>): it never changes.', b: 'Natural key', y: 'A real value such as a name: may repeat or change.' },
    { a: '2NF', x: 'A column depends on a <b>part</b> of the key.', b: '3NF', y: 'A column depends on another <b>non-key</b> column.' },
    { a: 'Update anomaly', x: 'Copies of one fact disagree.', b: 'Insert / delete anomaly', y: 'A fact cannot be added alone / is lost with another row.' },
  ],
  reminder: `<h3>Remember</h3>
<p>A café: a Roaster has many Batches, numbered inside the roaster:</p>
<p><code>Batch(roaster_id PK/FK, batch_no PK)</code></p>
<p>Baristas work for many roasters, with hours:</p>
<p><code>Shift(barista_id PK/FK, roaster_id PK/FK, hours)</code></p>`,
  question: `<p><b>A bike shop.</b> Give the tables with every PK and FK.</p>
<ul>
<li>A customer places <code>0,n</code> repair orders; an order has <code>1,1</code> customer.</li>
<li>An order line (line number inside the order, part name, quantity) depends on its order.</li>
<li>Mechanics work on many orders and orders have many mechanics; hours are stored once per pair.</li>
<li>A vehicle (brand) is a road bike (frame size) or an e-bike (battery).</li>
</ul>`,
  answer: code(`
CREATE TABLE Customer (cust_id INT PRIMARY KEY, full_name VARCHAR(50) NOT NULL);
CREATE TABLE RepairOrder (order_id INT PRIMARY KEY,
    cust_id INT NOT NULL REFERENCES Customer(cust_id), opened_on DATE NOT NULL);
CREATE TABLE OrderLine (order_id INT NOT NULL REFERENCES RepairOrder(order_id),
    line_no INT NOT NULL, part_name VARCHAR(40) NOT NULL, qty INT NOT NULL,
    PRIMARY KEY (order_id, line_no));
CREATE TABLE Mechanic (mech_id INT PRIMARY KEY, mech_name VARCHAR(50) NOT NULL);
CREATE TABLE OrderMechanic (order_id INT NOT NULL REFERENCES RepairOrder(order_id),
    mech_id INT NOT NULL REFERENCES Mechanic(mech_id), hours_worked DECIMAL(4,1) NOT NULL,
    PRIMARY KEY (order_id, mech_id));
CREATE TABLE Vehicle (veh_id INT PRIMARY KEY, brand VARCHAR(30) NOT NULL);
CREATE TABLE RoadBike (veh_id INT PRIMARY KEY REFERENCES Vehicle(veh_id), frame_cm INT NOT NULL);
CREATE TABLE EBike (veh_id INT PRIMARY KEY REFERENCES Vehicle(veh_id), battery_wh INT NOT NULL);`) +
    '<p>The order of creating matters: a table comes after the tables its FKs point to.</p>',
  also: [
    { term: 'Never both subtypes', text: 'No key or CHECK can compare two child tables: a trigger on each child does (chapter 7).' },
    { term: 'Wide keys', text: 'If dependencies pile up into a huge composite key, give the child its own number instead.' },
    { term: 'DDL and DML', text: 'DDL defines structure (<code>CREATE</code>, <code>ALTER</code>, <code>DROP</code>); DML reads and changes rows.' },
  ],
  links: [
    { topic: 'library', name: 'The library tables' },
    { topic: 'constraints', name: 'Keys and constraints' },
  ],
}

const select: ShortChapter = {
  id: 'select',
  title: 'SELECT, NULL and JOIN',
  minutes: 8,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>SQL builds the rows first, then filters, then picks columns, then sorts.</b> So <code>WHERE</code> cannot use a name given in <code>SELECT</code>.', 'select-order'],
    ['<b><code>AND</code> runs before <code>OR</code></b>: bracket the <code>OR</code>. <code>LIKE</code> uses <code>%</code> (any text) and <code>_</code> (one character). Two integers divide without decimals.'],
    ['<b><code>NULL</code> means unknown.</b> Any comparison with it gives <i>UNKNOWN</i>. <code>WHERE</code> keeps only TRUE rows; test with <code>IS NULL</code>.', 'select-null'],
    ['<b>A <i>join</i> puts matching rows of two tables side by side.</b> <code>INNER</code> keeps matches only; <i>outer</i> joins (<code>LEFT</code>, <code>RIGHT</code>, <code>FULL</code>) keep unmatched rows with NULL.'],
    ['<b>With <code>LEFT JOIN</code>, filter the right table in <code>ON</code>.</b> In <code>WHERE</code> the filter throws the NULL rows away again.'],
  ]),
  topics: [
    { id: 'joins', label: 'Joins', title: 'What each join keeps', html: '<!--fig:select-joins-->' },
    {
      id: 'howto',
      label: 'How to',
      title: 'Keep every left row, filter the right one',
      html: howto(
        'A condition on the optional table goes into ON; a condition on the kept table goes into WHERE.',
        split(
          code(`
SELECT m.name, b.booking_id
FROM Members m
LEFT JOIN Bookings b
  ON b.member_id = m.member_id
 AND b.class_date >= '2026-06-01'
WHERE m.city = 'Porto'
ORDER BY m.member_id;`),
          steps([
            '<code>FROM Members m</code>: the table whose rows are all kept (<code>m</code> is its short name).',
            '<code>LEFT JOIN Bookings b</code>: add bookings where there are any.',
            '<code>ON</code> + <code>AND</code>: which booking belongs to the member, and only June or later.',
            '<code>WHERE</code>: which members stay at all.',
            'Only <code>ORDER BY</code> guarantees an order.',
          ]) + '<p class="note">"Who never ...": <code>LEFT JOIN</code>, then <code>WHERE b.booking_id IS NULL</code> (an <i>anti-join</i>).</p>',
        ),
      ),
    },
  ],
  mix: [
    { a: "city <> 'Lisbon'", x: 'Drops rows with no city (UNKNOWN).', b: '... OR city IS NULL', y: 'Keeps them too.' },
    { a: 'Filter in ON', x: 'Unmatched left rows stay.', b: 'Filter in WHERE', y: 'On the right table it turns LEFT JOIN into INNER JOIN.' },
    { a: 'a AND b OR c', x: 'Means (a AND b) OR c.', b: 'a AND (b OR c)', y: 'Needs the brackets.' },
    { a: '7 / 2', x: 'Gives 3: both are integers.', b: '7 / 2.0', y: 'Gives 3.5.' },
    { a: 'Two rows of one table', x: '<code>x = 1 AND x = 2</code> is never true on one row.', b: 'Self-join', y: 'Give the table two names and compare them.' },
  ],
  reminder: `<h3>Remember</h3>
<p>Every customer, with repairs of 2026 if any:</p>
${code(`
FROM Customers c LEFT JOIN Repairs r
  ON r.cust_id = c.cust_id
 AND r.repair_date >= '2026-01-01'`)}
<p>Bikes not red, unknown colour included:</p>
${code(`WHERE colour <> 'Red' OR colour IS NULL`)}`,
  question: `<p><b>A gym.</b></p>` +
    code(`
CREATE TABLE Members (member_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, city VARCHAR(30));
CREATE TABLE Bookings (booking_id INT PRIMARY KEY,
    member_id INT NOT NULL REFERENCES Members(member_id), class_date DATE NOT NULL);
INSERT INTO Members VALUES (1,'Ana','Porto'), (2,'Ben','Lisbon'), (3,'Carla',NULL), (4,'Dan','Porto');
INSERT INTO Bookings VALUES (10,1,'2026-05-10'), (11,1,'2026-06-02'),
    (12,2,'2026-05-20'), (13,3,'2026-06-05');`) +
    `<ol class="th-parts"><li>List every member with their bookings from 1 June 2026 on; members with none stay, with NULL.</li><li>List every member who does not live in Lisbon, unknown city included.</li></ol>`,
  answer: `<p><b>a.</b> The date filter goes into <code>ON</code>, so Ben and Dan stay.</p>` +
    code(`
SELECT m.member_id, m.name, b.booking_id
FROM Members m
LEFT JOIN Bookings b
  ON b.member_id = m.member_id AND b.class_date >= '2026-06-01'
ORDER BY m.member_id, b.booking_id;`) +
    data(['member_id', 'name', 'booking_id'], [['1', 'Ana', '11'], ['2', 'Ben', 'NULL'], ['3', 'Carla', '13'], ['4', 'Dan', 'NULL']]) +
    `<p><b>b.</b> <code>city &lt;&gt; 'Lisbon'</code> is UNKNOWN for Carla, so ask for NULL too.</p>` +
    code(`
SELECT member_id, name, city
FROM Members
WHERE city <> 'Lisbon' OR city IS NULL
ORDER BY member_id;`) +
    data(['member_id', 'name', 'city'], [['1', 'Ana', 'Porto'], ['3', 'Carla', 'NULL'], ['4', 'Dan', 'Porto']]),
  also: [
    { term: 'Bags', text: 'A table result keeps duplicate rows unless you write <code>DISTINCT</code>.' },
    { term: 'Comma in FROM', text: 'Every row with every row (<code>CROSS JOIN</code>); one empty table gives an empty result.' },
    { term: 'ORDER BY', text: '<code>ASC</code> is the default; it may sort by a column that <code>SELECT</code> does not show (not with <code>DISTINCT</code>).' },
    { term: 'Pairs once', text: 'In a self-join, <code>a.id &lt; b.id</code> drops self-pairs and mirrored pairs.' },
  ],
  links: [
    { topic: 'select-null', name: 'Selection and NULL' },
    { topic: 'joins', name: 'JOINs' },
  ],
}

const group: ShortChapter = {
  id: 'group',
  title: 'GROUP BY and subqueries',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>An <i>aggregate</i> turns many values into one</b> (<code>COUNT</code>, <code>SUM</code>, <code>AVG</code>, <code>MIN</code>, <code>MAX</code>) and skips NULL. Only <code>COUNT(*)</code> counts rows.'],
    ['<b><code>WHERE</code> filters rows before grouping, <code>HAVING</code> filters groups after it.</b> In <code>SELECT</code>: grouped columns and aggregates only.', 'group-rows'],
    ['<b>A <i>subquery</i> is a query inside a query</b>: in <code>WHERE</code>, in <code>FROM</code> (with a name) or in <code>SELECT</code>. A <i>correlated</i> one uses a column of the outer row.'],
    ['<b><code>NOT IN</code> returns nothing when the list holds one NULL.</b> Filter the NULLs out, or use <code>NOT EXISTS</code> (is there a matching row?).', 'group-notin'],
    ['<b>"The most", ties included:</b> <code>&gt;= ALL</code> (not below any value) or <code>TOP (1) WITH TIES</code> with <code>ORDER BY</code>. Plain <code>TOP (1)</code> drops ties.'],
  ]),
  topics: [
    {
      id: 'howto',
      label: 'How to',
      title: 'Filter rows, group, filter groups',
      html: howto(
        'A condition about one row goes into WHERE; a condition about a whole group goes into HAVING.',
        split(
          code(`
SELECT b.brand, COUNT(*) AS n,
       AVG(s.price * 1.0) AS avg_price
FROM Bikes b
JOIN Sales s ON s.bike_id = b.bike_id
WHERE s.price >= 350
GROUP BY b.brand
HAVING COUNT(*) >= 2;`),
          steps([
            '<code>SELECT</code>: the grouped column and aggregates; <code>* 1.0</code> keeps decimals.',
            '<code>FROM</code> + <code>JOIN</code>: each sale with its bike.',
            '<code>WHERE</code>: cheap sales leave before grouping.',
            '<code>GROUP BY</code>: one group per brand.',
            '<code>HAVING</code>: groups with fewer than 2 sales leave.',
          ]),
        ),
      ),
    },
  ],
  mix: [
    { a: 'WHERE', x: 'Tests rows; no aggregate allowed.', b: 'HAVING', y: 'Tests groups: <code>HAVING COUNT(*) > 1</code>.' },
    { a: 'COUNT(*)', x: 'Counts rows, also the NULL row of a LEFT JOIN (gives 1).', b: 'COUNT(booking_id)', y: 'Counts values that are not NULL (gives 0).' },
    { a: 'AVG(stars)', x: 'On an INT column the result is cut to INT.', b: 'AVG(stars * 1.0)', y: 'Keeps the decimals.' },
    { a: '>= ALL', x: 'True against every value of the list; one NULL spoils it.', b: '> ANY', y: 'True against at least one value.' },
    { a: 'NOT IN', x: 'Empty result if the list has a NULL.', b: 'NOT EXISTS', y: 'Not disturbed by NULL.' },
  ],
  reminder: `<h3>Remember</h3>
<p>Members who never checked in:</p>
${code(`
SELECT name FROM Members m
WHERE NOT EXISTS (SELECT 1 FROM CheckIns c
  WHERE c.member_id = m.member_id);`)}
<p>Trainers with 2 or more long sessions: <code>WHERE mins &gt; 30</code>, <code>GROUP BY trainer_id</code>, <code>HAVING COUNT(*) &gt;= 2</code>.</p>`,
  question: `<p><b>A bike shop.</b> A sale may have no bike (a repair fee).</p>` +
    code(`
CREATE TABLE Bikes (bike_id INT PRIMARY KEY, model VARCHAR(30) NOT NULL, brand VARCHAR(20) NOT NULL);
CREATE TABLE Sales (sale_id INT PRIMARY KEY,
    bike_id INT NULL REFERENCES Bikes(bike_id), price INT NOT NULL);
INSERT INTO Bikes VALUES (1,'Trail 1','Apex'), (2,'City 2','Apex'), (3,'Road 3','Apex'),
    (4,'Fold 1','Bolt'), (5,'Cargo 1','Bolt');
INSERT INTO Sales VALUES (101,1,500), (102,2,300), (103,1,520), (104,4,400), (105,NULL,90);`) +
    `<ol class="th-parts"><li>Each brand with at least 2 sales of 350 or more: the number of those sales and their average price.</li><li>Every bike never sold. Why does <code>NOT IN (SELECT bike_id FROM Sales)</code> fail here?</li></ol>`,
  answer: `<p><b>a.</b> Sale 102 leaves in <code>WHERE</code>, sale 105 has no bike; Bolt has one sale and leaves in <code>HAVING</code>.</p>` +
    code(`
SELECT b.brand, COUNT(*) AS sale_count,
       CAST(AVG(s.price * 1.0) AS DECIMAL(6,2)) AS avg_price
FROM Bikes b
JOIN Sales s ON s.bike_id = b.bike_id
WHERE s.price >= 350
GROUP BY b.brand
HAVING COUNT(*) >= 2;`) +
    data(['brand', 'sale_count', 'avg_price'], [['Apex', '2', '510.00']]) +
    `<p><b>b.</b> Sale 105 puts a NULL into the list, so <code>NOT IN</code> is never TRUE: no rows. Ask whether a sale exists:</p>` +
    code(`
SELECT b.bike_id, b.model
FROM Bikes b
WHERE NOT EXISTS (SELECT 1 FROM Sales s WHERE s.bike_id = b.bike_id)
ORDER BY b.bike_id;`) +
    data(['bike_id', 'model'], [['3', 'Road 3'], ['5', 'Cargo 1']]),
  also: [
    { term: 'SUM of no rows', text: 'NULL, not 0: <code>ISNULL(SUM(x), 0)</code>.' },
    { term: 'Derived table', text: 'A subquery in <code>FROM</code>; it needs a name.' },
    { term: 'COUNT(DISTINCT x)', text: 'Counts different values.' },
    { term: 'IN and DISTINCT', text: '<code>IN (subquery)</code> lists each outer row once; a join repeats it per match, so it needs <code>DISTINCT</code>.' },
    { term: 'One value expected', text: 'A subquery used as one value that returns several rows is an error (Msg 512).' },
  ],
  links: [
    { topic: 'group-by', name: 'GROUP BY and HAVING' },
    { topic: 'subqueries', name: 'Subqueries' },
  ],
}

const change: ShortChapter = {
  id: 'change',
  title: 'Changing data and constraints',
  minutes: 7,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>A statement is all or nothing.</b> If one of its rows breaks a <i>constraint</i> (a rule the database checks), no row changes.', 'change-atomic'],
    ['<b><code>UPDATE</code> reads the old values</b> on the right of every <code>=</code>, so <code>SET a = b, b = a</code> swaps the two.'],
    ['<b>A <i>foreign key</i> guards both tables:</b> no child without a parent. Delete children first, insert parents first.'],
    ['<b><i>Referential actions</i> say what a parent delete or key change does:</b> <code>NO ACTION</code> (refuse, the default), <code>CASCADE</code>, <code>SET NULL</code>, <code>SET DEFAULT</code>.'],
    ['<b><code>CHECK</code> refuses only FALSE</b>, so NULL passes it. In SQL Server a <code>UNIQUE</code> column allows one NULL only.'],
  ]),
  topics: [
    { id: 'actions', label: 'On delete', title: 'What happens to the children', html: split('<p>Members point to plans through <code>plan_id</code>. We delete plan 1 (Basic), which Ana has.</p><p class="note"><code>SET DEFAULT</code> puts the default value of the column; a parent row with that value must exist. <code>SET NULL</code> needs a column that allows NULL.</p>', '<!--fig:change-actions-->') },
    {
      id: 'howto',
      label: 'How to',
      title: 'Choose what a delete does',
      html: howto(
        'To change the action, drop the foreign key and add it again with the action you want.',
        split(
          code(`
ALTER TABLE Members DROP CONSTRAINT FK_Members_Plans;
ALTER TABLE Members ADD CONSTRAINT FK_Members_Plans
    FOREIGN KEY (plan_id) REFERENCES Plans(plan_id)
    ON DELETE SET NULL;`),
          steps([
            'Drop the old constraint by its name (name yours: <code>PK_</code>, <code>FK_</code>, <code>UQ_</code>, <code>CK_</code>).',
            'Add it again: which column, pointing to which key.',
            '<code>ON DELETE SET NULL</code>: the member stays, the plan becomes empty.',
          ]),
        ),
      ),
    },
  ],
  mix: [
    { a: 'DELETE', x: 'Removes chosen rows; fires triggers; <code>IDENTITY</code> numbering goes on.', b: 'TRUNCATE TABLE', y: 'Removes all rows; no triggers; numbering restarts; refused when an FK points to the table.' },
    { a: 'TRUNCATE TABLE', x: 'The empty table stays.', b: 'DROP TABLE', y: 'The table goes too.' },
    { a: 'CHECK', x: 'Accepts NULL (UNKNOWN is not FALSE).', b: 'NOT NULL', y: 'Refuses the missing value.' },
    { a: 'NO ACTION', x: 'Refuses the delete while children exist.', b: 'CASCADE', y: 'Deletes the children too.' },
  ],
  reminder: `<h3>Remember</h3>
<p>A mechanic has work log rows (<code>NO ACTION</code>):</p>
${code(`
DELETE FROM WorkLog WHERE mech_id = 5;
DELETE FROM Mechanics WHERE mech_id = 5;`)}
<p>Two parts, one with a price below 0 and <code>CHECK (price &gt;= 0)</code>: <b>0 rows</b> are added.</p>`,
  question: `<p><b>A gym.</b></p>` +
    code(`
CREATE TABLE Plans (plan_id INT PRIMARY KEY, plan_name VARCHAR(20) NOT NULL UNIQUE);
CREATE TABLE GymMembers (member_id INT IDENTITY PRIMARY KEY, name VARCHAR(30) NOT NULL,
    email VARCHAR(40) UNIQUE, plan_id INT NOT NULL REFERENCES Plans(plan_id));
CREATE TABLE CheckIns (checkin_id INT IDENTITY PRIMARY KEY,
    member_id INT NOT NULL REFERENCES GymMembers(member_id),
    fee DECIMAL(5,2) NOT NULL CHECK (fee >= 0));
INSERT INTO Plans VALUES (1,'Basic'), (2,'Pro');
INSERT INTO GymMembers (name, email, plan_id) VALUES ('Ana','ana@gym.test',1), ('Ben',NULL,2);
INSERT INTO CheckIns (member_id, fee) VALUES (1, 0), (1, 5);`) +
    `<p><b>a.</b> What does each statement do?</p>` +
    code(`
INSERT INTO GymMembers (name, email, plan_id) VALUES ('Cleo', NULL, 1);
INSERT INTO CheckIns (member_id, fee) VALUES (2, 3.00), (2, -1.00);
DELETE FROM Plans WHERE plan_id = 1;`) +
    `<p><b>b.</b> Delete plan 1 and everything that depends on it.</p>`,
  answer: `<ol class="th-parts">
<li>Fails: <code>UNIQUE</code> already holds one NULL (Ben), Msg 2627.</li>
<li>Fails, 0 rows: the second row breaks the <code>CHECK</code>.</li>
<li>Fails: Ana still points to plan 1.</li>
</ol><p><b>b.</b> From the last child up to the parent:</p>` +
    code(`
DELETE FROM CheckIns
WHERE member_id IN (SELECT member_id FROM GymMembers WHERE plan_id = 1);
DELETE FROM GymMembers WHERE plan_id = 1;
DELETE FROM Plans WHERE plan_id = 1;`) +
    '<p>Left: plan 2 (Pro), member Ben, no check-ins.</p>',
  also: [
    { term: 'IDENTITY', text: 'Leave the column out of <code>INSERT</code>; read the new number with <code>SCOPE_IDENTITY()</code>. To write it yourself: <code>SET IDENTITY_INSERT t ON</code>.' },
    { term: 'DEFAULT', text: 'A column left out gets its default, else NULL.' },
    { term: 'Delete with a join', text: '<code>DELETE m FROM GymMembers m JOIN Plans p ON ... WHERE ...</code> deletes rows of <code>m</code>.' },
    { term: 'SELECT ... INTO t2', text: 'Makes a new table with the columns and rows, without keys.' },
    { term: 'Own types', text: '<code>CREATE TYPE SHORT_NAME FROM varchar(50) NOT NULL</code>: a named type for columns.' },
    { term: 'When checked', text: 'SQL Server checks after each statement; it has no <code>DEFERRABLE</code> (wait until commit) constraints.' },
    { term: 'Cascade paths', text: 'SQL Server refuses a cascade cycle or two cascade paths to one table.' },
  ],
  links: [
    { topic: 'change', name: 'INSERT, UPDATE and DELETE' },
    { topic: 'constraints', name: 'Constraints' },
  ],
}

const program: ShortChapter = {
  id: 'program',
  title: 'Variables, functions, procedures',
  minutes: 6,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Declare a variable, then fill it</b> with <code>SET</code> or <code>SELECT</code>. A subquery after <code>SET</code> needs its own brackets. <code>PRINT</code> writes to Messages.'],
    ['<b><code>WHILE</code> repeats while its condition is TRUE.</b> <code>BREAK</code> leaves the loop, <code>CONTINUE</code> jumps to the test. <code>BEGIN ... END</code> groups statements.', 'program-while'],
    ['<b>A <i>stored procedure</i> is saved code run with <code>EXEC</code>.</b> It may change data and give values back through <code>OUTPUT</code> parameters.', 'program-exec'],
    ['<b>A <i>function</i> returns one value or a table and is used inside a query.</b> It changes no table. Call a scalar (one value) function with its schema: <code>dbo.fn(...)</code>.'],
  ]),
  topics: [
    {
      id: 'loop',
      label: 'Loop trace',
      title: 'Follow a loop by hand',
      html: split(
        code(`
DECLARE @i INT = 1;
WHILE @i <= 5
BEGIN
    SET @i += 1;
    IF @i = 3 CONTINUE;
    IF @i = 5 BREAK;
    PRINT @i;
END;`),
        '<p>Write one line per pass.</p>' +
          data(['@i at start', 'after SET', 'what happens', 'printed'], [['1', '2', 'no test hits', '2'], ['2', '3', 'CONTINUE', 'nothing'], ['3', '4', 'no test hits', '4'], ['4', '5', 'BREAK', 'nothing']]) +
          '<p class="note"><code>BREAK</code> leaves the loop only: changes made before it stay.</p>',
      ),
    },
    {
      id: 'howto',
      label: 'How to',
      title: 'Return a number through OUTPUT',
      html: howto(
        'Mark the parameter OUTPUT twice: where the procedure is defined and where it is called.',
        split(
          code(`
CREATE OR ALTER PROCEDURE dbo.usp_count_long
    @member_id INT, @min INT = 40,
    @cnt INT OUTPUT
AS
    SELECT @cnt = COUNT(*) FROM Visits
    WHERE member_id = @member_id
      AND minutes >= @min;
GO
DECLARE @n INT;
EXEC dbo.usp_count_long 1,
     DEFAULT, @n OUTPUT;`),
          steps([
            'Before <code>AS</code>: two inputs (<code>@min</code> has a default) and one output.',
            'After <code>AS</code>: the body puts the count into <code>@cnt</code>.',
            '<code>GO</code> ends the batch (a block sent at once).',
            '<code>EXEC</code>: <code>DEFAULT</code> takes 40; <code>OUTPUT</code> copies the result into <code>@n</code>.',
          ]),
        ),
      ),
    },
  ],
  mix: [
    { a: 'Procedure', x: 'Run with <code>EXEC</code>; may change data.', b: 'Function', y: 'Used in <code>SELECT</code> or <code>WHERE</code>; changes no table.' },
    { a: 'EXEC ... @n OUTPUT', x: '<code>@n</code> receives the value.', b: 'EXEC ... @n', y: '<code>@n</code> stays as it was: the word was forgotten.' },
    { a: 'CONTINUE', x: 'Next test of the loop.', b: 'BREAK', y: 'Out of the loop.' },
    { a: 'Scalar function', x: 'Returns one value: <code>dbo.fn(x)</code>.', b: 'Inline table function', y: '<code>RETURNS TABLE AS RETURN (SELECT ...)</code>, used in <code>FROM</code>.' },
  ],
  reminder: `<h3>Remember</h3>
<p>A function with 0 for "no rows":</p>
${code(`
SELECT @tot = ISNULL(SUM(cost), 0)
FROM Parts WHERE order_id = @id;
RETURN @tot;`)}
<p>A procedure that stops early:</p>
${code(`
IF NOT EXISTS (SELECT 1 FROM Orders
               WHERE order_id = @id)
BEGIN
    PRINT 'Not found';
    SET @cnt = 0;
    RETURN;
END;`)}`,
  question: `<p><b>A gym.</b></p>` +
    code(`
CREATE TABLE Members (member_id INT PRIMARY KEY, name VARCHAR(30) NOT NULL);
CREATE TABLE Visits (visit_id INT IDENTITY PRIMARY KEY,
    member_id INT NOT NULL REFERENCES Members(member_id), minutes INT NOT NULL);
INSERT INTO Members VALUES (1,'Ana'), (2,'Ben'), (3,'Carla');
INSERT INTO Visits (member_id, minutes) VALUES (1,45), (1,60), (2,30);`) +
    `<ol class="th-parts"><li>Write a function <code>dbo.fn_total_minutes(@member_id)</code> (0 with no visits) and list every member with it, highest first.</li><li>Write a procedure that returns the number of visits of at least <code>@min_minutes</code> (default 40) through <code>OUTPUT</code>; for an unknown member print a message and return 0. Call it for member 1.</li></ol>`,
  answer: `<p><b>a.</b></p>` +
    code(`
CREATE OR ALTER FUNCTION dbo.fn_total_minutes(@member_id INT)
RETURNS INT AS
BEGIN
    DECLARE @tot INT;
    SELECT @tot = ISNULL(SUM(minutes), 0) FROM Visits
    WHERE member_id = @member_id;
    RETURN @tot;
END;
GO
SELECT member_id, name, dbo.fn_total_minutes(member_id) AS total_min
FROM Members
ORDER BY total_min DESC, member_id;`) +
    data(['member_id', 'name', 'total_min'], [['1', 'Ana', '105'], ['2', 'Ben', '30'], ['3', 'Carla', '0']]) +
    `<p><b>b.</b></p>` +
    code(`
CREATE OR ALTER PROCEDURE dbo.usp_count_long_visits
    @member_id INT, @min_minutes INT = 40, @visit_count INT OUTPUT
AS
BEGIN
    IF NOT EXISTS (SELECT 1 FROM Members WHERE member_id = @member_id)
    BEGIN
        PRINT 'Member not found';
        SET @visit_count = 0;
        RETURN;
    END;
    SELECT @visit_count = COUNT(*) FROM Visits
    WHERE member_id = @member_id AND minutes >= @min_minutes;
END;
GO
DECLARE @c INT;
EXEC dbo.usp_count_long_visits @member_id = 1, @visit_count = @c OUTPUT;
SELECT @c AS visit_count;`) +
    '<p>The result is <b>2</b>.</p>',
  also: [
    { term: 'IF ... ELSE', text: 'One statement per branch, or a <code>BEGIN ... END</code> block.' },
    { term: 'A NULL condition', text: '<code>IF @x &gt; 0</code> with <code>@x</code> NULL is not TRUE: the <code>ELSE</code> branch runs.' },
    { term: 'ORDER BY in a function', text: 'Put it in the query that uses the function, not inside it.' },
  ],
  links: [
    { topic: 'procedures-vars', name: 'Variables, IF and loops' },
    { topic: 'procedures-procs', name: 'Procedures and functions' },
  ],
}

const triggers: ShortChapter = {
  id: 'triggers',
  title: 'Triggers',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>A <i>trigger</i> is code that runs by itself on <code>INSERT</code>, <code>UPDATE</code> or <code>DELETE</code>.</b> SQL Server has <code>AFTER</code> (= <code>FOR</code>) and <code>INSTEAD OF</code>; there is no <code>BEFORE</code>.'],
    ['<b>It runs once per statement, not once per row.</b> Its rows are in two read-only tables: <code>inserted</code> (new) and <code>deleted</code> (old).'],
    ['<b>So write for many rows:</b> <code>INSERT ... SELECT</code> or a join with <code>inserted</code>. <code>SELECT @x = col FROM inserted</code> silently keeps one row.'],
    ['<b>A bad row has three cures:</b> roll the whole statement back, let <code>INSTEAD OF</code> write only the good rows, or repair the bad ones afterwards.', 'trig-rule'],
    ['<b>Use a constraint when it can say the rule;</b> a trigger for rules across rows or tables, logs and totals.'],
  ]),
  topics: [
    { id: 'tables', label: 'inserted, deleted', title: 'What the two tables hold', html: split('<p><b>inserted</b> and <b>deleted</b> are two temporary tables that only a trigger sees: the new versions of the changed rows and the old ones.</p><p>An <code>UPDATE</code> fills <b>both</b>: join them on the key to compare old and new.</p>' + code(`
FROM inserted i
JOIN deleted d ON d.part_id = i.part_id
WHERE i.price <> d.price`), '<!--fig:trig-tables-->') },
    { id: 'timing', label: 'AFTER, INSTEAD OF', title: 'When each kind runs', html: split('<p><b>AFTER</b>: the rows are already written; check them, log them, or <code>ROLLBACK TRANSACTION</code> (undo the statement; the batch stops with Msg 3609).</p><p><b>INSTEAD OF</b>: nothing is written yet; the trigger does the writing itself, also on a view.</p>', '<!--fig:trig-timing-->') },
    {
      id: 'howto',
      label: 'How to',
      title: 'Log every row that really changed',
      html: howto(
        'Join new rows to old rows on the key and treat them all in one statement.',
        split(
          code(`
CREATE OR ALTER TRIGGER dbo.tr_parts_price_log
ON Parts AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO PriceLog (part_id, old_price, new_price)
    SELECT d.part_id, d.price, i.price
    FROM inserted i
    JOIN deleted d ON d.part_id = i.part_id
    WHERE i.price <> d.price;
END;`),
          steps([
            '<code>ON Parts AFTER UPDATE</code>: which table, which event.',
            '<code>SET NOCOUNT ON</code>: no extra "rows affected" messages.',
            '<code>INSERT ... SELECT</code>: one log row per changed part.',
            '<code>d</code> gives the old price, <code>i</code> the new one.',
            '<code>WHERE</code>: unchanged prices are not logged.',
          ]),
        ),
      ),
    },
  ],
  mix: [
    { a: 'AFTER', x: 'Runs after the change; can undo it.', b: 'INSTEAD OF', y: 'Runs in place of it; writes what it chooses.' },
    { a: 'ROLLBACK', x: 'Loses the good rows of the statement too.', b: 'INSTEAD OF with a filter', y: 'Keeps the good rows.' },
    { a: 'Nested', x: 'A trigger changes another table and fires its trigger (on by default, 32 levels).', b: 'Recursive', y: 'A trigger changes its own table and fires again (off by default).' },
    { a: 'CHECK', x: 'A rule about one row: <code>qty > 0</code>.', b: 'Trigger', y: 'A rule that looks at other rows or tables.' },
  ],
  reminder: `<h3>Remember</h3>
<p>Keep only the good rows, count the others:</p>
${code(`
INSERT INTO T (name)
SELECT name FROM inserted
WHERE name IS NOT NULL;
SET @bad = (SELECT COUNT(*)
  FROM inserted) - @@ROWCOUNT;`)}
<p><code>@@ROWCOUNT</code>: the rows of the statement just before.</p>`,
  question: `<p><b>A bike shop.</b></p>` +
    code(`
CREATE TABLE Parts (part_id INT PRIMARY KEY, part_name VARCHAR(30) NOT NULL, price DECIMAL(6,2) NOT NULL);
CREATE TABLE Orders (order_id INT IDENTITY PRIMARY KEY,
    part_id INT NOT NULL REFERENCES Parts(part_id), qty INT NOT NULL);
INSERT INTO Parts VALUES (1,'Chain',20), (2,'Tube',8), (3,'Lamp',15);`) +
    `<p>Write a trigger on <code>Orders</code> that allows only a quantity from 1 to 10. In an <code>INSERT</code> of many rows keep the good ones and print how many were rejected. Test it with:</p>` +
    code(`INSERT INTO Orders (part_id, qty) VALUES (1, 3), (2, 20), (3, 2);`),
  answer: `<p>Good rows must stay, so <code>INSTEAD OF INSERT</code>: the trigger does the insert itself.</p>` +
    code(`
CREATE OR ALTER TRIGGER dbo.tr_orders_qty
ON Orders INSTEAD OF INSERT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @bad INT;
    INSERT INTO Orders (part_id, qty)
    SELECT part_id, qty FROM inserted
    WHERE qty BETWEEN 1 AND 10;
    SET @bad = (SELECT COUNT(*) FROM inserted) - @@ROWCOUNT;
    IF @bad > 0
        PRINT CAST(@bad AS VARCHAR(10)) + ' row(s) rejected';
END;`) +
    data(['order_id', 'part_id', 'qty'], [['1', '1', '3'], ['2', '3', '2']]) +
    '<p>Messages: <code>1 row(s) rejected</code>. The <code>IDENTITY</code> column is left out: the database numbers the rows.</p>',
  also: [
    { term: 'Three events, one trigger', text: '<code>inserted i FULL OUTER JOIN deleted d</code> on the key: <code>d</code> empty = insert, <code>i</code> empty = delete, both = update.' },
    { term: 'UPDATE(col)', text: 'True when the statement set that column, even to the same value.' },
    { term: 'Stopping recursion', text: 'With <code>RECURSIVE_TRIGGERS ON</code>, update only rows that still need it (<code>WHERE fine IS NULL</code>): the next firing changes 0 rows. It fires even when 0 rows changed, so start with <code>IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;</code>.' },
    { term: 'Constraints first', text: 'A broken constraint stops the statement, so <code>AFTER</code> never runs; <code>INSTEAD OF</code> runs before the check.' },
    { term: 'Never both subtypes', text: 'On each child table: reject when a key of <code>inserted</code> is in the other child.' },
  ],
  links: [
    { topic: 'procedures-trigger-basics', name: 'Trigger basics' },
    { topic: 'procedures-trigger-rules', name: 'Trigger rules' },
    { topic: 'triggers-views-instead', name: 'INSTEAD OF' },
    { topic: 'triggers-views-summary', name: 'Totals, zero rows, nesting' },
  ],
}

const views: ShortChapter = {
  id: 'views',
  title: 'Views, set operations, cursors',
  minutes: 5,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>A <i>view</i> is a saved <code>SELECT</code> with a name.</b> It stores no rows; it runs when used. <code>WITH name AS (...)</code> is a view for one query only (a CTE).'],
    ['<b><i>Set operations</i> combine two results with the same columns:</b> <code>UNION</code>, <code>UNION ALL</code>, <code>INTERSECT</code> (in both), <code>EXCEPT</code> (in the first only).', 'views-setops'],
    ['<b>A view is changed directly only when a row of it is a row of one table.</b> Totals and <code>GROUP BY</code> need an <code>INSTEAD OF</code> trigger on the view.'],
    ['<b>A <i>cursor</i> walks a result row by row.</b> Use it only when one statement cannot do the job, for example to call a procedure per row.', 'views-cursor'],
  ]),
  topics: [
    {
      id: 'average',
      label: 'Average',
      title: 'An average over a grouped view',
      html: split('<p>A view gives totals per room and level. For the average per level, add the totals and the counts first, then divide.</p>' + code(`
SELECT level_name,
  SUM(total_spots) * 1.0 / SUM(nr_classes)
FROM v_room_level
GROUP BY level_name;`), '<!--fig:views-average-->'),
    },
    {
      id: 'howto',
      label: 'How to',
      title: 'A cursor that ends',
      html: howto(
        'Fetch once before the loop and once at the end of its body.',
        split(
          code(`
DECLARE @name VARCHAR(30);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT member_name FROM Enrolments;
OPEN c;
FETCH NEXT FROM c INTO @name;
WHILE @@FETCH_STATUS = 0
BEGIN
    PRINT @name;
    FETCH NEXT FROM c INTO @name;
END;
CLOSE c; DEALLOCATE c;`),
          steps([
            '<code>DECLARE ... CURSOR</code>: the query; <code>LOCAL FAST_FORWARD</code> = this batch, forward only.',
            '<code>OPEN</code>, then the first <code>FETCH</code> into variables in column order.',
            '<code>@@FETCH_STATUS = 0</code>: a row was read.',
            'Work, then <code>FETCH</code> again.',
            '<code>CLOSE</code> and <code>DEALLOCATE</code> free it.',
          ]),
        ),
      ),
    },
  ],
  mix: [
    { a: 'UNION', x: 'Removes duplicate rows.', b: 'UNION ALL', y: 'Keeps every copy.' },
    { a: 'SUM(total) / SUM(count)', x: 'The true average.', b: 'AVG(total / count)', y: 'Average of averages: wrong when group sizes differ.' },
    { a: 'View', x: 'Rows are computed at each use.', b: 'Materialized view', y: 'Rows are stored.' },
    { a: 'View over one table', x: 'Plain columns: you can change it (columns left out need NULL or a default).', b: 'View over joined or grouped rows', y: 'Change it through an <code>INSTEAD OF</code> trigger.' },
  ],
  reminder: `<h3>Remember</h3>
<p>A view stores <code>SUM(price) AS tot, COUNT(price) AS cnt</code> per shop and type. Per type:</p>
${code(`
SELECT type, SUM(tot) * 1.0 / SUM(cnt)
FROM v GROUP BY type;`)}
<p>In a trigger on a view, <code>deleted</code> has the <b>view's</b> columns.</p>`,
  question: `<p><b>A gym.</b></p>` +
    code(`
CREATE TABLE Classes (class_id INT PRIMARY KEY, room VARCHAR(10) NOT NULL,
    level_name VARCHAR(15) NOT NULL, spots INT NOT NULL);
CREATE TABLE Enrolments (enrol_id INT IDENTITY PRIMARY KEY,
    class_id INT NOT NULL REFERENCES Classes(class_id), member_name VARCHAR(30) NOT NULL);
INSERT INTO Classes VALUES (1,'A','Basic',10), (2,'A','Basic',20), (3,'B','Basic',30), (4,'B','Pro',12);
INSERT INTO Enrolments (class_id, member_name) VALUES (1,'Ana'), (1,'Ben'), (4,'Carla');
GO
CREATE VIEW v_room_level AS
SELECT room, level_name, SUM(spots) AS total_spots, COUNT(spots) AS nr_classes
FROM Classes GROUP BY room, level_name;
GO
CREATE VIEW v_class_load AS
SELECT c.class_id, c.level_name, COUNT(e.enrol_id) AS enrolled
FROM Classes c LEFT JOIN Enrolments e ON e.class_id = c.class_id
GROUP BY c.class_id, c.level_name;`) +
    `<ol class="th-parts"><li>Using only <code>v_room_level</code>, give the average spots per class for each level.</li><li>Make <code>DELETE FROM v_class_load WHERE class_id = 1;</code> remove the enrolments of that class and keep the class.</li></ol>`,
  answer: `<p><b>a.</b></p>` +
    code(`
SELECT level_name,
       CAST(SUM(total_spots) * 1.0 / SUM(nr_classes) AS DECIMAL(5,2)) AS avg_spots
FROM v_room_level
GROUP BY level_name
ORDER BY level_name;`) +
    data(['level_name', 'avg_spots'], [['Basic', '20.00'], ['Pro', '12.00']]) +
    `<p><b>b.</b> The view groups rows, so a plain <code>DELETE</code> fails. The trigger deletes from the child table:</p>` +
    code(`
CREATE OR ALTER TRIGGER tr_v_class_load_del
ON v_class_load INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;
    DELETE e FROM Enrolments e
    JOIN deleted d ON d.class_id = e.class_id;
END;
GO
DELETE FROM v_class_load WHERE class_id = 1;
SELECT * FROM v_class_load ORDER BY class_id;`) +
    data(['class_id', 'level_name', 'enrolled'], [['1', 'Basic', '0'], ['2', 'Basic', '0'], ['3', 'Basic', '0'], ['4', 'Pro', '1']]),
  also: [
    { term: 'SCHEMABINDING', text: '<code>WITH SCHEMABINDING</code> stops table changes that would break the view; it needs listed columns and <code>dbo.</code> names.' },
    { term: 'Delete over a join', text: 'A <code>DELETE</code> on a view of joined tables fails (Msg 4405).' },
    { term: 'Chained WITH', text: 'A later CTE may read an earlier one.' },
  ],
  links: [
    { topic: 'triggers-views-views', name: 'Views and WITH' },
    { topic: 'triggers-views-cursors', name: 'Cursors' },
  ],
}

export const CHAPTERS: ShortChapter[] = [conceptual, physical, select, group, change, program, triggers, views]
