// Draws the figures of the DBMS "Theory in short" into src/data/dbmsShort/figures/ (run: node scripts/dbms-short-figures.mjs).
// Every drawing is 400 units wide and takes the theme's colours through the classes of src/ui/dmShortFigure.css and
// src/ui/dbmsShort.css. The model notation is Quaera Model's: a bar is 1, a circle is 0, a crow's foot is many, `<pi>` marks the
// identifier, a half circle is inheritance (a cross in it: never both), a triangle points from a dependent entity to its parent.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const OUT = 'src/data/dbmsShort/figures'
const W = 400

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const n = (v) => Math.round(v * 10) / 10
const text = (x, y, s, cls = '', anchor = 'start') => `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" class="${cls}">${esc(s)}</text>`
const mid = (x, y, s, cls = '') => text(x, y, s, cls, 'middle')
const rect = (x, y, w, h, cls = 'node', rx = 6) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" class="${cls}"/>`
const line = (x1, y1, x2, y2, cls = 'edge') => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" class="${cls}"/>`
const path = (d, cls = 'edge') => `<path d="${d}" class="${cls}"/>`
/** a straight arrow with a filled head */
function arrow(x1, y1, x2, y2, cls = 'edge') {
  const a = Math.atan2(y2 - y1, x2 - x1)
  const p = (back, side) => `${n(x2 - back * Math.cos(a) - side * Math.sin(a))} ${n(y2 - back * Math.sin(a) + side * Math.cos(a))}`
  return line(x1, y1, x2 - 6 * Math.cos(a), y2 - 6 * Math.sin(a), cls) + path(`M${n(x2)} ${n(y2)}L${p(9, 5)}L${p(9, -5)}z`, 'head')
}
/** a box with a title row and lines under it; a line may be [left, right] or [left, right, class] */
function entity(x, y, w, title, rows = [], cls = 'node') {
  const h = 26 + (rows.length ? rows.length * 20 + 6 : 0)
  let s = rect(x, y, w, h, cls) + mid(x + w / 2, y + 18, title, 'h3')
  if (rows.length) s += line(x, y + 26, x + w, y + 26, 'edge')
  rows.forEach((r, i) => {
    const [left, right, rcls] = Array.isArray(r) ? r : [r]
    s += text(x + 8, y + 43 + i * 20, left, `t ${rcls ?? ''}`)
    if (right) s += text(x + w - 8, y + 43 + i * 20, right, 't b', 'end')
  })
  return s
}
/** the end of a relationship line at a box border; `dir` points from the box along the line. */
function end(x, y, dx, dy, min, max, dependent = false) {
  const p = (along, side = 0) => [x + dx * along - dy * side, y + dy * along + dx * side]
  const seg = (a, b) => `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`
  const d = []
  if (max === 'n') d.push(seg(p(12), p(0, -7)), seg(p(12), p(0, 7)))
  else d.push(seg(p(8, -7), p(8, 7)))
  let s = ''
  if (min === 1) d.push(seg(p(18, -7), p(18, 7)))
  else {
    const c = p(21)
    s += `<circle cx="${n(c[0])}" cy="${n(c[1])}" r="4.5" class="ring"/>`
  }
  if (dependent) s += path(`${seg(p(28, -6), p(36))}L${n(p(28, 6)[0])} ${n(p(28, 6)[1])}z`, 'head')
  return path(d.join(''), 'edge') + s
}
/** a small table: header cells and rows of values */
function grid(x, y, widths, head, rows, mark = () => '') {
  const H = 22
  const total = widths.reduce((a, b) => a + b, 0)
  let s = rect(x, y, total, H, 'th-head-cell', 0)
  const cells = [head, ...rows]
  cells.forEach((row, r) => {
    let cx = x
    row.forEach((v, c) => {
      const cls = r ? mark(r - 1, c) : ''
      if (cls) s += rect(cx, y + r * H, widths[c], H, cls, 0)
      s += mid(cx + widths[c] / 2, y + r * H + 16, v, r ? 't' : 't b')
      cx += widths[c]
    })
  })
  for (let r = 0; r <= cells.length; r++) s += line(x, y + r * H, x + total, y + r * H, 'grid-line')
  let cx = x
  for (const w of [0, ...widths]) {
    cx += w
    s += line(cx, y, cx, y + cells.length * H, 'grid-line')
  }
  return s
}
/** the inheritance half circle with its centre of the flat side at (x, y); `exclusive` draws the cross */
function halfCircle(x, y, exclusive) {
  const s = path(`M${n(x - 18)} ${n(y)}A18 18 0 0 1 ${n(x + 18)} ${n(y)}Z`, 'node')
  return exclusive ? s + path(`M${n(x - 7)} ${n(y - 13)}L${n(x + 7)} ${n(y - 3)}M${n(x + 7)} ${n(y - 13)}L${n(x - 7)} ${n(y - 3)}`, 'edge') : s
}

