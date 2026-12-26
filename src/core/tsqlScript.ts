// Procedural T-SQL, stage B1: reads a script into batches (split at GO) of statements and blocks
// (BEGIN … END, IF / ELSE, WHILE, TRY / CATCH, procedures and functions) for the interpreter
// (src/core/tsqlRun.ts). Plain statements and expressions stay as the T-SQL text they were written in:
// the translator (src/dialects/translate.py) turns each into DuckDB SQL when it runs.
//
// T-SQL needs no semicolons, so a statement ends at `;` or where the next one starts: a word such as
// SELECT, INSERT, SET, IF or END at bracket depth 0, outside a CASE, that cannot belong to the statement
// being read (the SELECT of INSERT … SELECT or of UNION does; DROP after ALTER TABLE does; …).

export interface Token {
  /** word (keywords, names, @variables, @@functions, #temp), str ('…', N'…'), name ([…], "…"), num, op */
  type: 'word' | 'str' | 'name' | 'num' | 'op'
  text: string
  /** UPPER-case text of a word, '' otherwise */
  up: string
  start: number
  end: number
  /** 1-based line of the script */
  line: number
}

/** The tokens of T-SQL text, comments and white space left out. An unclosed string or comment runs to the end. */
export function lex(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  let line = 1
  const n = src.length
  const lines = (a: number, b: number) => {
    for (let k = a; k < b; k++) if (src.charCodeAt(k) === 10) line++
  }
  while (i < n) {
    const c = src[i]
    if (c === '\n') {
      line++
      i++
      continue
    }
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (c === '-' && src[i + 1] === '-') {
      while (i < n && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      // T-SQL block comments nest.
      let depth = 0
      let k = i
      while (k < n) {
        if (src[k] === '/' && src[k + 1] === '*') {
          depth++
          k += 2
        } else if (src[k] === '*' && src[k + 1] === '/') {
          depth--
          k += 2
          if (!depth) break
        } else k++
      }
      lines(i, k)
      i = k
      continue
    }
    const at = i
    const startLine = line
    const push = (type: Token['type'], end: number) => {
      const text = src.slice(at, end)
      out.push({ type, text, up: type === 'word' ? text.toUpperCase() : '', start: at, end, line: startLine })
      lines(at, end)
      i = end
    }
    if (c === "'" || ((c === 'N' || c === 'n') && src[i + 1] === "'")) {
      let k = c === "'" ? i + 1 : i + 2
      for (;;) {
        if (k >= n) break
        if (src[k] === "'") {
          if (src[k + 1] === "'") k += 2
          else {
            k++
            break
          }
        } else k++
      }
      push('str', Math.min(k, n))
      continue
    }
    if (c === '[') {
      let k = i + 1
      while (k < n && !(src[k] === ']' && src[k + 1] !== ']')) k += src[k] === ']' ? 2 : 1
      push('name', Math.min(k + 1, n))
      continue
    }
    if (c === '"') {
      let k = i + 1
      while (k < n && src[k] !== '"') k++
      push('name', Math.min(k + 1, n))
      continue
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(?:0x[0-9a-f]*|[0-9]*\.?[0-9]*(?:e[+-]?[0-9]+)?)/i.exec(src.slice(i))!
      push('num', i + Math.max(1, m[0].length))
      continue
    }
    if (/[\p{L}_@#$]/u.test(c)) {
      const m = /^[\p{L}\p{N}_@#$]+/u.exec(src.slice(i))!
      push('word', i + m[0].length)
      continue
    }
    const two = src.slice(i, i + 2)
    if (['<=', '>=', '<>', '!=', '!<', '!>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::'].includes(two)) {
      push('op', i + 2)
      continue
    }
    push('op', i + 1)
  }
  return out
}

// ---- The tree ----

export interface Param {
  /** '@name' as written */
  name: string
  type: string
  /** default value (T-SQL text) */
  default?: string
  output?: boolean
}

export interface ExecArg {
  /** '@param' when given by name */
  name?: string
  /** T-SQL text of the value; a lone @variable with OUTPUT receives the value back */
  expr: string
  output: boolean
}

export type Node = { line: number } & (
  | { k: 'sql'; text: string }
  | { k: 'declare'; vars: { name: string; type: string; init?: string }[] }
  | { k: 'set'; name: string; op: string; expr: string }
  | { k: 'selectAssign'; items: { name: string; op: string; expr: string }[]; rest: string }
  | { k: 'option'; text: string; name: string; on: boolean }
  | { k: 'if'; cond: string; then: Node; else?: Node }
  | { k: 'while'; cond: string; body: Node }
  | { k: 'block'; body: Node[] }
  | { k: 'try'; body: Node[]; catch: Node[] }
  | { k: 'break' }
  | { k: 'continue' }
  | { k: 'return'; expr?: string }
  | { k: 'print'; expr: string }
  | { k: 'exec'; ret?: string; name: string; args: ExecArg[] }
  | { k: 'throw'; args: string[] }
  | { k: 'raiserror'; args: string[] }
  | { k: 'routine'; kind: 'procedure' | 'function' | 'trigger'; alter: boolean; orAlter: boolean; name: string; text: string }
  | { k: 'drop'; kind: 'procedure' | 'function' | 'trigger'; ifExists: boolean; names: string[]; text: string }
  | { k: 'refused'; text: string; reason: string }
  | { k: 'cursor'; name: string; select: string; local: boolean; static: boolean }
  | { k: 'cursorOp'; op: 'open' | 'close' | 'deallocate'; name: string }
  | { k: 'fetch'; direction: string; name: string; into: string[] }
  | { k: 'triggerState'; enable: boolean; names: string[]; all: boolean; table: string | null }
  | { k: 'dbcc'; text: string }
)

/** A DML trigger's header: CREATE TRIGGER name ON table {AFTER | FOR | INSTEAD OF} INSERT, UPDATE, DELETE AS … */
export interface TriggerHeader {
  /** the table as written ('dbo.Orders') */
  table: string
  timing: 'after' | 'instead'
  events: ('INSERT' | 'UPDATE' | 'DELETE')[]
}

export interface Batch {
  /** line of the script the batch starts on (SSMS counts Line from the batch's first line) */
  firstLine: number
  body: Node[]
  /** GO n: the batch runs n times */
  times: number
}

export class TsqlSyntaxError extends Error {
  constructor(
    message: string,
    public line: number,
    public number = 102,
  ) {
    super(message)
  }
}

// Words that start a statement (at depth 0, outside CASE) unless the statement being read takes them.
const STARTERS = new Set([
  'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'DECLARE', 'SET', 'IF', 'WHILE', 'BEGIN', 'END', 'ELSE', 'PRINT', 'EXEC', 'EXECUTE',
  'RETURN', 'BREAK', 'CONTINUE', 'THROW', 'RAISERROR', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'COMMIT', 'ROLLBACK', 'SAVE', 'USE', 'WITH', 'GOTO', 'WAITFOR', 'DBCC',
])
const OBJECT_WORDS = new Set(['TABLE', 'VIEW', 'INDEX', 'PROCEDURE', 'PROC', 'FUNCTION', 'TRIGGER', 'SCHEMA', 'SEQUENCE', 'TYPE', 'DATABASE', 'CONSTRAINT', 'COLUMN', 'MACRO'])

/** Lines starting with GO (any case, `GO 3`, a comment after) split the script into batches; the GO tokens are dropped. */
export function splitBatches(src: string, tokens = lex(src)): { tokens: Token[]; times: number; firstLine: number }[] {
  const out: { tokens: Token[]; times: number; firstLine: number }[] = []
  let cur: Token[] = []
  let firstLine = 1
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const prev = tokens[i - 1]
    const next = tokens[i + 1]
    const alone = t.up === 'GO' && (!prev || prev.line < t.line)
    let times = 1
    let skip = 0
    if (alone && next && next.line === t.line && next.type === 'num') {
      times = Math.max(1, parseInt(next.text, 10) || 1)
      skip = 1
    }
    const after = tokens[i + 1 + skip]
    if (alone && (!after || after.line > t.line)) {
      out.push({ tokens: cur, times, firstLine })
      cur = []
      firstLine = t.line + 1
      i += skip
      continue
    }
    cur.push(t)
  }
  out.push({ tokens: cur, times: 1, firstLine })
  return out.filter((b) => b.tokens.length)
}

// SQL Server's reserved keywords, and the other words that may follow a DELETE's or UPDATE's table (a clause or the next statement).
const NOT_AN_ALIAS = new Set(
  (
    'ADD ALL ALTER AND ANY AS ASC AUTHORIZATION BACKUP BEGIN BETWEEN BREAK BROWSE BULK BY CASCADE CASE CHECK CHECKPOINT CLOSE CLUSTERED COALESCE COLLATE COLUMN COMMIT COMPUTE ' +
    'CONSTRAINT CONTAINS CONTAINSTABLE CONTINUE CONVERT CREATE CROSS CURRENT CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DBCC DEALLOCATE DECLARE ' +
    'DEFAULT DELETE DENY DESC DISK DISTINCT DISTRIBUTED DOUBLE DROP DUMP ELSE END ERRLVL ESCAPE EXCEPT EXEC EXECUTE EXISTS EXIT EXTERNAL FETCH FILE FILLFACTOR FOR FOREIGN ' +
    'FREETEXT FREETEXTTABLE FROM FULL FUNCTION GOTO GRANT GROUP HAVING HOLDLOCK IDENTITY IDENTITY_INSERT IDENTITYCOL IF IN INDEX INNER INSERT INTERSECT INTO IS JOIN KEY KILL ' +
    'LEFT LIKE LINENO LOAD MERGE NATIONAL NOCHECK NONCLUSTERED NOT NULL NULLIF OF OFF OFFSETS ON OPEN OPENDATASOURCE OPENQUERY OPENROWSET OPENXML OPTION OR ORDER OUTER OVER ' +
    'PERCENT PIVOT PLAN PRECISION PRIMARY PRINT PROC PROCEDURE PUBLIC RAISERROR READ READTEXT RECONFIGURE REFERENCES REPLICATION RESTORE RESTRICT RETURN REVERT REVOKE RIGHT ' +
    'ROLLBACK ROWCOUNT ROWGUIDCOL RULE SAVE SCHEMA SECURITYAUDIT SELECT SEMANTICKEYPHRASETABLE SEMANTICSIMILARITYDETAILSTABLE SEMANTICSIMILARITYTABLE SESSION_USER SET SETUSER ' +
    'SHUTDOWN SOME STATISTICS SYSTEM_USER TABLE TABLESAMPLE TEXTSIZE THEN TO TOP TRAN TRANSACTION TRIGGER TRUNCATE TRY_CONVERT TSEQUAL UNION UNIQUE UNPIVOT UPDATE UPDATETEXT ' +
    'USE USER VALUES VARYING VIEW WAITFOR WHEN WHERE WHILE WITH WITHIN WRITETEXT ' +
    'APPLY DISABLE ENABLE GO LIMIT OUTPUT RETURNING THROW USING'
  ).split(' '),
)

export interface AliasError {
  /** where the wrong word starts in the script */
  at: number
  line: number
  number: number
  message: string
}

/**
 * `DELETE [FROM] T a` and `UPDATE T a SET`: SQL Server takes no alias after the table a DELETE or UPDATE changes
 * (DuckDB and PostgreSQL do, so without this Lab would run what the server refuses). The first one, or null.
 */
export function aliasError(src: string, t: Token[] = lex(src)): AliasError | null {
  const isName = (k: Token | undefined) => !!k && (k.type === 'name' || (k.type === 'word' && !k.up.startsWith('@')))
  const skipBrackets = (i: number) => {
    let depth = 0
    do {
      if (t[i].text === '(') depth++
      else if (t[i].text === ')') depth--
      i++
    } while (depth && i < t.length)
    return i
  }
  for (let v = 0; v < t.length; v++) {
    const verb = t[v].up
    if (verb !== 'DELETE' && verb !== 'UPDATE') continue
    let i = v + 1
    if (t[i]?.up === 'TOP' && t[i + 1]?.text === '(') {
      i = skipBrackets(i + 1)
      if (t[i]?.up === 'PERCENT') i++
    }
    if (verb === 'DELETE' && t[i]?.up === 'FROM') i++
    // the table: a.b.c, a..c
    const from = i
    if (!isName(t[i]) || (t[i].type === 'word' && NOT_AN_ALIAS.has(t[i].up))) continue
    i++
    while (t[i]?.text === '.') {
      i++
      if (t[i]?.text !== '.' && isName(t[i])) i++
    }
    const table = src.slice(t[from].start, t[i - 1].end)
    if (t[i]?.up === 'WITH' && t[i + 1]?.text === '(') i = skipBrackets(i + 1)
    else if (t[i]?.text === '(') i = skipBrackets(i)
    const next = t[i]
    if (!isName(next)) continue
    const as = next.up === 'AS' && isName(t[i + 1]) && !NOT_AN_ALIAS.has(t[i + 1].up)
    // `label:` starts the next statement; ON DELETE NO ACTION is a key's rule
    if (!as && next.type === 'word' && (NOT_AN_ALIAS.has(next.up) || t[i + 1]?.text === ':' || (next.up === 'ACTION' && t[from].up === 'NO'))) continue
    const alias = (as ? t[i + 1] : next).text
    const near = as ? `the keyword '${next.text}'` : `'${unquote(next.text)}'`
    const fix = verb === 'DELETE' ? `DELETE ${alias} FROM ${table} ${alias} WHERE …` : `UPDATE ${alias} SET … FROM ${table} ${alias} WHERE …`
    return {
      at: next.start,
      line: next.line,
      number: as ? 156 : 102,
      message: `Incorrect syntax near ${near}. SQL Server takes no alias right after the table of ${verb === 'DELETE' ? 'a DELETE' : 'an UPDATE'}: put the alias after ${verb} and name the table in FROM, as in ${fix}`,
    }
  }
  return null
}

/** The translator reads an alias SQL Server refuses (DuckDB takes it): the statement holding it gets the server's error instead. */
export function refuseAliases<S extends { source: string; at: number; target: string | null; notes: string[]; error: string | null; refused?: boolean }>(script: string, statements: S[]): S[] {
  const bad = aliasError(script)
  if (!bad) return statements
  const error = `Msg ${bad.number}, Line ${bad.line}: ${bad.message}`
  const i = statements.findIndex((s) => s.at <= bad.at && bad.at < s.at + s.source.length)
  if (i < 0) return [...statements, { source: script, at: 0, target: null, notes: [], error } as unknown as S]
  return statements.map((s, k) => (k === i ? { ...s, target: null, error, refused: false } : s))
}

/** Reads a script into batches; throws TsqlSyntaxError (with the script's line) on what can't be read. */
export function parseScript(src: string): Batch[] {
  const tokens = lex(src)
  const bad = aliasError(src, tokens)
  if (bad) throw new TsqlSyntaxError(bad.message, bad.line, bad.number)
  const cursors = cursorNames(tokens)
  return splitBatches(src, tokens).map((b) => ({ firstLine: b.firstLine, times: b.times, body: new Parser(src, b.tokens, b.firstLine, cursors).all() }))
}

/** Names of the cursors a script declares (DECLARE name [INSENSITIVE] [SCROLL] CURSOR), lower case: OPEN / FETCH / CLOSE of them start a statement. */
function cursorNames(tokens: Token[]): Set<string> {
  const out = new Set<string>()
  for (let i = 0; i + 2 < tokens.length; i++) {
    if (tokens[i].up !== 'DECLARE' || tokens[i + 1].up.startsWith('@')) continue
    let k = i + 2
    while (tokens[k]?.up === 'INSENSITIVE' || tokens[k]?.up === 'SCROLL') k++
    if (tokens[k]?.up === 'CURSOR') out.add(unquote(tokens[i + 1].text).toLowerCase())
  }
  return out
}

/** `exists (select 1 from sysobjects | sysindexes | sys.sysreferences …)`: a PowerDesigner drop guard's condition. */
const CATALOG_GUARD = /^\s*exists\s*\(\s*select\s+1\s+from\s+(?:sys\.)?sys(?:objects|indexes|references)\b/i
const FETCH_DIRECTIONS = new Set(['NEXT', 'PRIOR', 'FIRST', 'LAST', 'ABSOLUTE', 'RELATIVE'])

/** The body of a stored routine (its full CREATE text): parameters, return type and statements. */
export interface Routine {
  kind: 'procedure' | 'function' | 'trigger'
  name: string
  params: Param[]
  /** functions: the declared return type (TABLE for an inline table function) */
  returns?: string
  body: Node[]
  /** line of the CREATE in its text, for error lines */
  firstLine: number
  /** triggers: the table and when it fires */
  trigger?: TriggerHeader
}

export function parseRoutine(text: string): Routine {
  const tokens = lex(text)
  const p = new Parser(text, tokens, 1, cursorNames(tokens))
  return p.routineHeader()
}

/**
 * 'dbo.[My Proc]' → 'my proc'; another schema stays: 'sales.x'. In a database (`database`, after USE) a name without a
 * schema, or with dbo, is that database's: 'shop.my proc'. 'Shop.dbo.p' names the database itself.
 */
export function routineKey(name: string, database?: string | null): string {
  const parts = lex(name)
    .filter((t) => t.text !== '.')
    .map((t) => unquote(t.text).toLowerCase())
  const own = parts[parts.length - 1] ?? ''
  const schema = parts.length > 1 ? parts[parts.length - 2] : ''
  if (schema && schema !== 'dbo') return `${schema}.${own}`
  const named = parts.length > 2 ? parts[parts.length - 3] : (database?.toLowerCase() ?? '')
  // exam.dbo.p: the practice library's own database, where a routine made without a database lives
  if (named === 'exam' && parts.length > 2) return own
  return named && named !== 'master' ? `${named}.${own}` : own
}

export function unquote(name: string): string {
  if (name.startsWith('[') && name.endsWith(']')) return name.slice(1, -1).replace(/]]/g, ']')
  if (name.startsWith('"') && name.endsWith('"')) return name.slice(1, -1)
  return name
}

class Parser {
  i = 0
  constructor(
    private src: string,
    private t: Token[],
    private firstLine: number,
    private cursors: Set<string> = new Set(),
  ) {}

  /**
   * OPEN / CLOSE / DEALLOCATE / FETCH at `k` start a cursor statement: followed by a cursor the script declares, or alone
   * on their line with one name (FETCH: a direction and FROM, or a name; not OFFSET … FETCH NEXT 5 ROWS ONLY).
   */
  private cursorStart(k: number): boolean {
    const t = this.t[k]
    if (!t) return false
    let n = k + 1
    if (t.up === 'FETCH') {
      if (this.t[k - 1]?.up === 'ROWS' || this.t[k - 1]?.up === 'ROW') return false
      if (FETCH_DIRECTIONS.has(this.t[n]?.up ?? '')) {
        n++
        if (this.t[n - 1].up === 'ABSOLUTE' || this.t[n - 1].up === 'RELATIVE') n++
        return this.t[n]?.up === 'FROM'
      }
      if (this.t[n]?.up === 'FROM') return true
    } else if (t.up !== 'OPEN' && t.up !== 'CLOSE' && t.up !== 'DEALLOCATE') return false
    if (this.t[n]?.up === 'GLOBAL') n++
    const name = this.t[n]
    if (!name || !(name.type === 'word' || name.type === 'name') || name.up.startsWith('@')) return false
    if (this.cursors.has(unquote(name.text).toLowerCase())) return true
    const after = this.t[n + 1]
    return name.line === t.line && (!this.t[k - 1] || this.t[k - 1].line < t.line || this.t[k - 1].text === ';') && (!after || after.line > t.line || after.text === ';')
  }

  private peek(k = 0): Token | undefined {
    return this.t[this.i + k]
  }
  private is(word: string, k = 0) {
    return this.peek(k)?.up === word
  }
  private line(tok = this.peek()) {
    return (tok ?? this.t[this.t.length - 1])?.line - this.firstLine + 1 || 1
  }
  private fail(msg: string, tok = this.peek()): never {
    throw new TsqlSyntaxError(msg, tok ? tok.line : this.t[this.t.length - 1]?.line ?? 1)
  }
  private text(from: number, to: number) {
    // tokens from..to-1
    if (to <= from) return ''
    return this.src.slice(this.t[from].start, this.t[to - 1].end)
  }
  private semi() {
    while (this.peek()?.text === ';') this.i++
  }

  all(): Node[] {
    const out: Node[] = []
    this.semi()
    while (this.i < this.t.length) {
      out.push(this.statement())
      this.semi()
    }
    return out
  }

  /** One statement or block. */
  statement(): Node {
    this.semi()
    const tok = this.peek()
    if (!tok) this.fail('Incorrect syntax near the end of the script: a statement is missing.')
    const line = this.line(tok)
    const w = tok.up
    if (w === 'BEGIN' && (this.is('TRY', 1) || this.is('TRAN', 1) || this.is('TRANSACTION', 1) || this.is('DISTRIBUTED', 1)) === false) return this.block()
    if (w === 'BEGIN' && this.is('TRY', 1)) return this.tryCatch()
    if (w === 'IF') {
      this.i++
      const cond = this.until(this.i)
      if (!cond) this.fail("Incorrect syntax near 'IF': the condition is missing.", tok)
      const then = this.statement()
      this.semi()
      if (this.is('ELSE')) {
        this.i++
        return { k: 'if', line, cond, then, else: this.statement() }
      }
      // PowerDesigner's guarded drops ask SQL Server's catalog (sysobjects, sysindexes, sys.sysreferences), which
      // DuckDB has not: the whole IF goes to the translator, whose PowerDesigner rules make it DROP … IF EXISTS.
      if (then.k === 'sql' && CATALOG_GUARD.test(cond)) return { k: 'sql', line, text: `if ${cond}\n${then.text}` }
      return { k: 'if', line, cond, then }
    }
    if (w === 'WHILE') {
      this.i++
      const cond = this.until(this.i)
      if (!cond) this.fail("Incorrect syntax near 'WHILE': the condition is missing.", tok)
      return { k: 'while', line, cond, body: this.statement() }
    }
    if (w === 'ELSE') this.fail("Incorrect syntax near the keyword 'ELSE'.", tok)
    if (w === 'END') this.fail("Incorrect syntax near the keyword 'END'.", tok)
    if (w === 'BREAK' || w === 'CONTINUE') {
      this.i++
      return { k: w === 'BREAK' ? 'break' : 'continue', line } as Node
    }
    if (w === 'RETURN') {
      this.i++
      const expr = this.atEnd() ? '' : this.until(this.i)
      return { k: 'return', line, ...(expr ? { expr } : {}) }
    }
    if (w === 'PRINT') {
      this.i++
      const expr = this.until(this.i)
      if (!expr) this.fail("Incorrect syntax near 'PRINT': there is nothing to print.", tok)
      return { k: 'print', line, expr }
    }
    if (w === 'DECLARE' && this.peek(1)?.up === '@CURRENTUSER' && this.peek(2)?.up === 'SYSNAME') {
      // PowerDesigner's description: DECLARE @CurrentUser sysname, SELECT @CurrentUser = user_name(), EXEC
      // sp_addextendedproperty …: one piece for the translator, which makes it COMMENT ON.
      const start = this.i
      this.declare()
      this.semi()
      if (this.is('SELECT') && this.peek(1)?.up === '@CURRENTUSER') {
        this.statement()
        this.semi()
        if ((this.is('EXEC') || this.is('EXECUTE')) && this.peek(1)?.up === 'SP_ADDEXTENDEDPROPERTY') {
          this.exec()
          return { k: 'sql', line, text: this.src.slice(this.t[start].start, this.t[this.i - 1].end) }
        }
      }
      this.i = start
    }
    if (w === 'DECLARE') return this.declare()
    if (w === 'SET' && this.peek(1)?.up.startsWith('@') && !this.peek(1)?.up.startsWith('@@')) return this.set()
    if (w === 'SET') {
      const from = this.i
      const text = this.until(this.i)
      const words = text.split(/\s+/)
      return { k: 'option', line, text, name: (words[1] ?? '').toUpperCase(), on: (words[words.length - 1] ?? '').toUpperCase() !== 'OFF', ...(from ? {} : {}) }
    }
    if (w === 'SELECT' && this.peek(1)?.up.startsWith('@') && !this.peek(1)?.up.startsWith('@@') && /^[-+*/%&|^]?=$/.test(this.peek(2)?.text ?? '')) return this.selectAssign()
    if (w === 'EXEC' || w === 'EXECUTE') return this.exec()
    if (w === 'THROW') {
      this.i++
      const text = this.atEnd() ? '' : this.until(this.i)
      return { k: 'throw', line, args: text ? splitTop(text) : [] }
    }
    if (w === 'RAISERROR') {
      this.i++
      let text = this.until(this.i)
      text = text.replace(/\s+with\s+[\w\s,]+$/i, '')
      const inner = /^\(([\s\S]*)\)$/.exec(text.trim())
      return { k: 'raiserror', line, args: splitTop(inner ? inner[1] : text) }
    }
    if ((w === 'CREATE' || w === 'ALTER') && this.routineKind(this.i) != null) {
      // A procedure, function or trigger is the rest of the batch (as in SQL Server: CREATE PROCEDURE must be the batch's only statement).
      const kind = this.routineKind(this.i)!
      const alter = w === 'ALTER'
      const orAlter = w === 'CREATE' && this.is('OR', 1) && this.is('ALTER', 2)
      const at = this.i + (orAlter ? 3 : 1) + 1
      const nameEnd = this.nameEnd(at)
      const name = this.text(at, nameEnd)
      if (!name) this.fail(`Incorrect syntax: the ${kind} has no name.`, tok)
      const text = this.src.slice(tok.start, this.t[this.t.length - 1].end)
      this.i = this.t.length
      return { k: 'routine', line, kind, alter, orAlter, name, text }
    }
    if (w === 'DROP' && this.routineKind(this.i) != null) {
      const kind = this.routineKind(this.i)!
      const from = this.i
      this.i += 2
      let ifExists = false
      if (this.is('IF') && this.is('EXISTS', 1)) {
        ifExists = true
        this.i += 2
      }
      const names: string[] = []
      for (;;) {
        const s = this.i
        const e = this.nameEnd(s)
        if (e === s) this.fail(`Incorrect syntax near 'DROP ${kind.toUpperCase()}': a name is missing.`)
        names.push(this.text(s, e))
        this.i = e
        if (this.peek()?.text === ',') this.i++
        else break
      }
      return { k: 'drop', line, kind, ifExists, names, text: this.text(from, this.i) }
    }
    if ((w === 'ENABLE' || w === 'DISABLE') && this.is('TRIGGER', 1)) return this.triggerState(line, w === 'ENABLE')
    if (w === 'ALTER' && this.is('TABLE', 1)) {
      // ALTER TABLE t {ENABLE | DISABLE} TRIGGER {ALL | name, …}
      const e = this.nameEnd(this.i + 2)
      if ((this.t[e]?.up === 'ENABLE' || this.t[e]?.up === 'DISABLE') && this.t[e + 1]?.up === 'TRIGGER') {
        const table = this.text(this.i + 2, e)
        const enable = this.t[e].up === 'ENABLE'
        this.i = e + 2
        const { names, all } = this.triggerNames()
        return { k: 'triggerState', line, enable, names, all, table }
      }
    }
    if (w === 'OPEN' || w === 'CLOSE' || w === 'DEALLOCATE' || w === 'FETCH') {
      if (this.cursorStart(this.i) || (w !== 'FETCH' && (this.peek(1)?.type === 'word' || this.peek(1)?.type === 'name'))) return this.cursorStatement(line)
      const text = this.until(this.i)
      return { k: 'refused', line, text, reason: 'cursor' }
    }
    if (w === 'GOTO' || (this.peek(1)?.text === ':' && tok.type === 'word' && this.peek(1)?.line === tok.line)) {
      const text = this.until(this.i)
      return { k: 'refused', line, text, reason: 'goto' }
    }
    if (w === 'DBCC') return { k: 'dbcc', line, text: this.until(this.i) }
    if (w === 'WAITFOR') {
      const text = this.until(this.i)
      return { k: 'refused', line, text, reason: 'waitfor' }
    }
    const text = this.until(this.i)
    if (!text) this.fail(`Incorrect syntax near '${tok.text}'.`, tok)
    return { k: 'sql', line, text }
  }

  private atEnd() {
    const t = this.peek()
    return !t || t.text === ';' || (STARTERS.has(t.up) && t.up !== 'SELECT' && t.up !== 'WITH') || t.up === 'END' || t.up === 'ELSE' || this.cursorStart(this.i) || this.triggerStateStart(this.i)
  }

  /** 'procedure' / 'function' / 'trigger' when the CREATE / ALTER / DROP at `at` is of one. */
  private routineKind(at: number): Routine['kind'] | null {
    let k = at + 1
    if (this.t[at].up === 'CREATE' && this.t[k]?.up === 'OR' && this.t[k + 1]?.up === 'ALTER') k += 2
    const w = this.t[k]?.up
    if (w === 'PROC' || w === 'PROCEDURE') return 'procedure'
    if (w === 'FUNCTION') return 'function'
    if (w === 'TRIGGER') return 'trigger'
    return null
  }

  /** End of a (dotted, bracketed) name starting at `at`. */
  private nameEnd(at: number): number {
    let k = at
    if (!this.t[k] || !(this.t[k].type === 'word' || this.t[k].type === 'name')) return k
    k++
    while (this.t[k]?.text === '.' && (this.t[k + 1]?.type === 'word' || this.t[k + 1]?.type === 'name')) k += 2
    return k
  }

  private block(): Node {
    const line = this.line()
    this.i++ // BEGIN
    const body: Node[] = []
    for (;;) {
      this.semi()
      const t = this.peek()
      if (!t) this.fail("Incorrect syntax: BEGIN has no END.", this.t[this.t.length - 1])
      if (t.up === 'END' && !this.is('TRY', 1) && !this.is('CATCH', 1)) {
        this.i++
        return { k: 'block', line, body }
      }
      body.push(this.statement())
    }
  }

  private tryCatch(): Node {
    const line = this.line()
    this.i += 2 // BEGIN TRY
    const body: Node[] = []
    for (;;) {
      this.semi()
      if (!this.peek()) this.fail('Incorrect syntax: BEGIN TRY has no END TRY.')
      if (this.is('END') && this.is('TRY', 1)) break
      body.push(this.statement())
    }
    this.i += 2
    this.semi()
    if (!(this.is('BEGIN') && this.is('CATCH', 1))) this.fail('Incorrect syntax: END TRY must be followed by BEGIN CATCH.')
    this.i += 2
    const handler: Node[] = []
    for (;;) {
      this.semi()
      if (!this.peek()) this.fail('Incorrect syntax: BEGIN CATCH has no END CATCH.')
      if (this.is('END') && this.is('CATCH', 1)) break
      handler.push(this.statement())
    }
    this.i += 2
    return { k: 'try', line, body, catch: handler }
  }

  private declare(): Node {
    const tok = this.peek()!
    const line = this.line()
    const from = this.i
    this.i++
    if (!this.peek()?.up.startsWith('@')) return this.declareCursor(from, line)
    const vars: { name: string; type: string; init?: string }[] = []
    for (;;) {
      const v = this.peek()
      if (!v?.up.startsWith('@')) this.fail(`Incorrect syntax near '${v?.text ?? 'DECLARE'}': a variable name starting with @ is expected.`, v ?? tok)
      this.i++
      if (this.is('AS')) this.i++
      if (this.is('TABLE') || this.is('CURSOR')) {
        this.i = from
        return { k: 'refused', line, text: this.until(from + 1), reason: this.is('TABLE', 2) || this.t[from + 2]?.up === 'TABLE' ? 'table variable' : 'cursor' }
      }
      const ts = this.i
      let depth = 0
      while (this.peek()) {
        const t = this.peek()!
        if (t.text === '(') depth++
        else if (t.text === ')') depth--
        else if (!depth && (t.text === '=' || t.text === ',' || t.text === ';')) break
        else if (!depth && this.i > ts && (STARTERS.has(t.up) || t.up === 'ELSE' || this.cursorStart(this.i))) break
        this.i++
      }
      const type = this.text(ts, this.i)
      if (!type) this.fail(`Incorrect syntax: the variable ${v.text} has no data type.`, v)
      let init: string | undefined
      if (this.peek()?.text === '=') {
        this.i++
        init = this.until(this.i, true)
        if (!init) this.fail(`Incorrect syntax: no value after ${v.text} =.`, v)
      }
      vars.push({ name: v.text, type, ...(init != null ? { init } : {}) })
      if (this.peek()?.text === ',') this.i++
      else break
    }
    return { k: 'declare', line, vars }
  }

  private set(): Node {
    const line = this.line()
    this.i++
    const name = this.peek()!.text
    this.i++
    const op = this.peek()?.text ?? ''
    if (!/^[-+*/%&|^]?=$/.test(op)) this.fail(`Incorrect syntax near '${op || name}': SET ${name} needs = and a value.`)
    this.i++
    const expr = this.until(this.i)
    if (!expr) this.fail(`Incorrect syntax: no value after SET ${name} ${op}.`)
    return { k: 'set', line, name, op, expr }
  }

  private selectAssign(): Node {
    const line = this.line()
    const start = this.i
    this.i++
    const items: { name: string; op: string; expr: string }[] = []
    for (;;) {
      const v = this.peek()
      if (!v?.up.startsWith('@')) this.fail('A SELECT statement that assigns a value to a variable must not be combined with data-retrieval operations.', v)
      const op = this.peek(1)!.text
      if (!/^[-+*/%&|^]?=$/.test(op)) this.fail('A SELECT statement that assigns a value to a variable must not be combined with data-retrieval operations.', v)
      this.i += 2
      const es = this.i
      let depth = 0
      let cases = 0
      while (this.peek()) {
        const t = this.peek()!
        if (t.text === '(') depth++
        else if (t.text === ')') depth--
        else if (t.up === 'CASE') cases++
        else if (t.up === 'END' && cases) cases--
        else if (!depth && !cases && (t.text === ',' || t.text === ';' || t.up === 'FROM' || t.up === 'WHERE' || t.up === 'ORDER' || t.up === 'GROUP' || t.up === 'HAVING' || t.up === 'UNION')) break
        else if (!depth && !cases && (STARTERS.has(t.up) || this.cursorStart(this.i))) break
        this.i++
      }
      items.push({ name: v.text, op, expr: this.text(es, this.i) })
      if (this.peek()?.text === ',') this.i++
      else break
    }
    const restFrom = this.i
    const all = this.until(start)
    const rest = this.i > restFrom ? this.text(restFrom, this.i) : ''
    void all
    return { k: 'selectAssign', line, items, rest }
  }

  private exec(): Node {
    const line = this.line()
    const tok = this.peek()!
    this.i++
    if (this.peek()?.text === '(') {
      const text = this.until(this.i - 1)
      return { k: 'refused', line, text, reason: 'dynamic' }
    }
    let ret: string | undefined
    if (this.peek()?.up.startsWith('@') && this.peek(1)?.text === '=') {
      ret = this.peek()!.text
      this.i += 2
    }
    const ns = this.i
    const ne = this.nameEnd(ns)
    if (ne === ns) this.fail(`Incorrect syntax near '${tok.text}': the procedure's name is missing.`, tok)
    const name = this.text(ns, ne)
    this.i = ne
    const args: ExecArg[] = []
    // EXEC p with the next statement on its own line and no `;`: a SELECT or a WITH is never an argument.
    const next = this.peek()
    const nextStatement = !!next && (next.up === 'SELECT' || (next.up === 'WITH' && next.line > tok.line))
    const argsText = this.atEnd() || nextStatement ? '' : this.until(this.i)
    for (const part of argsText ? splitTop(argsText) : []) {
      let m = /^\s*(@\w+)\s*=\s*([\s\S]*)$/.exec(part)
      const named = m && !m[2].startsWith('=')
      let value = named ? m![2] : part
      let output = false
      m = /^([\s\S]*?)\s+(out|output)\s*$/i.exec(value)
      if (m) {
        output = true
        value = m[1]
      }
      args.push({ ...(named ? { name: /^\s*(@\w+)/.exec(part)![1] } : {}), expr: value.trim(), output })
    }
    return { k: 'exec', line, ...(ret ? { ret } : {}), name, args }
  }

  /**
   * The text from `from` to where the statement ends (exclusive of a `;`, which is skipped); the parser moves past it.
   * `inList`: a DECLARE's value also ends at a comma at depth 0.
   */
  until(from: number, inList = false): string {
    this.i = from
    const head = this.t[from]?.up ?? ''
    const second = this.t[from + 1]?.up || this.t[from + 1]?.text || ''
    let depth = 0
    let cases = 0
    let selects = 0
    let sets = 0
    let values = false
    let dml = 0
    while (this.i < this.t.length) {
      const t = this.t[this.i]
      const prev = this.t[this.i - 1]
      if (t.text === '(') depth++
      else if (t.text === ')') {
        if (depth === 0) break
        depth--
      } else if (depth === 0) {
        if (t.text === ';') break
        if (inList && t.text === ',' && !cases) break
        if (t.up === 'CASE') cases++
        else if (t.up === 'END' && cases) cases--
        else if (!cases && this.i > from && STARTERS.has(t.up) && !this.continues(t, prev, head, second, { selects, sets, values, dml })) break
        else if (!cases && this.i > from && this.cursorStart(this.i)) break
        else if (!cases && this.i > from && head !== 'ALTER' && this.triggerStateStart(this.i)) break
        else if (!cases && this.i > from && t.up === 'ELSE') break
        if (t.up === 'SELECT' && this.i > from) selects++
        if (t.up === 'SET' && this.i > from) sets++
        if (t.up === 'VALUES') values = true
        if ((t.up === 'INSERT' || t.up === 'UPDATE' || t.up === 'DELETE' || t.up === 'MERGE') && this.i > from) dml++
      }
      this.i++
    }
    const text = this.text(from, this.i)
    return text
  }

  /** Whether a starter word at depth 0 belongs to the statement that began with `head`. */
  private continues(t: Token, prev: Token | undefined, head: string, second: string, seen: { selects: number; sets: number; values: boolean; dml: number }): boolean {
    const w = t.up
    const p = prev?.up ?? ''
    if (head === 'MERGE') return true
    if (w === 'SELECT') {
      if (p === 'UNION' || p === 'ALL' || p === 'EXCEPT' || p === 'INTERSECT' || p === 'DISTINCT') return true
      if (head === 'INSERT' && !seen.values && !seen.selects) return true
      if (head === 'WITH' && !seen.selects && !seen.dml) return true
      if (head === 'CREATE' && (second === 'VIEW' || (second === 'OR' && this.t[this.i - 1]))) return !seen.selects && p === 'AS'
      if (head === 'ALTER' && second === 'VIEW') return !seen.selects && p === 'AS'
      return false
    }
    if (w === 'WITH') {
      // A CTE starts a statement: WITH name AS ( / WITH name (cols) AS (
      const n1 = this.t[this.i + 1]
      const n2 = this.t[this.i + 2]
      // (CREATE VIEW v WITH SCHEMABINDING AS SELECT …: `WITH x AS` without a bracket after it is a view option, not a CTE)
      const cte = (n1?.type === 'word' || n1?.type === 'name') && ((n2?.up === 'AS' && this.t[this.i + 3]?.text === '(') || n2?.text === '(') && n1.up !== 'TIES' && n1.up !== 'CHECK'
      if (!cte) return true
      return p === 'AS' && head === 'CREATE'
    }
    if (w === 'INSERT' || w === 'UPDATE' || w === 'DELETE') {
      // UPDATE(col) in a trigger is a function
      if (w === 'UPDATE' && this.t[this.i + 1]?.text === '(') return true
      // ON DELETE CASCADE, FOR / AFTER INSERT, … (not SET NOCOUNT ON followed by a DELETE)
      if (head !== 'SET' && (p === 'ON' || p === 'FOR' || p === 'AFTER' || p === ',' || p === 'OF')) return true
      if (head === 'WITH' && !seen.dml && !seen.selects) return true
      return false
    }
    if (w === 'SET') {
      if (head === 'UPDATE' && second !== '(' && !seen.sets) return true
      if (p === 'DELETE' || p === 'UPDATE') return true // ON DELETE SET NULL
      if (head === 'ALTER' && second !== 'PROCEDURE') return !this.t[this.i + 1]?.up.startsWith('@')
      return false
    }
    if (w === 'IF') return OBJECT_WORDS.has(p)
    // ALTER TABLE t DROP CONSTRAINT / COLUMN x, ALTER TABLE t ALTER COLUMN x …: but DROP TABLE / ALTER PROCEDURE start anew.
    if (w === 'DROP' || w === 'ALTER') {
      if (w === 'ALTER' && p === 'OR' && head === 'CREATE') return true // CREATE OR ALTER VIEW
      const n = this.t[this.i + 1]?.up ?? ''
      return head === 'ALTER' && (n === 'CONSTRAINT' || n === 'COLUMN' || !OBJECT_WORDS.has(n))
    }
    if (w === 'EXEC' || w === 'EXECUTE') return head === 'INSERT' && !seen.values && !seen.selects
    if (w === 'END' || w === 'BEGIN') return false
    if (w === 'CREATE') return false
    if (w === 'COMMIT' || w === 'ROLLBACK' || w === 'SAVE') return false
    return false
  }

  /** DISABLE TRIGGER / ENABLE TRIGGER at `at`: a statement of its own, though neither word is reserved. */
  private triggerStateStart(at: number): boolean {
    const w = this.t[at]?.up
    return (w === 'DISABLE' || w === 'ENABLE') && this.t[at + 1]?.up === 'TRIGGER'
  }

  /** {ENABLE | DISABLE} TRIGGER {ALL | name, …} ON {table | DATABASE | ALL SERVER} */
  private triggerState(line: number, enable: boolean): Node {
    const from = this.i
    this.i += 2
    const { names, all } = this.triggerNames()
    if (!this.is('ON')) this.fail(`Incorrect syntax near '${enable ? 'ENABLE' : 'DISABLE'} TRIGGER': ON and the table are missing.`, this.t[from])
    this.i++
    if (this.is('DATABASE') || this.is('ALL')) {
      const text = this.until(from)
      return { k: 'refused', line, text, reason: 'ddl trigger' }
    }
    const e = this.nameEnd(this.i)
    const table = this.text(this.i, e)
    this.i = e
    return { k: 'triggerState', line, enable, names, all, table }
  }

  private triggerNames(): { names: string[]; all: boolean } {
    if (this.is('ALL') && !this.is('SERVER', 1)) {
      this.i++
      return { names: [], all: true }
    }
    const names: string[] = []
    for (;;) {
      const s = this.i
      const e = this.nameEnd(s)
      if (e === s) this.fail('Incorrect syntax: a trigger name is missing.')
      names.push(this.text(s, e))
      this.i = e
      if (this.peek()?.text === ',') this.i++
      else break
    }
    return { names, all: false }
  }

  /** DECLARE name [INSENSITIVE] [SCROLL] CURSOR [options] FOR select [FOR READ ONLY | FOR UPDATE [OF …]] */
  private declareCursor(from: number, line: number): Node {
    const name = unquote(this.t[from + 1].text)
    let k = from + 2
    const options: string[] = []
    while (this.t[k] && this.t[k].up !== 'CURSOR' && this.t[k].type === 'word' && this.t[k].up !== 'FOR') options.push(this.t[k++].up)
    if (this.t[k]?.up !== 'CURSOR') this.fail(`Incorrect syntax near '${this.t[from + 1].text}': DECLARE needs a variable (@name) or CURSOR.`, this.t[from + 1])
    k++
    while (this.t[k] && this.t[k].up !== 'FOR' && this.t[k].type === 'word') options.push(this.t[k++].up)
    if (this.t[k]?.up !== 'FOR') this.fail(`Incorrect syntax: the cursor ${name} needs FOR and a SELECT.`, this.t[from])
    const selectAt = k + 1
    let select = this.until(selectAt)
    const all = this.text(from, this.i)
    if (/\bFOR\s+UPDATE\b/i.test(select) || options.some((o) => o === 'SCROLL_LOCKS' || o === 'OPTIMISTIC')) return { k: 'refused', line, text: all, reason: 'updatable cursor' }
    if (options.includes('SCROLL')) return { k: 'refused', line, text: all, reason: 'scroll cursor' }
    select = select.replace(/\s+FOR\s+READ\s+ONLY\s*$/i, '')
    if (!/^\s*(SELECT|WITH)\b/i.test(select)) this.fail(`Incorrect syntax: the cursor ${name} needs FOR and a SELECT.`, this.t[from])
    return { k: 'cursor', line, name, select, local: options.includes('LOCAL'), static: !options.includes('DYNAMIC') && !options.includes('KEYSET') }
  }

  /** OPEN / CLOSE / DEALLOCATE [GLOBAL] c; FETCH [NEXT | PRIOR | … ] [FROM] [GLOBAL] c [INTO @a, …] */
  private cursorStatement(line: number): Node {
    const w = this.peek()!.up
    this.i++
    if (w === 'FETCH') {
      let direction = 'NEXT'
      if (FETCH_DIRECTIONS.has(this.peek()?.up ?? '')) {
        direction = this.peek()!.up
        this.i++
        if (direction === 'ABSOLUTE' || direction === 'RELATIVE') this.i++
      }
      if (this.is('FROM')) this.i++
      if (this.is('GLOBAL')) this.i++
      const name = unquote(this.peek()?.text ?? '')
      if (!name) this.fail("Incorrect syntax near 'FETCH': the cursor's name is missing.")
      this.i++
      const into: string[] = []
      if (this.is('INTO')) {
        this.i++
        while (this.peek()?.up.startsWith('@')) {
          into.push(this.peek()!.text)
          this.i++
          if (this.peek()?.text === ',') this.i++
          else break
        }
        if (!into.length) this.fail("Incorrect syntax near 'INTO': a variable is missing.")
      }
      return { k: 'fetch', line, direction, name, into }
    }
    if (this.is('GLOBAL')) this.i++
    const name = unquote(this.peek()?.text ?? '')
    this.i++
    return { k: 'cursorOp', line, op: w.toLowerCase() as 'open', name }
  }

  /** CREATE [OR ALTER] PROCEDURE | FUNCTION | TRIGGER header and body. */
  routineHeader(): Routine {
    const first = this.peek()
    if (!first) this.fail('The routine is empty.')
    this.i++
    if (this.is('OR') && this.is('ALTER', 1)) this.i += 2
    const kw = this.peek()?.up
    const kind: Routine['kind'] = kw === 'FUNCTION' ? 'function' : kw === 'TRIGGER' ? 'trigger' : 'procedure'
    this.i++
    const ns = this.i
    const ne = this.nameEnd(ns)
    const name = this.text(ns, ne)
    this.i = ne
    const params: Param[] = []
    let returns: string | undefined
    if (kind === 'trigger') {
      // ON table [WITH …] {FOR | AFTER | INSTEAD OF} INSERT, UPDATE, DELETE [WITH APPEND] [NOT FOR REPLICATION] AS
      if (!this.is('ON')) this.fail(`Incorrect syntax: the trigger ${name} needs ON and a table.`)
      this.i++
      if (this.is('DATABASE') || (this.is('ALL') && this.is('SERVER', 1))) this.fail(`Lab runs DML triggers only (ON a table); ${name} is a DDL trigger (ON DATABASE / ALL SERVER).`)
      const te = this.nameEnd(this.i)
      if (te === this.i) this.fail(`Incorrect syntax: the trigger ${name} needs ON and a table.`)
      const table = this.text(this.i, te)
      this.i = te
      if (this.is('WITH')) while (this.peek() && !this.is('FOR') && !this.is('AFTER') && !this.is('INSTEAD')) this.i++
      let timing: TriggerHeader['timing'] = 'after'
      if (this.is('INSTEAD') && this.is('OF', 1)) {
        timing = 'instead'
        this.i += 2
      } else if (this.is('FOR') || this.is('AFTER')) this.i++
      else this.fail(`Incorrect syntax: the trigger ${name} needs AFTER, FOR or INSTEAD OF.`)
      const events: TriggerHeader['events'] = []
      while (this.is('INSERT') || this.is('UPDATE') || this.is('DELETE') || this.peek()?.text === ',') {
        const up = this.peek()!.up
        if (up && !events.includes(up as 'INSERT')) events.push(up as 'INSERT')
        this.i++
      }
      if (!events.length) this.fail(`Incorrect syntax: the trigger ${name} needs INSERT, UPDATE or DELETE.`)
      while (this.peek() && !this.is('AS')) this.i++
      if (!this.is('AS')) this.fail(`Incorrect syntax: AS is missing before the body of ${name}.`)
      this.i++
      return { kind, name, params, body: this.all(), firstLine: first.line, trigger: { table, timing, events } }
    }
    const paren = this.peek()?.text === '('
    if (paren) this.i++
    while (this.peek()?.up.startsWith('@')) {
      const pname = this.peek()!.text
      this.i++
      if (this.is('AS')) this.i++
      const ts = this.i
      let depth = 0
      while (this.peek()) {
        const t = this.peek()!
        if (t.text === '(') depth++
        else if (t.text === ')') {
          if (!depth) break
          depth--
        } else if (!depth && (t.text === '=' || t.text === ',' || t.up === 'OUTPUT' || t.up === 'OUT' || t.up === 'READONLY' || t.up === 'AS' || t.up === 'WITH' || t.up === 'RETURNS')) break
        this.i++
      }
      const type = this.text(ts, this.i)
      let def: string | undefined
      if (this.peek()?.text === '=') {
        this.i++
        const ds = this.i
        while (this.peek() && !(this.peek()!.text === ',' || this.peek()!.text === ')' || this.is('OUTPUT') || this.is('OUT') || this.is('AS'))) this.i++
        def = this.text(ds, this.i)
      }
      let output = false
      if (this.is('OUTPUT') || this.is('OUT')) {
        output = true
        this.i++
      }
      if (this.is('READONLY')) this.i++
      params.push({ name: pname, type, ...(def != null ? { default: def } : {}), ...(output ? { output } : {}) })
      if (this.peek()?.text === ',') this.i++
    }
    if (paren) {
      if (this.peek()?.text !== ')') this.fail(`Incorrect syntax in the parameters of ${name}.`)
      this.i++
    }
    if (kind === 'function') {
      if (!this.is('RETURNS')) this.fail(`Incorrect syntax: the function ${name} needs RETURNS and a type.`)
      this.i++
      const ts = this.i
      let depth = 0
      while (this.peek() && !(depth === 0 && (this.is('AS') || this.is('WITH') || this.is('BEGIN')))) {
        if (this.peek()!.text === '(') depth++
        if (this.peek()!.text === ')') depth--
        this.i++
      }
      returns = this.text(ts, this.i)
    }
    if (this.is('WITH')) {
      while (this.peek() && !this.is('AS')) this.i++
    }
    if (this.is('AS')) this.i++
    else if (kind === 'procedure' || !this.is('BEGIN')) this.fail(`Incorrect syntax: AS is missing before the body of ${name}.`)
    return { kind, name, params, ...(returns ? { returns } : {}), body: this.all(), firstLine: first.line }
  }
}

/** Splits at commas at bracket depth 0 (outside strings, which the lexer keeps whole). */
export function splitTop(text: string): string[] {
  const tokens = lex(text)
  const out: string[] = []
  let depth = 0
  let from = 0
  for (const t of tokens) {
    if (t.text === '(') depth++
    else if (t.text === ')') depth--
    else if (t.text === ',' && !depth) {
      out.push(text.slice(from, t.start).trim())
      from = t.end
    }
  }
  const last = text.slice(from).trim()
  if (last || out.length) out.push(last)
  return out
}

/** Words that make a script need the interpreter: variables, control flow, procedures, functions, TRY. */
export function needsInterpreter(src: string): boolean {
  const tokens = lex(src)
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const prev = tokens[i - 1]
    if (t.type !== 'word') continue
    if (t.up.startsWith('@')) {
      // @@IDENTITY and @@ROWCOUNT alone are handled by the translator / interpreter: @@ROWCOUNT, @@ERROR need the interpreter
      if (t.up === '@@IDENTITY') continue
      return true
    }
    if ((t.up === 'DB_ID' || t.up === 'DB_NAME') && tokens[i + 1]?.text === '(') return true
    if (t.up === 'TRIGGER_NESTLEVEL' && tokens[i + 1]?.text === '(') return true
    if (t.up === 'SYS' && tokens[i + 1]?.text === '.' && tokens[i + 2]?.up === 'DATABASES') return true
    const startOfStatement = !prev || prev.text === ';' || prev.line < t.line
    if (!startOfStatement) continue
    if (['DECLARE', 'IF', 'WHILE', 'PRINT', 'EXEC', 'EXECUTE', 'THROW', 'RAISERROR', 'BREAK', 'CONTINUE', 'RETURN', 'DBCC'].includes(t.up)) return true
    if (t.up === 'BEGIN' && tokens[i + 1]?.up === 'TRY') return true
    if ((t.up === 'DISABLE' || t.up === 'ENABLE') && tokens[i + 1]?.up === 'TRIGGER') return true
    if (t.up === 'ALTER' && tokens[i + 1]?.up === 'DATABASE') return true
    if ((t.up === 'CREATE' || t.up === 'ALTER' || t.up === 'DROP') && ['PROC', 'PROCEDURE', 'FUNCTION', 'TRIGGER'].includes(tokens[i + (tokens[i + 1]?.up === 'OR' ? 3 : 1)]?.up ?? '')) return true
  }
  return false
}
