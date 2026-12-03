// A SQL Server script from PowerDesigner, made runnable in DuckDB. translate.py has already turned the
// single statements (guarded drops, descriptions, NONCLUSTERED, IDENTITY); what is left is the order
// and the keys: PowerDesigner drops the foreign keys, drops the tables, creates the tables and only then
// adds every foreign key with ALTER TABLE, which DuckDB cannot do. So the ALTERs are folded into their
// CREATE TABLE (the plan of ddlPlan.ts, which also puts referenced tables first) and the statements run
// in an order that works: drops, tables, the rest.
import type { TranslatedStatement } from '../dialects/tsql'
import { createTableSql, planDdl, readIdent, splitStatements, splitTopLevel, stripComments, type PlannedTable } from './ddlPlan'

const LEADING_COMMENTS = /^\s*(?:(?:--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*/
const CREATE_TABLE = /^create\s+table\s+/i
const ALTER_ADD = /^alter\s+table\s+/i
const DROP_TABLE = /^drop\s+table\s+if\s+exists\s+/i
const DROP_FIRST = /^drop\s+(index|view)\b/i

const code = (sql: string) => stripComments(sql).trim()

/** The table an ALTER TABLE … or CREATE TABLE … statement is about, as ddlPlan folds names. */
function tableOf(stmt: string, head: RegExp): string | null {
  const m = head.exec(stmt)
  return m ? (readIdent(stmt, m[0].length)?.folded ?? null) : null
}

/**
 * Folds `ALTER TABLE t ADD …` into the CREATE TABLE of t, when t is created in the same script.
 * Returns the statements as they will run (same order as the script, so the translation view still
 * matches the editor) with `rank` set when they must run in another order (see `runOrder`).
 * A script without such ALTERs comes back as it was.
 */
export function foldKeys(statements: TranslatedStatement[]): TranslatedStatement[] {
  const pieces = statements.map((st) => (st.target ? splitStatements(st.target) : []))
  const creates = new Map<string, number>()
  pieces.forEach((ps, i) => {
    const create = ps.find((p) => CREATE_TABLE.test(p))
    const key = create && tableOf(create, CREATE_TABLE)
    if (key) creates.set(key, i)
  })
  const alters = new Set<number>()
  const refused = new Map<number, string>()
  const columns = tableColumns([...creates.values()].map((i) => pieces[i].find((p) => CREATE_TABLE.test(p))!))
  pieces.forEach((ps, i) => {
    if (ps.length !== 1 || !ALTER_ADD.test(ps[0])) return
    const key = tableOf(ps[0], ALTER_ADD) ?? ''
    if (!creates.has(key)) return
    const missing = missingColumns(ps[0], columns.get(key))
    if (missing) refused.set(i, missing)
    else alters.add(i)
  })
  if (!alters.size) return statements.map((st, i) => refusedOrExisting(st, pieces[i], refused.get(i), creates))

  const plan = planDdl([...creates.values()].map((i) => pieces[i].find((p) => CREATE_TABLE.test(p))!).concat([...alters].map((i) => pieces[i][0])).join(';\n'))
  const byKey = new Map(plan.tables.map((t, n) => [t.key, { table: t, n }]))
  const folded = new Set([...alters].filter((i) => !plan.extras.includes(pieces[i][0])))

  const out = statements.map((st, i): TranslatedStatement => {
    const key = [...creates].find(([, at]) => at === i)?.[0]
    const hit = key ? byKey.get(key) : undefined
    if (hit) {
      const before = pieces[i].filter((p) => !CREATE_TABLE.test(p))
      const head = LEADING_COMMENTS.exec(st.target!)?.[0].trim()
      const target = [...before, createTableSql(hit.table)].join(';\n')
      return { ...st, target: head ? `${head}\n${target}` : target, rank: 2 * 1e6 + hit.n }
    }
    if (folded.has(i)) {
      const into = tableOf(pieces[i][0], ALTER_ADD)!
      const table = byKey.get(into)!.table
      const said = [
        `Not run on its own: DuckDB can only add a constraint while it creates the table, so this is part of CREATE TABLE ${table.name}. SQL Server checks the rows already in the table when the ALTER runs; here each row is checked as it is inserted.`,
        ...nullableUnique(pieces[i][0], columns.get(into)),
      ]
      return { ...st, target: '', notes: [...st.notes, ...said] }
    }
    return refusedOrExisting(st, pieces[i], refused.get(i), creates)
  })

  const placed = out.map((st, i) => {
    const target = code(st.target ?? '')
    if (DROP_FIRST.test(target)) return { ...st, rank: 0 + i / 1e6 }
    if (DROP_TABLE.test(target)) {
      const hit = byKey.get(readIdent(target, DROP_TABLE.exec(target)![0].length)?.folded ?? '')
      // Tables that refer to others are dropped first: the reverse of the order they are created in.
      return { ...st, rank: 1e6 + (hit ? plan.tables.length - hit.n : plan.tables.length + 1) }
    }
    return st.rank === undefined ? { ...st, rank: 3 * 1e6 + i } : st
  })
  // Notes of the plan that belong to no statement (a circle of tables: a key left out).
  if (plan.notes.length) {
    const first = placed.findIndex((st) => st.rank !== undefined && st.rank >= 2e6 && st.rank < 3e6)
    if (first >= 0) placed[first] = { ...placed[first], notes: [...placed[first].notes, ...plan.notes.map((n) => `${n.statement}: ${n.message}`)] }
  }
  return placed
}

// ---------------------------------------------------------------- ALTER TABLE … ADD constraints

interface Column {
  nullable: boolean
}

const ITEM_IS_CONSTRAINT = /^(constraint|primary\s+key|unique|check|foreign\s+key)\b/i

/** The columns of each CREATE TABLE (folded name → column → nullable). */
function tableColumns(creates: string[]): Map<string, Map<string, Column>> {
  const out = new Map<string, Map<string, Column>>()
  for (const t of planDdl(creates.join(';\n')).tables) out.set(t.key, columnsOf(t))
  return out
}

function columnsOf(t: PlannedTable): Map<string, Column> {
  const cols = new Map<string, Column>()
  for (const item of t.items) {
    if (ITEM_IS_CONSTRAINT.test(item)) continue
    const id = readIdent(item, 0)
    if (id) cols.set(id.folded, { nullable: !/\b(not\s+null|primary\s+key)\b/i.test(item.slice(id.end)) })
  }
  for (const item of t.items) {
    const pk = /primary\s+key\s*\(([^)]*)\)/i.exec(item)
    if (pk) for (const c of splitTopLevel(pk[1], ',')) { const col = cols.get(foldName(c)); if (col) col.nullable = false }
  }
  return cols
}

const foldName = (s: string) => readIdent(s, 0)?.folded ?? s.trim().toLowerCase()

interface AddAction {
  /** CONSTRAINT name as written, or null. */
  name: string | null
  kind: 'unique' | 'primary' | 'check' | 'foreign'
  /** UNIQUE / PRIMARY KEY / FOREIGN KEY columns; the condition of a CHECK. */
  body: string
  /** The rest of a FOREIGN KEY (REFERENCES …). */
  rest: string
}

/** `ALTER TABLE t ADD [CONSTRAINT n] UNIQUE (…), …`: the table and its actions; null when any action is not a constraint (ADD a column…). */
function readAddConstraints(stmt: string): { table: string; bare: string; actions: AddAction[] } | null {
  const m = ALTER_ADD.exec(stmt)
  const id = m && readIdent(stmt, m[0].length)
  if (!id) return null
  const parts = splitTopLevel(stmt.slice(id.end), ',')
  const actions: AddAction[] = []
  for (const [n, raw] of parts.entries()) {
    let part = raw
    const add = /^add\s+/i.exec(part)
    if (add) part = part.slice(add[0].length)
    else if (n === 0) return null
    let name: string | null = null
    const c = /^constraint\s+/i.exec(part)
    if (c) {
      const nm = readIdent(part, c[0].length)
      if (!nm) return null
      name = nm.raw
      part = part.slice(nm.end).trim()
    }
    const kind = /^unique\b/i.test(part) ? 'unique' : /^primary\s+key\b/i.test(part) ? 'primary' : /^check\b/i.test(part) ? 'check' : /^foreign\s+key\b/i.test(part) ? 'foreign' : null
    if (!kind) return null
    const open = part.indexOf('(')
    const close = open < 0 ? -1 : matchingParen(part, open)
    if (close < 0) return null
    actions.push({ name, kind, body: part.slice(open + 1, close).trim(), rest: part.slice(close + 1).trim() })
  }
  return { table: id.raw, bare: id.bare, actions }
}

function matchingParen(s: string, open: number): number {
  let depth = 0
  for (let i = open; i < s.length; i++) {
    const c = s[i]
    if (c === "'" || c === '"') {
      const q = c
      for (i++; i < s.length && !(s[i] === q && s[i + 1] !== q); i++) if (s[i] === q) i++
    } else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return -1
}

// Words a CHECK condition may hold that are not columns.
const NOT_COLUMNS = new Set(
  ('and or not in is null like ilike between true false case when then else end exists escape collate as similar to any all some ' +
    'date time timestamp interval int integer bigint smallint tinyint decimal numeric varchar char text nvarchar nchar real float double boolean bit year month day hour minute second')
    .split(' '),
)

/** The columns a constraint names that the table does not have, as a note; null when all are there (or the table is unknown). */
function missingColumns(stmt: string, cols: Map<string, Column> | undefined): string | null {
  const add = readAddConstraints(stmt)
  if (!add || !cols) return null
  const missing: string[] = []
  for (const a of add.actions) {
    const names = a.kind === 'check' ? checkColumns(a.body) : splitTopLevel(a.body, ',').map((c) => c.trim())
    for (const n of names) if (!cols.has(foldName(n)) && !missing.includes(n)) missing.push(n)
  }
  if (!missing.length) return null
  const list = missing.join(', ')
  return `Not run: ${list} ${missing.length === 1 ? 'is not a column' : 'are not columns'} of ${add.bare}. SQL Server rejects this ALTER too (Invalid column name), and the table stays as it was.`
}

/** Names in a CHECK condition that look like columns: not keywords, not function names, not in quotes. */
function checkColumns(cond: string): string[] {
  const out: string[] = []
  const re = /'(?:[^']|'')*'|"((?:[^"]|"")+)"|([A-Za-z_][\w$]*)(\s*\()?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(cond))) {
    if (m[1]) out.push(`"${m[1]}"`)
    else if (m[2] && !m[3] && !NOT_COLUMNS.has(m[2].toLowerCase()) && !/^\d/.test(m[2])) out.push(m[2])
  }
  return out
}