const figures = {}
const fig = (name, h, label, body) => {
  figures[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label)}">${body}</svg>\n`
}

// ---- 1. conceptual model
{
  const y = 36
  fig('er-rel', 158, 'Trainer and GroupClass joined by the relationship leads: one trainer leads zero or many classes, each class has exactly one trainer',
    entity(8, y, 130, 'Trainer', [['staff_no', '<pi>'], 'name']) +
    entity(262, y, 130, 'GroupClass', [['class_code', '<pi>'], 'title']) +
    line(138, y + 36, 262, y + 36) + end(138, y + 36, 1, 0, 1, 1) + end(262, y + 36, -1, 0, 0, 'n') +
    mid(200, y + 26, 'leads', 's') +
    text(140, y + 60, '1,1', 'ta') + text(260, y + 60, '0,n', 'tb', 'end') +
    mid(200, 16, 'Conceptual model', 'h') +
    text(8, 130, 'A class has exactly one trainer (1,1).', 's') +
    text(8, 150, 'A trainer leads 0 or many classes (0,n).', 's'))
}
{
  const rows = [
    [1, 1, 'bar + bar', '1,1: exactly one'],
    [0, 1, 'circle + bar', '0,1: none or one'],
    [1, 'n', 'bar + foot', '1,n: one or more'],
    [0, 'n', 'circle + foot', '0,n: none or many'],
  ]
  fig('er-symbols', 168, 'The four line ends: bar and bar is exactly one, circle and bar is none or one, bar and foot is one or more, circle and foot is none or many',
    rows.map(([min, max, name, means], i) => {
      const y = 22 + i * 40
      return rect(96, y - 14, 30, 28, 'node', 3) + line(8, y, 96, y) + end(96, y, -1, 0, min, max) + text(140, y - 3, means, 'b') + text(140, y + 14, name, 's')
    }).join(''))
}
fig('er-entity', 108, 'The entity Member has the attributes member_id, full_name and email; two instances are two concrete members',
  entity(8, 8, 160, 'Member (entity)', [['member_id', '<pi>'], 'full_name', 'email']) +
  text(196, 26, 'instances:', 's') +
  rect(196, 34, 196, 28) + text(206, 53, '1, Ana, ana@mail', 't') +
  rect(196, 68, 196, 28) + text(206, 87, '2, Ben, ben@mail', 't'))
fig('er-dependent', 130, 'InvoiceLine depends on Invoice: a triangle points to the parent, and a line is identified by the invoice number plus its line number',
  entity(8, 20, 130, 'Invoice', [['invoice_no', '<pi>'], 'issued_on']) +
  entity(262, 20, 130, 'InvoiceLine', [['line_no', '<pi>'], 'quantity']) +
  line(138, 56, 262, 56) + end(138, 56, 1, 0, 1, 1) + end(262, 56, -1, 0, 0, 'n', true) +
  mid(200, 46, 'has', 's') +
  text(140, 80, '1,1', 'ta') + text(214, 80, '0,n', 'tb', 'end') +
  text(8, 108, 'Triangle: the line is identified through its invoice.', 's') +
  text(8, 126, 'Line 1 of invoice 7 and line 1 of invoice 8 differ.', 's'))
fig('er-assoc', 216, 'A many-to-many relationship with its own attribute becomes a third entity, Booking, that depends on both Member and GroupClass',
  entity(4, 34, 122, 'Member', [['member_no', '<pi>']]) +
  entity(274, 34, 122, 'GroupClass', [['class_code', '<pi>']]) +
  entity(153, 106, 94, 'Booking', ['booked_on']) +
  path('M65 86V132H153') + path('M335 86V132H247') +
  end(65, 86, 0, 1, 1, 1) + end(153, 132, -1, 0, 0, 'n', true) +
  end(335, 86, 0, 1, 1, 1) + end(247, 132, 1, 0, 0, 'n', true) +
  text(78, 106, '1,1', 'ta') + text(116, 154, '0,n', 'tb') + text(322, 106, '1,1', 'ta', 'end') + text(284, 154, '0,n', 'tb', 'end') +
  mid(200, 18, 'The booking date belongs to the pair', 's') +
  mid(200, 188, 'Booking has no identifier of its own:', 's') +
  mid(200, 208, 'a member books one class at most once.', 's'))
