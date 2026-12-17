// StrataLab runs DuckDB (PostgreSQL-like). Many learners come from SQL Server
// (SSMS courses), so when a query fails we look for T-SQL habits and say what
// DuckDB expects instead. Hints are shown next to the error, never applied
// silently: seeing the difference is part of learning.

import { tableNameFrom } from './sql'

export interface DialectHint {
  id: string
  found: string
  use: string
}

interface Rule {
  id: string
  re: RegExp
  found: string
  use: string
}

const RULES: Rule[] = [
  { id: 'top', re: /\bselect\s+(distinct\s+)?top\s*\(?\s*\d+/i, found: 'SELECT TOP n', use: 'put LIMIT n at the end of the query' },
  { id: 'getdate', re: /\bgetdate\s*\(\s*\)/i, found: 'GETDATE()', use: 'now() or current_date' },
  { id: 'isnull', re: /\bisnull\s*\(/i, found: 'ISNULL(a, b)', use: 'coalesce(a, b)' },
  { id: 'brackets', re: /\[\p{L}[\p{L}\p{N}_ ]*\]/u, found: '[column name]', use: '"column name" (double quotes)' },
  { id: 'dateadd', re: /\bdateadd\s*\(/i, found: 'DATEADD(day, n, d)', use: "d + INTERVAL n DAY or date_add(d, INTERVAL 'n days')" },
  { id: 'datediff', re: /\bdatediff\s*\(\s*(day|month|year|hour|minute)\s*,/i, found: 'DATEDIFF(day, a, b)', use: "date_diff('day', a, b)" },
  { id: 'charindex', re: /\bcharindex\s*\(/i, found: 'CHARINDEX(x, s)', use: 'strpos(s, x)' },
  { id: 'nvarchar', re: /\bn?varchar\s*\(\s*max\s*\)/i, found: 'NVARCHAR(MAX)', use: 'VARCHAR (no length needed)' },
  { id: 'nstring', re: /\bN'/, found: "N'text'", use: "'text' (all text is Unicode)" },
  { id: 'go', re: /^\s*go\s*$/im, found: 'GO between batches', use: 'a semicolon ; after each statement' },
  { id: 'identity', re: /\bidentity\s*\(\s*\d+\s*,\s*\d+\s*\)/i, found: 'IDENTITY(1,1)', use: "a SEQUENCE: CREATE SEQUENCE s; id INTEGER DEFAULT nextval('s')" },
  { id: 'plus-concat', re: /'\s*\+\s*[A-Za-z_"]|[A-Za-z_"]\s*\+\s*'/, found: "'a' + b to join text", use: "'a' || b or concat('a', b)" },
  { id: 'convert', re: /\bconvert\s*\(\s*(n?varchar|int|date|datetime|decimal)/i, found: 'CONVERT(type, x)', use: 'CAST(x AS type) or x::type' },
]

export function dialectHints(sql: string): DialectHint[] {
  const text = stripComments(sql)
  return RULES.filter((r) => r.re.test(text)).map(({ id, found, use }) => ({ id, found, use }))
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Splits DuckDB's "Catalog Error: Table with name x does not exist!" into kind + message. */
export function splitError(message: string): { kind: string; text: string } {
  const m = /^([A-Z][A-Za-z ]+ Error):\s*([\s\S]*)$/.exec(message.trim())
  return m ? { kind: m[1], text: m[2] } : { kind: 'Error', text: message }
}

export interface NamedTable {
  schema: string
  name: string
}

const ref = (t: NamedTable) => (t.schema === 'main' ? t.name : `${t.schema}.${t.name}`)

/**
 * A Python NameError on a word that is really a dataset or a table (`aw = adventureworks`,
 * `Product.head()`): says to read it with lab.table, schema-qualified. Null when the name is neither.
 */
export function pythonNameHint(evalue: string, tables: readonly NamedTable[]): string | null {
  const written = /^name '([^']+)' is not defined/.exec(evalue)?.[1]
  if (!written) return null
  const word = written.toLowerCase()
  const call = (t: NamedTable) => `lab.table("${ref(t)}")`
  const ofSchema = tables.filter((t) => t.schema !== 'main' && t.schema.toLowerCase() === word)
  if (ofSchema.length) {
    const [first, ...rest] = ofSchema
    return `Did you mean ${call(first)}? “${first.schema}” is a dataset, not a Python variable; its tables: ${[first, ...rest].slice(0, 3).map(call).join(', ')}.`
  }
  const named = tables.find((t) => t.name.toLowerCase() === word) ?? tables.find((t) => loose(t.name) === loose(word))
  return named ? `Did you mean ${call(named)}? Tables are not Python variables until you read them: ${written} = ${call(named)}` : null
}

/** `StudentData`, `student_data` and “Student Data” are one name. */
const loose = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * `pd.read_excel("Student Data.xlsx")` from a notebook written for Jupyter: Python here sees no files of
 * the computer, so says to read the loaded table instead. Null when the missing file is not a data file.
 */
export function pythonFileHint(evalue: string, tables: readonly NamedTable[]): string | null {
  const path = /No such file or directory: (['"])(.*)\1/.exec(evalue)?.[2]
  const file = path?.split(/[\\/]+/).pop()
  if (!file || !/\.(csv|tsv|txt|xlsx|xlsm|xls|parquet|json)$/i.test(file)) return null
  const intro = 'Python in Lab cannot open files on your computer; it reads the tables loaded in Lab.'
  if (!tables.length) return `${intro} Drop the file onto the page first, then use lab.table("table_name").`
  const call = (t: NamedTable) => `lab.table("${ref(t)}")`
  const ordered = [...tables].sort((a, b) => Number(a.schema !== 'main') - Number(b.schema !== 'main'))
  const want = [loose(file.replace(/\.[^.]+$/, '')), loose(tableNameFrom(file))]
  const match = ordered.find((t) => want.includes(loose(t.name)))
  if (match) return `${intro} Replace this line with: df = ${call(match)} (keep your own variable name instead of df).`
  return `${intro} If the file is already loaded, use ${ordered.slice(0, 3).map(call).join(' or ')} (lab.tables() lists all); if not, drop it onto the page.`
}

/**
 * "Table with name X does not exist" (DuckDB) or "Invalid object name 'X'" (SQL Server's words) where X is a table of a
 * loaded dataset or schema: names every schema-qualified table of that name (case does not matter), unless DuckDB's own
 * "Did you mean" already does. Null when X is written with a schema or is a table nowhere: no guessing.
 */
export function sqlNameHint(error: string, tables: readonly NamedTable[]): string | null {
  const word = (/Table with name "?([^"\s]+)"? does not exist/.exec(error)?.[1] ?? /Invalid object name '([^'.]+)'/.exec(error)?.[1])?.toLowerCase()
  if (!word || word.includes('.')) return null
  const found = new Map<string, NamedTable>()
  for (const t of tables) if (t.schema !== 'main' && t.name.toLowerCase() === word) found.set(`${t.schema}.${t.name}`.toLowerCase(), t)
  const list = [...found.values()]
  if (!list.length || list.some((t) => error.toLowerCase().includes(`${t.schema}.${t.name}`.toLowerCase()))) return null
  const names = list.map((t) => `${t.schema}.${t.name}`)
  if (list.length === 1 && list[0].schema === 'exam') return `Did you mean \`dbo.${list[0].name}\`? They are in \`dbo\`, as in SQL Server: \`books\` and \`dbo.books\` both work.`
  if (list.length === 1) return `Did you mean ${names[0]}? That table is in the ${list[0].schema} dataset: write its schema before the name.`
  const schemas = [...new Set(list.map((t) => t.schema))]
  return `Did you mean ${names.slice(0, -1).join(', ')} or ${names.at(-1)}? Tables with that name are in the ${schemas.join(' and ')} datasets: write the schema before the name.`
}

/** The clause order of a query, for the hint below. */
export const CLAUSE_ORDER = 'SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY'

/**
 * `SELECT … ORDER BY x WHERE …`: WHERE, GROUP BY or HAVING written after ORDER BY (the commonest slip of the exam),
 * which both DuckDB and SQL Server answer with a bare syntax error. Looks at the statement, not at the error's words;
 * returns a plain hint after a syntax error, null otherwise. Subqueries and OVER (ORDER BY …) are inside brackets and
 * do not count, and a new statement (a semicolon, or a keyword that starts one) clears the ORDER BY it follows.
 */
export function clauseOrderHint(error: string, statement: string): string | null {
  if (!/syntax|parser error|could not be read|incorrect/i.test(error)) return null
  const code = statement
    .replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'|"[^"]*"|\[[^\]]*\]/g, ' ')
  const stack = [false]
  for (const m of code.matchAll(/[();]|\b(?:order\s+by|group\s+by|where|having|select|insert|update|delete|with|merge|create|drop|alter|exec|execute|declare|set|print|truncate|use|if|go)\b/gi)) {
    const w = m[0].toLowerCase().replace(/\s+/g, ' ')
    if (w === '(') stack.push(false)
    else if (w === ')') {
      if (stack.length > 1) stack.pop()
    } else if (w === ';') stack[stack.length - 1] = false
    else if (w === 'order by') stack[stack.length - 1] = true
    else if (w === 'where' || w === 'group by' || w === 'having') {
      if (stack[stack.length - 1]) return `${w.toUpperCase()} comes after ORDER BY, and a query has to keep this order: ${CLAUSE_ORDER}. Move ${w.toUpperCase()} before ORDER BY.`
    } else stack[stack.length - 1] = false
  }
  return null
}

/**
 * Constraint errors where DuckDB and SQL Server part ways (the DBMS course runs SQL Server): says what SQL
 * Server would have done and how to get on here. `statement` is the one that failed, when it is known.
 */
export function constraintHint(error: string, statement = ''): string | null {
  const verb = /^\s*(?:with\b[\s\S]*?\)\s*)?(update|delete)\b/i.exec(statement.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ''))?.[1]?.toLowerCase()
  if (/is still referenced by a foreign key/i.test(error)) {
    if (verb === 'update')
      return (
        'A DuckDB limit, not a rule: DuckDB rewrites an updated row (delete + insert) when an updated column is a key or has an index, ' +
        'and a row that other tables refer to cannot be deleted, even for a moment. SQL Server accepts this UPDATE as long as the values other rows refer to stay the same. ' +
        'To run it here, create the tables that refer to this one without their FOREIGN KEY.'
      )
    return (
      'Rows in another table still refer to this one. SQL Server rejects this DELETE too, unless that foreign key says ON DELETE CASCADE or SET NULL: ' +
      'DuckDB has no such actions; a T-SQL tab carries them out itself for keys made there with CREATE TABLE (see the T-SQL → DuckDB notes), other tabs do not. ' +
      'Here, delete the rows that refer to it first, then this one, each DELETE on its own and not inside one BEGIN … COMMIT (in a transaction DuckDB still sees the deleted rows).'
    )
  }
  if (/Data contains duplicates on indexed column/i.test(error))
    return 'Rows already in the table repeat this value, so the unique rule cannot be added. SQL Server stops the same way: fix or delete the duplicates first.'
  return null
}

/** The statement word SQL Server names in its message: the first INSERT / UPDATE / DELETE / MERGE of the (DuckDB) statement. */
function dmlVerb(statement: string): string {
  const code = statement.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '')
  // Lab's cascade (translate.py) runs before a DELETE: the error belongs to that DELETE.
  if (/__lab_cascade_\d+/.test(code)) return /^\s*delete\b/im.test(code) ? 'DELETE' : 'UPDATE'
  return /\b(insert|update|delete|merge)\b/i.exec(code)?.[1]?.toUpperCase() ?? 'INSERT'
}

/** The table a statement writes to (INSERT INTO x, UPDATE x, DELETE FROM x), for SQL Server's "in object 'dbo.x'". */
function targetTable(statement: string): string | null {
  const code = statement.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '')
  // Lab's cascade runs the child statements first: the statement written is the last one before the clean-up.
  const all = [...code.matchAll(/\b(?:insert\s+into|update|delete\s+from)\s+((?:"[^"]+"|[\w$#]+)(?:\.(?:"[^"]+"|[\w$#]+))?)/gi)].filter((m) => !/^__lab_/i.test(m[1]))
  const m = /__lab_cascade_\d+/.test(code) ? all.at(-1) : all[0]
  return m ? m[1].replace(/"/g, '') : null
}

const dbo = (table: string) => (table.includes('.') ? table : `dbo.${table}`)

/**
 * A constraint error as SQL Server words it (the T-SQL tab shows it above DuckDB's own text): Msg 547 for a foreign key or a
 * CHECK, 2627 for a duplicate key, 515 for NULL in a NOT NULL column. SQL Server also names the constraint and the database;
 * DuckDB's error has neither, so those parts are left out. Two grouping mistakes get SQL Server's words too (8120, 147):
 * DuckDB's advice for the first (ANY_VALUE) is not T-SQL. null for any other error.
 */
export function sqlServerError(error: string, statement = ''): string | null {
  const grouped = /column "?([\w$#. ]+?)"? must appear in the GROUP BY clause/i.exec(error)
  if (grouped) return `Msg 8120, Level 16: Column '${grouped[1]}' is invalid in the select list because it is not contained in either an aggregate function or the GROUP BY clause.`
  if (/WHERE clause cannot contain aggregates/i.test(error))
    return 'Msg 147, Level 15: An aggregate may not appear in the WHERE clause unless it is in a subquery contained in a HAVING clause or a select list.'
  const verb = dmlVerb(statement)
  const table = targetTable(statement)
  const own = /(The (?:DELETE|UPDATE|INSERT) statement conflicted with the REFERENCE constraint[^\n]*)/.exec(error)
  if (own) return `Msg 547, Level 16: ${own[1]}`
  let m = /key "([^":]+): ([^"]*)" is still referenced by a foreign key/i.exec(error)
  if (m)
    return `Msg 547, Level 16: The ${verb === 'UPDATE' ? 'UPDATE' : 'DELETE'} statement conflicted with the REFERENCE constraint. The conflict occurred in a table that refers to ${table ? `"${dbo(table)}"` : 'this one'}, column '${m[1]}' (value ${m[2]}). The statement has been terminated.`
  m = /key "([^":]+): ([^"]*)" does not exist in the referenced table/i.exec(error)
  if (m)
    return `Msg 547, Level 16: The ${verb} statement conflicted with the FOREIGN KEY constraint. The conflict occurred in the referenced table, column '${m[1]}': no row has the value ${m[2]}. The statement has been terminated.`
  m = /Duplicate key "([^"]*)" violates (primary key|unique) constraint/i.exec(error)
  if (m) {
    const kind = m[2].toLowerCase() === 'unique' ? 'UNIQUE KEY' : 'PRIMARY KEY'
    // DuckDB names each key column ("member_id: 1, book_id: 1"); SQL Server gives the values only: (1, 1).
    const value = m[1].replace(/(^|,\s*)[^:,]+:\s*/g, '$1')
    return `Msg 2627, Level 14: Violation of ${kind} constraint. Cannot insert duplicate key in object '${table ? dbo(table) : 'the table'}'. The duplicate key value is (${value}). The statement has been terminated.`
  }
  m = /PRIMARY KEY or UNIQUE constraint violation: duplicate key "([^"]*)"/i.exec(error)
  if (m)
    return `Msg 2627, Level 14: Violation of PRIMARY KEY or UNIQUE KEY constraint. Cannot insert duplicate key in object '${table ? dbo(table) : 'the table'}'. The duplicate key value is (${m[1]}). The statement has been terminated.`
  m = /CHECK constraint failed on table (\S+) with expression CHECK\((.*)\)\s*$/im.exec(error)
  if (m) {
    // DuckDB gives the table without its schema; the statement's own name has it (exam.reviews, not dbo.reviews).
    const own = table && table.split('.').pop()!.replace(/^["[]|["\]]$/g, '').toLowerCase() === m[1].toLowerCase() ? table : m[1]
    return `Msg 547, Level 16: The ${verb} statement conflicted with the CHECK constraint ${m[2]}. The conflict occurred in table "${dbo(own)}". The statement has been terminated.`
  }
  if (/More than one row returned by a subquery used as an expression/i.test(error))
    return 'Msg 512, Level 16: Subquery returned more than 1 value. This is not permitted when the subquery follows =, !=, <, <= , >, >= or when the subquery is used as an expression. The statement has been terminated.'
  m = /NOT NULL constraint failed: ([^.\s]+(?:\.[^.\s]+)*)\.([^.\s]+)/i.exec(error)
  if (m) return `Msg 515, Level 16: Cannot insert the value NULL into column '${m[2]}', table '${dbo(m[1])}'; column does not allow nulls. ${verb === 'INSERT' ? 'INSERT' : 'UPDATE'} fails. The statement has been terminated.`
  return null
}