const ONE_NULL = (cols: string) =>
  `UNIQUE on ${cols}, which allows NULL: SQL Server accepts only one NULL there (a second one is a duplicate key); DuckDB, like the SQL standard, accepts any number.`

function nullableUnique(stmt: string, cols: Map<string, Column> | undefined): string[] {
  const add = readAddConstraints(stmt)
  if (!add || !cols) return []
  const loose = add.actions.filter((a) => a.kind === 'unique').flatMap((a) => splitTopLevel(a.body, ',').filter((c) => cols.get(foldName(c))?.nullable))
  return loose.length ? [ONE_NULL(loose.join(', '))] : []
}

/**
 * An ALTER TABLE … ADD constraint that is not folded: refused (a missing column), or on a table the script
 * does not create (it already exists, e.g. a dataset loaded before). DuckDB adds no constraint to an existing
 * table, so a UNIQUE becomes a unique index (same rule, existing duplicates make it fail as in SQL Server),
 * a PRIMARY KEY is added by DuckDB itself, and a CHECK or FOREIGN KEY is left out with a note.
 */
function refusedOrExisting(st: TranslatedStatement, pieces: string[], refused: string | undefined, creates: Map<string, number>): TranslatedStatement {
  if (refused) return { ...st, target: '', notes: [...st.notes, refused] }
  if (pieces.length !== 1 || !ALTER_ADD.test(pieces[0]) || creates.has(tableOf(pieces[0], ALTER_ADD) ?? '')) return st
  const add = readAddConstraints(pieces[0])
  if (!add) return st
  const run: string[] = []
  const notes: string[] = []
  for (const a of add.actions) {
    const label = a.name ?? `(${a.body})`
    if (a.kind === 'unique') {
      const cols = splitTopLevel(a.body, ',')
      const name = a.name ?? `UQ_${add.bare}_${cols.map((c) => c.replace(/\W+/g, '')).join('_')}`
      run.push(`CREATE UNIQUE INDEX ${name} ON ${add.table} (${a.body})`)
      notes.push(
        `${add.bare} already exists and DuckDB adds no constraint to an existing table, so UNIQUE ${label} becomes the unique index ${name}: the same rule, and duplicates already in the table make it fail, as in SQL Server. Unlike SQL Server, any number of NULLs pass. DROP CONSTRAINT ${name} removes it.`,
      )
    } else if (a.kind === 'primary') {
      run.push(`ALTER TABLE ${add.table} ADD PRIMARY KEY (${a.body})`)
      if (a.name) notes.push(`The primary key's name ${a.name} is not kept: DuckDB names constraints itself.`)
    } else if (a.kind === 'check') {
      notes.push(
        `Not run: ${add.bare} already exists, and DuckDB can add a CHECK only while it creates the table. ${label} is not checked here. In SQL Server the ALTER fails if a row already breaks the rule; to see such rows, run SELECT * FROM ${add.table} WHERE NOT (${a.body}).`,
      )
    } else {
      notes.push(
        `Not run: ${add.bare} already exists, and DuckDB can add a FOREIGN KEY only while it creates the table. ${label} is not checked here: in SQL Server an INSERT or UPDATE with a value missing from the referenced table would be rejected.`,
      )
    }
  }
  return { ...st, target: run.join(';\n'), notes: [...st.notes, ...notes] }
}

/** The DuckDB statements to run, in the order they run (empty ones left out). */
export function runOrder(statements: TranslatedStatement[]): string[] {
  const ranked = statements.map((st, i) => ({ st, i })).filter(({ st }) => st.target)
  if (ranked.some(({ st }) => st.rank !== undefined)) ranked.sort((a, b) => (a.st.rank ?? a.i) - (b.st.rank ?? b.i) || a.i - b.i)
  return ranked.map(({ st }) => st.target!)
}