fig('er-inherit', 204, 'RegularMember and StudentMember inherit from Member; the cross in the half circle means nobody is both',
  entity(130, 4, 140, 'Member', [['member_no', '<pi>'], 'name']) +
  line(200, 76, 200, 88) + halfCircle(200, 106, true) +
  line(182, 106, 90, 106) + line(90, 106, 90, 126) + line(218, 106, 310, 106) + line(310, 106, 310, 126) +
  path('M200 76l-6 10h12z', 'head') +
  entity(20, 126, 140, 'RegularMember', ['monthly_fee']) +
  entity(240, 126, 140, 'StudentMember', ['school_name']) +
  mid(200, 200, 'cross = never both', 's'))

// ---- 2. physical model
fig('pdm-rel', 182, 'The same relationship as tables: GroupClasses has the column staff_id, a foreign key to Trainers',
  text(8, 16, 'Trainers', 'h') + grid(8, 24, [62, 70], ['staff_id', 'name'], [['10', 'Sofia'], ['11', 'Tiago']], (r, c) => (c === 0 ? 'mark-a' : '')) +
  text(180, 16, 'GroupClasses', 'h') + grid(180, 24, [76, 74, 62], ['class_code', 'title', 'staff_id'], [['100', 'Yoga', '10'], ['101', 'Pilates', '10']], (r, c) => (c === 2 ? 'mark-a' : '')) +
  text(39, 112, 'PK', 'ta', 'middle') + text(361, 112, 'FK', 'ta', 'middle') +
  text(8, 140, 'PK = primary key: unique, never empty.', 's') +
  text(8, 158, 'FK = foreign key: holds a PK value of another table.', 's') +
  text(8, 176, 'The FK is on the "many" side: one value per cell.', 's'))
fig('pdm-junction', 190, 'A many-to-many relationship becomes a junction table Bookings with two foreign keys that together are its primary key',
  entity(4, 6, 118, 'Members', [['member_no', 'PK']]) +
  entity(278, 6, 118, 'Classes', [['class_code', 'PK']]) +
  entity(110, 92, 180, 'Bookings', [['member_no', 'PK, FK'], ['class_code', 'PK, FK'], 'booked_on']) +
  arrow(130, 92, 82, 58) + arrow(270, 92, 318, 58) +
  mid(200, 20, 'M:N needs', 's') + mid(200, 38, 'a third table', 's'))
fig('pdm-dependent', 122, 'A dependent entity gets a composite primary key: the parent key plus its own number',
  entity(4, 18, 128, 'Orders', [['order_id', 'PK']]) +
  entity(212, 18, 184, 'OrderLines', [['order_id', 'PK, FK'], ['line_no', 'PK']]) +
  arrow(212, 58, 132, 58) +
  mid(200, 112, 'two columns make one primary key (composite)', 's'))
fig('pdm-inherit', 214, 'Inheritance as tables: each child table uses the parent key as its own primary key and as a foreign key',
  entity(120, 4, 160, 'Member', [['member_no', 'PK'], 'name']) +
  entity(4, 112, 190, 'RegularMember', [['member_no', 'PK, FK'], 'monthly_fee']) +
  entity(206, 112, 190, 'StudentMember', [['member_no', 'PK, FK'], 'school_name']) +
  arrow(70, 112, 135, 76) + arrow(330, 112, 265, 76) +
  mid(200, 208, 'one parent row, at most one child row per table', 's'))
fig('pdm-anomaly', 182, 'One table repeats the publisher address on two book rows; changing only one row leaves two different addresses',
  text(8, 16, 'One table: the address is repeated', 'h3') +
  grid(8, 24, [100, 100, 150], ['book', 'publisher', 'address'], [['Data Smart', 'Wiley', 'Chichester'], ['Lifecycle', 'Wiley', 'Weinheim']], (r, c) => (c === 2 ? 'mark-b' : '')) +
  text(8, 118, 'Update: one row changed, the other forgot.', 's') +
  text(8, 138, 'Insert: a new publisher needs a book first.', 's') +
  text(8, 158, 'Delete: the last book takes the publisher along.', 's') +
  text(8, 178, 'Cure: one table per fact (normal forms).', 's'))

// ---- 3. SELECT
{
  const steps = [['FROM, JOIN ... ON', 'build the rows'], ['WHERE', 'drop rows'], ['GROUP BY', 'make groups'], ['HAVING', 'drop groups'], ['SELECT, DISTINCT', 'pick columns'], ['ORDER BY, TOP', 'sort and cut']]
  fig('select-order', 236, 'The order in which a SELECT runs: FROM and JOIN, then WHERE, GROUP BY, HAVING, SELECT and DISTINCT, ORDER BY and TOP',
    steps.map(([k, what], i) => {
      const y = 4 + i * 39
      return rect(8, y, 230, 30) + text(18, y + 20, `${i + 1}. ${k}`, 'b') + text(252, y + 20, what, 's') + (i < steps.length - 1 ? arrow(123, y + 30, 123, y + 39) : '')
    }).join(''))
}
{
  // members 1 Ana, 2 Ben, 3 Carla; bookings 10 -> 1, 11 -> 2, 12 -> 9
  const block = (x, y, title, rows, note) =>
    text(x, y, title, 'h3') + grid(x, y + 8, [58, 52], ['name', 'booking'], rows.map((r) => r.slice(0, 2)), (r) => rows[r][2] ?? '') + text(x, y + 8 + (rows.length + 1) * 22 + 16, note, 's')
  fig('select-joins', 372, 'On the same six rows INNER JOIN keeps 2 matched rows, LEFT JOIN also keeps Carla without a booking, FULL JOIN also keeps booking 12 without a member',
    text(8, 16, 'Members', 'h3') + grid(8, 24, [34, 62], ['id', 'name'], [['1', 'Ana'], ['2', 'Ben'], ['3', 'Carla']]) +
    text(160, 16, 'Bookings', 'h3') + grid(160, 24, [62, 82], ['booking', 'member_id'], [['10', '1'], ['11', '2'], ['12', '9']]) +
    text(312, 56, 'match on', 's') + text(312, 76, 'id =', 's') + text(312, 96, 'member_id', 's') +
    block(8, 144, 'INNER JOIN', [['Ana', '10'], ['Ben', '11']], 'matches only') +
    block(145, 144, 'LEFT JOIN', [['Ana', '10'], ['Ben', '11'], ['Carla', 'NULL', 'mark-a']], 'all members') +
    block(282, 144, 'FULL JOIN', [['Ana', '10'], ['Ben', '11'], ['Carla', 'NULL', 'mark-a'], ['NULL', '12', 'mark-b']], 'both sides') +
    text(8, 326, 'Blue: a member without a booking.', 's') +
    text(8, 346, 'Orange: a booking without a member.', 's') +
    text(8, 366, 'RIGHT JOIN = matches + the orange row.', 's'))
}
fig('select-null', 196, 'A comparison with NULL gives UNKNOWN, and WHERE keeps only rows that give TRUE',
  text(8, 16, 'city is NULL for Carla', 'h3') +
  [["city = 'Lisbon'", 'UNKNOWN', 'dropped', 'mark-b'], ["city <> 'Lisbon'", 'UNKNOWN', 'dropped', 'mark-b'], ['city IS NULL', 'TRUE', 'kept', 'mark-a']].map(([cond, res, what, cls], i) => {
    const y = 28 + i * 40
    return rect(8, y, 150, 30) + text(18, y + 20, cond, 't') + arrow(158, y + 15, 188, y + 15) + rect(188, y, 100, 30, cls) + mid(238, y + 20, res, 't b') + arrow(288, y + 15, 318, y + 15) + text(324, y + 20, what, 'b')
  }).join('') +
  text(8, 168, 'WHERE keeps a row only for TRUE.', 's') +
  text(8, 188, 'UNKNOWN is not TRUE, so the row goes.', 's'))

// ---- 4. groups
fig('group-rows', 236, 'WHERE drops one sale, GROUP BY puts the rest into one group per brand, HAVING drops the group with one row',
  text(8, 16, 'rows', 'h3') + grid(8, 24, [56, 46], ['brand', 'price'], [['Apex', '500'], ['Apex', '300'], ['Apex', '520'], ['Bolt', '400']], (r) => (r === 1 ? 'mark-gone' : '')) +
  text(8, 152, 'WHERE price >= 350', 't b') + text(8, 170, 'drops the 300 row', 's') +
  arrow(116, 74, 146, 74) +
  text(154, 16, 'groups', 'h3') +
  rect(154, 24, 110, 52, 'whole') + text(164, 44, 'Apex', 'b') + text(164, 64, '500, 520', 't') +
  rect(154, 88, 110, 52, 'node') + text(164, 108, 'Bolt', 'b') + text(164, 128, '400', 't') +
  text(154, 170, 'GROUP BY brand', 't b') +
  arrow(268, 50, 298, 50) +
  text(304, 16, 'result', 'h3') + grid(304, 24, [50, 38], ['brand', 'n'], [['Apex', '2']]) +
  text(392, 152, 'HAVING COUNT(*) >= 2', 't b', 'end') + text(392, 170, 'drops the Bolt group', 's', 'end') +
  text(8, 210, 'WHERE looks at one row, HAVING at one group.', 's') +
  text(8, 230, 'One group gives one row of the result.', 's'))
fig('group-notin', 190, 'NOT IN against a list with NULL is never TRUE; NOT EXISTS looks for a matching row and is not disturbed',
  text(8, 16, 'sold bike_id values: 1, 4, NULL', 'h3') +
  rect(8, 28, 384, 68, 'node') + text(18, 48, '3 NOT IN (1, 4, NULL)', 't b') +
  text(18, 68, '3 <> 1 AND 3 <> 4 AND 3 <> NULL', 't') +
  text(18, 86, 'TRUE and TRUE and UNKNOWN = UNKNOWN: row dropped', 't') +
  rect(8, 108, 384, 50, 'mark-a') + text(18, 128, 'NOT EXISTS (a sale of bike 3)', 't b') + text(18, 148, 'no sale matches: TRUE, bike 3 is listed', 't') +
  text(8, 180, 'One NULL in the list empties the NOT IN result.', 's'))

// ---- 5. changes
fig('change-atomic', 136, 'One INSERT of three rows where the third breaks a CHECK adds no row at all',
  text(8, 16, 'one INSERT, three rows', 'h3') +
  grid(8, 24, [50, 56], ['row', 'fee'], [['1', '3.00'], ['2', '4.00'], ['3', '-1.00']], (r) => (r === 2 ? 'mark-b' : '')) +
  arrow(120, 68, 160, 68) +
  rect(160, 48, 110, 40) + mid(215, 66, 'CHECK', 't b') + mid(215, 82, 'fee >= 0', 't') +
  arrow(270, 68, 300, 68) +
  text(306, 62, '0 rows', 'b') + text(306, 80, 'added', 'b') +
  text(8, 130, 'A statement is all or nothing.', 's'))
{
  const panel = (y, title, plans, members, note, cls) =>
    text(8, y, title, 'h3') + grid(8, y + 8, [56, 56], ['plan_id', 'name'], plans) + grid(150, y + 8, [50, 56], ['name', 'plan_id'], members, (r, c) => (cls && r === 0 ? cls : '')) + text(266, y + 30, note[0], 't') + text(266, y + 48, note[1], 't')
  fig('change-actions', 414, 'Deleting plan 1: NO ACTION refuses, CASCADE deletes the member with it, SET NULL keeps the member with an empty plan',
    panel(16, 'Before: DELETE plan 1', [['1', 'Basic'], ['2', 'Pro']], [['Ana', '1'], ['Ben', '2']], ['Ana points', 'to plan 1'], 'mark-a') +
    panel(116, 'NO ACTION (default)', [['1', 'Basic'], ['2', 'Pro']], [['Ana', '1'], ['Ben', '2']], ['error,', 'nothing changes'], '') +
    panel(216, 'ON DELETE CASCADE', [['2', 'Pro']], [['Ben', '2']], ['plan 1 and', 'Ana are gone'], '') +
    panel(312, 'ON DELETE SET NULL', [['2', 'Pro']], [['Ana', 'NULL'], ['Ben', '2']], ['Ana stays,', 'plan is empty'], 'mark-b'))
}

// ---- 6. programming
fig('program-exec', 148, 'EXEC sends the input values to the procedure; the OUTPUT parameter carries the result back into the caller variable',
  rect(8, 30, 140, 70) + mid(78, 58, 'your batch', 'h3') + mid(78, 80, '@n', 't b') +
  rect(252, 30, 140, 70) + mid(322, 58, 'procedure', 'h3') + mid(322, 80, '@cnt', 't b') +
  arrow(148, 46, 252, 46) + mid(200, 34, 'input: 1', 's') +
  arrow(252, 86, 148, 86, 'move') + mid(200, 106, 'OUTPUT: 2', 's') +
  mid(200, 132, 'Write OUTPUT in the definition and in EXEC.', 's'))
fig('program-while', 176, 'A WHILE loop tests the condition, runs the body and returns; BREAK leaves the loop, CONTINUE jumps back to the test',
  rect(120, 4, 160, 34) + mid(200, 26, 'condition TRUE?', 't b') +
  arrow(200, 38, 200, 62) + text(208, 54, 'yes', 's') +
  rect(120, 62, 160, 34) + mid(200, 84, 'body', 't b') +
  path('M120 79H92V21H114', 'edge') + path('M120 21l-9 -5v10z', 'head') + text(4, 50, 'CONTINUE', 't b') + text(4, 68, 'or END', 's') +
  path('M280 21h60v108', 'edge') + path('M340 137l-5 -9h10z', 'head') + text(348, 56, 'no', 's') +
  arrow(200, 96, 200, 137) + text(208, 120, 'BREAK', 't b') +
  rect(120, 138, 260, 34) + mid(250, 160, 'the statement after the loop', 't b'))

// ---- 7. triggers
{
  const col = (x, title, old, neu) =>
    mid(x + 62, 16, title, 'h3') +
    text(x, 40, 'deleted (old)', 't b') + (old ? grid(x, 46, [40, 84], ['id', 'price'], old) : rect(x, 46, 124, 66, 'gone') + mid(x + 62, 84, 'empty', 's')) +
    text(x, 136, 'inserted (new)', 't b') + (neu ? grid(x, 142, [40, 84], ['id', 'price'], neu) : rect(x, 142, 124, 66, 'gone') + mid(x + 62, 180, 'empty', 's'))
  fig('trig-tables', 236, 'INSERT fills only inserted, DELETE fills only deleted, UPDATE fills both: the old rows in deleted and the new rows in inserted',
    col(4, 'INSERT', null, [['3', '15'], ['4', '6']]) +
    col(138, 'UPDATE +5', [['1', '20'], ['2', '8']], [['1', '25'], ['2', '13']]) +
    col(272, 'DELETE', [['1', '25'], ['2', '13']], null) +
    mid(200, 230, 'One statement, one firing: all its rows are there.', 's'))
}
{
  const col = (x, title, steps) =>
    mid(x + 92, 16, title, 'h3') +
    steps.map(([s, cls], i) => {
      const y = 26 + i * 48
      return rect(x, y, 184, 34, cls) + mid(x + 92, y + 22, s, 't') + (i < steps.length - 1 ? arrow(x + 92, y + 34, x + 92, y + 48) : '')
    }).join('')
  fig('trig-timing', 244, 'AFTER runs when the rows are written and can roll them back; INSTEAD OF runs in place of the change, before the constraints, and writes what it chooses',
    col(8, 'AFTER', [['statement', 'node'], ['constraints checked', 'node'], ['rows written', 'node'], ['trigger: check, log, ROLLBACK', 'mark-a']]) +
    col(208, 'INSTEAD OF', [['statement', 'node'], ['trigger runs instead', 'mark-b'], ['it writes the rows it wants', 'node'], ['constraints checked', 'node']]) +
    text(8, 232, 'A broken constraint stops AFTER before it starts.', 's'))
}
fig('trig-rule', 150, 'Three rows arrive, one breaks the rule: AFTER with ROLLBACK adds nothing, INSTEAD OF adds the two good ones',
  text(8, 16, '3 new rows: 2 good, 1 bad', 'h3') +
  rect(8, 28, 180, 56, 'mark-a') + mid(98, 50, 'AFTER + ROLLBACK', 't b') + mid(98, 72, '0 rows added', 't') +
  rect(212, 28, 180, 56, 'mark-b') + mid(302, 50, 'INSTEAD OF + filter', 't b') + mid(302, 72, '2 added, 1 rejected', 't') +
  text(8, 110, 'Rule "all or nothing": AFTER and ROLLBACK.', 's') +
  text(8, 132, 'Rule "keep the good rows": INSTEAD OF.', 's'))

// ---- 8. views, sets, cursors
{
  const venn = (x, y, title, result, part) => {
    const a = `<circle cx="${x + 36}" cy="${y + 40}" r="30" class="set"/>`
    const b = `<circle cx="${x + 70}" cy="${y + 40}" r="30" class="set"/>`
    const lens = `M${x + 53} ${y + 15.3}a30 30 0 0 1 0 49.4a30 30 0 0 1 0 -49.4z`
    const fill = {
      union: `<circle cx="${x + 36}" cy="${y + 40}" r="30" class="mark-a"/><circle cx="${x + 70}" cy="${y + 40}" r="30" class="mark-a"/>`,
      inter: `<path d="${lens}" class="mark-a"/>`,
      except: `<path d="M${x + 53} ${y + 15.3}a30 30 0 1 0 0 49.4a30 30 0 0 1 0 -49.4z" class="mark-a"/>`,
    }[part]
    return fill + a + b + mid(x + 24, y + 45, '1', 't b') + mid(x + 53, y + 45, '2', 't b') + mid(x + 82, y + 45, '3', 't b') + mid(x + 53, y + 90, title, 't b') + mid(x + 53, y + 108, result, 't')
  }
  fig('views-setops', 172, 'For A with values 1 and 2 and B with values 2 and 3: UNION gives 1, 2, 3; INTERSECT gives 2; EXCEPT gives 1',
    mid(200, 16, 'A = {1, 2}   B = {2, 3}', 'h3') +
    venn(8, 26, 'UNION', '1, 2, 3', 'union') + venn(147, 26, 'INTERSECT', '2', 'inter') + venn(286, 26, 'EXCEPT', '1', 'except') +
    mid(200, 164, 'UNION ALL keeps every copy, the others do not.', 's'))
}
fig('views-average', 190, 'Averaging the averages of two rooms gives 22.5; the sum of spots divided by the number of classes gives 20',
  text(8, 16, 'v_room_level: one row per room', 'h3') +
  grid(8, 24, [60, 90, 90, 90], ['room', 'total_spots', 'nr_classes', 'room avg'], [['A', '30', '2', '15'], ['B', '30', '1', '30']]) +
  rect(8, 104, 384, 30, 'mark-b') + text(18, 124, 'average of averages: (15 + 30) / 2 = 22.5  wrong', 't') +
  rect(8, 142, 384, 30, 'mark-a') + text(18, 162, 'sum / count: (30 + 30) / (2 + 1) = 20  right', 't') +
  text(8, 188, 'The rooms have different numbers of classes.', 's'))
fig('views-cursor', 236, 'A cursor: DECLARE, OPEN, first FETCH, a loop while the fetch status is 0 that works on the row and fetches again, then CLOSE and DEALLOCATE',
  rect(90, 4, 220, 30) + mid(200, 24, 'DECLARE ... CURSOR, OPEN', 't') + arrow(200, 34, 200, 48) +
  rect(90, 48, 220, 30) + mid(200, 68, 'FETCH the first row', 't') + arrow(200, 78, 200, 92) +
  rect(90, 92, 220, 30, 'mark-a') + mid(200, 112, '@@FETCH_STATUS = 0 ?', 't b') + arrow(200, 122, 200, 146) + text(208, 138, 'yes', 's') +
  rect(90, 146, 220, 30) + mid(200, 166, 'work, FETCH the next row', 't') +
  path('M90 161H50V107H84', 'edge') + path('M90 107l-9 -5v10z', 'head') +
  path('M310 107h40v92h-44', 'edge') + path('M300 199l9 -5v10z', 'head') + text(318, 100, 'no', 's') +
  rect(90, 184, 210, 30) + mid(195, 204, 'CLOSE, DEALLOCATE', 't') +
  mid(200, 232, 'Forget the second FETCH and the loop never ends.', 's'))

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const [name, svg] of Object.entries(figures)) writeFileSync(`${OUT}/${name}.svg`, svg)
console.log(`${Object.keys(figures).length} figures`)
