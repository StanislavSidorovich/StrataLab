// Procedural T-SQL, stages B2-B5: runs what src/core/tsqlScript.ts read, statement by statement, the way
// SQL Server runs a batch. Every value lives in DuckDB: a variable is a DuckDB variable (SET VARIABLE /
// getvariable), an IF condition or a PRINT is a SELECT, and each statement is T-SQL that the translator
// turns into DuckDB SQL with the variables in scope (src/dialects/translate.py, context.vars). Pure: the
// translator and DuckDB come in through TsqlEngine (src/ui/store.ts in the app, the tests' own in tests/).
import type { TranslatedStatement } from '../dialects/tsql'
import { sqlServerError } from './dialect'
import { lex, parseRoutine, parseScript, routineKey, TsqlSyntaxError, type Node, type Routine } from './tsqlScript'

/** What the interpreter needs from the outside. */
export interface TsqlEngine {
  /** T-SQL → DuckDB, with the variables in scope ('@name' lower case → DuckDB variable and T-SQL type) */
  translate(sql: string, vars: Record<string, VarRef>): Promise<TranslatedStatement[]>
  /** Runs one DuckDB statement */
  query(sql: string): Promise<QueryResult>
  /** The user pressed Stop */
  stopped(): boolean
  /** A transaction is open (BEGIN TRAN without COMMIT / ROLLBACK yet) */
  inTransaction(): Promise<boolean>
  /** A statement changed the tables (CREATE / ALTER / DROP): the translator's column types are out of date */
  schemaChanged?(): void
}

export interface QueryResult {
  columns: string[]
  rowCount: number
  get(row: number, col: number): unknown
  /** the engine's own result (an Arrow table in the app), for the grid */
  table?: unknown
}

export interface VarRef {
  /** DuckDB variable name */
  v: string
  /** T-SQL type as declared */
  t: string
}

export interface TsqlMessage {
  kind: 'info' | 'error'
  text: string
}

export interface TsqlRunResult {
  messages: TsqlMessage[]
  /** every result set, in order (SSMS shows each in its own grid; Lab shows the last) */
  results: QueryResult[]
  /** errors that reached Messages (caught ones do not) */
  errors: number
  /** the script was cut short: Stop, or Lab's own limit */
  stoppedBy?: string
}

/** A WHILE loop stops after this many rounds (Lab's limit, so a loop that never ends can't hang the page). */
export const WHILE_LIMIT = 1000
/** SQL Server's nesting limit for procedures, functions and triggers. */
export const NEST_LIMIT = 32

/** A T-SQL error with SQL Server's number, level and state. */
export class TsqlError extends Error {
  constructor(
    message: string,
    public number = 50000,
    public level = 16,
    public state = 1,
    public line = 0,
    public procedure: string | null = null,
    /** THROW and a few others end the batch; most errors end only their statement */
    public abortsBatch = false,
  ) {
    super(message)
  }
}

/** Lab stops the script (Stop, WHILE limit, a transaction DuckDB aborted): not catchable by TRY. */
class Halt extends Error {}

/** Control flow inside a body. */
class Signal {
  constructor(public kind: 'break' | 'continue' | 'return') {}
}

export const sqlString = (s: string) => `'${s.replace(/'/g, "''")}'`

const ROWS = (n: number) => `(${n} row${n === 1 ? '' : 's'} affected)`

interface Frame {
  depth: number
  vars: Map<string, VarRef>
  /** procedure or function name, for ERROR_PROCEDURE() and messages */
  routine: string | null
  /** where RETURN puts its value (a procedure's int, a function's result) */
  returnVar?: VarRef
}

/** A procedure or function as Lab keeps it: a row of lab_sys.routines. */
interface Stored {
  kind: Routine['kind']
  definition: string
  /** DuckDB SQL that removes the MACRO made for it ('' when it runs in the interpreter only) */
  undo: string
}

/** Lab's own table of procedures and functions, in the database (it survives a reload and goes with a saved database). */
export const ROUTINES_TABLE = 'lab_sys.routines'
const ROUTINES_DDL = [
  'CREATE SCHEMA IF NOT EXISTS lab_sys',
  `CREATE TABLE IF NOT EXISTS ${ROUTINES_TABLE} (key VARCHAR PRIMARY KEY, kind VARCHAR NOT NULL, name VARCHAR NOT NULL, definition VARCHAR NOT NULL, undo VARCHAR NOT NULL DEFAULT '')`,
]

const SYS: Record<string, VarRef> = {
  '@@rowcount': { v: '__lab_sys_rowcount', t: 'int' },
  '@@error': { v: '__lab_sys_error', t: 'int' },
  '@@trancount': { v: '__lab_sys_trancount', t: 'int' },
}

export class TsqlRunner {
  messages: TsqlMessage[] = []
  results: QueryResult[] = []
  errors = 0
  private rowcount = 0
  private lastError = 0
  private nocount = false
  private cache = new Map<string, TranslatedStatement[]>()
  /** how deep procedure and function calls are now */
  private level = 0
  private storeReady = false
  private functions: Map<string, boolean> | null = null
  private parsed = new Map<string, Routine>()
  /** TRY blocks the running statement is in: an error goes to their CATCH instead of Messages */
  private inTry = 0
  /** the errors CATCH blocks are handling, innermost last (ERROR_MESSAGE() and the others read it) */
  private caught: TsqlError[] = []
  /** an error hit an open transaction: DuckDB aborted it, only ROLLBACK works (XACT_STATE() = -1) */
  private aborted = false
  /** Lab rolled the aborted transaction back on entering CATCH; it still counts as open (XACT_STATE() -1) until the script's ROLLBACK */
  private doomed = false

  constructor(private engine: TsqlEngine) {}

  async run(script: string): Promise<TsqlRunResult> {
    let stoppedBy: string | undefined
    let batches
    try {
      batches = parseScript(script)
    } catch (e) {
      if (!(e instanceof TsqlSyntaxError)) throw e
      // SQL Server compiles a batch before running it: a syntax error runs none of it. Lab reads the whole script first.
      this.error(new TsqlError(e.message, 102, 15, 1, e.line))
      return this.result()
    }
    for (const batch of batches) {
      for (let n = 0; n < batch.times; n++) {
        const frame: Frame = { depth: 0, vars: new Map(), routine: null }
        try {
          await this.body(batch.body, frame)
        } catch (e) {
          if (e instanceof Signal) continue // RETURN ends the batch
          if (e instanceof Halt) {
            stoppedBy = e.message
            this.messages.push({ kind: 'error', text: e.message })
            return this.result(stoppedBy)
          }
          if (e instanceof TsqlError) {
            // An error that ends the batch: the next batch (after GO) still runs, as in SSMS.
            this.error(e)
            if (await this.tran()) return this.result(this.transactionStop())
            continue
          }
          throw e
        }
      }
    }
    if (this.doomed) {
      this.doomed = false
      this.error(new TsqlError('Uncommittable transaction is detected at the end of the batch. The transaction is rolled back.', 3998, 16, 1, 1))
    }
    if (!this.messages.length && !this.results.length) this.messages.push({ kind: 'info', text: 'Commands completed successfully.' })
    return this.result(stoppedBy)
  }

  private result(stoppedBy?: string): TsqlRunResult {
    return { messages: this.messages, results: this.results, errors: this.errors, ...(stoppedBy ? { stoppedBy } : {}) }
  }

  private transactionStop() {
    const text = 'Lab stopped here: DuckDB aborts a transaction at its first error, so nothing after it could run (SQL Server, without SET XACT_ABORT ON, would go on). ROLLBACK ends the transaction.'
    this.messages.push({ kind: 'error', text })
    return text
  }

  private error(e: TsqlError) {
    this.errors++
    this.messages.push({ kind: 'error', text: `Msg ${e.number}, Level ${e.level}, State ${e.state}${e.procedure ? `, Procedure ${e.procedure}` : ''}, Line ${e.line}\n${e.message}` })
  }

  private print(text: string) {
    this.messages.push({ kind: 'info', text })
  }

  private async body(nodes: Node[], frame: Frame) {
    for (const node of nodes) await this.node(node, frame)
  }

  /** Runs one statement; an error that ends only the statement goes to Messages and the batch goes on. */
  private async node(node: Node, frame: Frame): Promise<void> {
    if (this.engine.stopped()) throw new Halt('Stopped: the script was cancelled before it finished.')
    try {
      await this.exec(node, frame)
    } catch (e) {
      if (!(e instanceof TsqlError)) throw e
      if (!e.line) e.line = node.line
      if (e.procedure == null && frame.routine) e.procedure = frame.routine
      const inTran = await this.tran()
      if (inTran) this.aborted = true
      if (this.inTry) {
        this.lastError = e.number
        throw e
      }
      if (e.abortsBatch) throw e
      if (inTran) {
        this.error(e)
        throw new Halt(this.transactionStop())
      }
      this.lastError = e.number
      this.rowcount = 0
      this.error(e)
    }
  }

  private async exec(node: Node, frame: Frame): Promise<void> {
    switch (node.k) {
      case 'block':
        return this.body(node.body, frame)
      case 'declare':
        for (const v of node.vars) {
          const key = v.name.toLowerCase()
          if (frame.vars.has(key)) throw new TsqlError(`The variable name '${v.name}' has already been declared. Variable names must be unique within a query batch or stored procedure.`, 134, 15, 1, 0, null, true)
          const ref: VarRef = { v: `__lab_v${frame.depth}_${key.slice(1).replace(/\W/g, '_')}`, t: v.type }
          frame.vars.set(key, ref)
          await this.assign(ref, v.init ?? 'NULL', frame)
        }
        this.rowcount = 0
        this.lastError = 0
        return
      case 'set': {
        const ref = this.lookup(node.name, frame)
        const expr = node.op === '=' ? node.expr : `${node.name} ${node.op[0]} (${node.expr})`
        await this.assign(ref, expr, frame)
        this.rowcount = 1
        this.lastError = 0
        return
      }
      case 'selectAssign':
        return this.selectAssign(node, frame)
      case 'option':
        if (node.name === 'NOCOUNT') this.nocount = node.on
        // Other SET options (ANSI_NULLS, XACT_ABORT, …) change nothing here.
        return
      case 'print': {
        const v = await this.scalar(`CAST((${node.expr}) AS nvarchar(4000))`, frame)
        this.print(v == null ? '' : String(v))
        this.rowcount = 0
        this.lastError = 0
        return
      }
      case 'if': {
        if (await this.truth(node.cond, frame)) await this.node(node.then, frame)
        else if (node.else) await this.node(node.else, frame)
        return
      }
      case 'while': {
        let rounds = 0
        while (await this.truth(node.cond, frame)) {
          if (++rounds > WHILE_LIMIT)
            throw new Halt(`Lab stopped the WHILE loop of line ${node.line} after ${WHILE_LIMIT.toLocaleString('en')} rounds: its limit, so a loop that never ends cannot hang the page (SQL Server has no such limit). Check that the loop changes what its condition tests.`)
          if (this.engine.stopped()) throw new Halt('Stopped: the script was cancelled before it finished.')
          try {
            await this.node(node.body, frame)
          } catch (s) {
            if (s instanceof Signal && s.kind === 'break') break
            if (s instanceof Signal && s.kind === 'continue') continue
            throw s
          }
        }
        return
      }
      case 'break':
      case 'continue':
        throw new Signal(node.k)
      case 'return':
        if (node.expr && !frame.returnVar) throw new TsqlError('The RETURN statement with a return value cannot be used in this context.', 178, 15, 1, 0, null, true)
        if (node.expr && frame.returnVar) await this.assign(frame.returnVar, node.expr, frame)
        throw new Signal('return')
      case 'sql':
        if (/^\s*(rollback|commit)\b/i.test(node.text)) {
          this.aborted = false
          if (this.doomed) {
            // Already rolled back when CATCH began.
            this.doomed = false
            if (/^\s*commit/i.test(node.text)) throw new TsqlError('The current transaction cannot be committed and cannot support operations that write to the log file. Roll back the transaction.', 3930, 16, 1)
            return
          }
        }
        return this.statement(node.text, frame)
      case 'try':
        return this.tryCatch(node, frame)
      case 'throw':
        return this.throwError(node, frame)
      case 'raiserror':
        return this.raiseError(node, frame)
      case 'routine':
        return this.create(node)
      case 'drop':
        return this.drop(node)
      case 'exec':
        return this.execProc(node, frame)
      case 'refused':
        throw new TsqlError(REFUSED[node.reason] ?? `Lab cannot run this: ${node.text.split('\n')[0]}`, 50000, 16, 1, 0, null, true)
      default:
        return this.more(node, frame)
    }
  }

  /** Statements of stages B4 and B5 (procedures, functions, errors). */
  protected async more(node: Node, _frame: Frame): Promise<void> {
    throw new TsqlError(`Lab does not run ${node.k.toUpperCase()} yet.`, 50000, 16, 1, 0, null, true)
  }

  private lookup(name: string, frame: Frame): VarRef {
    const ref = frame.vars.get(name.toLowerCase())
    if (!ref) throw new TsqlError(`Must declare the scalar variable "${name}".`, 137, 15, 2, 0, null, true)
    return ref
  }

  /** The variables a statement may use: the frame's own and the system ones (@@ROWCOUNT, …). */
  private scope(frame: Frame): Record<string, VarRef> {
    return { ...SYS, ...Object.fromEntries(frame.vars) }
  }

  /**
   * T-SQL text → DuckDB statements (cached: a loop translates its statements once). `rows`: the text is a query over
   * rows, where a function Lab runs step by step can't be called (a value for each row); elsewhere its call is run
   * first and its value put in its place. OBJECT_ID('name') becomes 1 or NULL from what the database holds.
   */
  private async translate(text: string, frame: Frame, rows = false): Promise<string[]> {
    text = await this.calls(text, frame, rows)
    const vars = this.scope(frame)
    const key = `${text}\u0000${JSON.stringify(vars)}`
    let st = this.cache.get(key)
    if (!st) {
      st = await this.engine.translate(text, vars)
      this.cache.set(key, st)
    }
    const bad = st.find((s) => s.error)
    if (bad) {
      const declare = /^Must declare the scalar variable/.test(bad.error!)
      throw new TsqlError(bad.error!, declare ? 137 : bad.refused ? 50000 : 102, 15, 1, 0, null, true)
    }
    return st.filter((s) => s.target).map((s) => s.target!)
  }

  // ---- Errors (stage B5) ----

  private async tran(): Promise<boolean> {
    return this.doomed || (await this.engine.inTransaction().catch(() => false))
  }

  private async tryCatch(node: Extract<Node, { k: 'try' }>, frame: Frame) {
    this.inTry++
    let error: TsqlError | null = null
    try {
      await this.body(node.body, frame)
    } catch (e) {
      if (!(e instanceof TsqlError)) throw e
      error = e
    } finally {
      this.inTry--
    }
    if (!error) return
    if (!error.line) error.line = node.line
    if (this.aborted && !this.doomed) {
      // DuckDB runs nothing more in an aborted transaction, not even the CATCH's PRINT: Lab rolls it back now.
      await this.engine.query('ROLLBACK').catch(() => undefined)
      this.doomed = true
      this.print(
        'Note: the error came inside a transaction. DuckDB aborts a transaction at its first error (SQL Server keeps it open unless SET XACT_ABORT ON), so Lab rolled it back on entering CATCH: its changes are undone. XACT_STATE() is -1 and @@TRANCOUNT 1 until the ROLLBACK, as in SQL Server.',
      )
    }
    this.caught.push(error)
    try {
      await this.body(node.catch, frame)
    } finally {
      this.caught.pop()
    }
  }

  /** THROW number, message, state (ends the batch); THROW alone in CATCH raises the caught error again. */
  private async throwError(node: Extract<Node, { k: 'throw' }>, frame: Frame) {
    if (!node.args.length) {
      const e = this.caught[this.caught.length - 1]
      if (!e) throw new TsqlError('To rethrow an error, a THROW statement must be used inside a CATCH block. Insert the THROW statement inside a CATCH block, or add error parameters to the THROW statement.', 10704, 15, 1, 0, null, true)
      throw new TsqlError(e.message, e.number, e.level, e.state, e.line, e.procedure, true)
    }
    if (node.args.length !== 3) throw new TsqlError("Incorrect syntax near 'THROW': it takes an error number, a message and a state.", 102, 15, 1, 0, null, true)
    const [num, msg, state] = [await this.scalar(node.args[0], frame), await this.scalar(`CAST((${node.args[1]}) AS nvarchar(2048))`, frame), await this.scalar(node.args[2], frame)]
    const n = Number(num)
    if (!(n >= 50000)) throw new TsqlError(`Error number ${num} in the THROW statement is outside the valid range. Specify an error number in the valid range of 50000 to 2147483647.`, 35100, 16, 10, 0, null, true)
    throw new TsqlError(String(msg ?? ''), n, 16, Number(state) || 1, 0, null, true)
  }

  /** RAISERROR(message, severity, state, args…): %d / %s filled in; severity 10 or less is only a message. */
  private async raiseError(node: Extract<Node, { k: 'raiserror' }>, frame: Frame) {
    if (node.args.length < 3) throw new TsqlError("Incorrect syntax near 'RAISERROR': it takes a message, a severity and a state.", 102, 15, 1, 0, null, true)
    const values = []
    for (const [i, a] of node.args.entries()) values.push(await this.scalar(i === 0 ? `CAST((${a}) AS nvarchar(2048))` : a, frame))
    const [msg, sev, state, ...rest] = values
    const text = formatRaiserror(String(msg ?? ''), rest)
    const level = Number(sev) || 0
    if (level <= 10) {
      this.print(text)
      return
    }
    throw new TsqlError(text, 50000, Math.min(level, 18), Number(state) || 1)
  }

  /** ERROR_MESSAGE() and the others (NULL outside CATCH), XACT_STATE(): their value as a literal. */
  private async errorFunction(word: string): Promise<string | null> {
    if (word === 'XACT_STATE') return String((await this.tran()) ? (this.aborted ? -1 : 1) : 0)
    const e = this.caught[this.caught.length - 1]
    const v = !e
      ? null
      : word === 'ERROR_MESSAGE'
        ? e.message
        : word === 'ERROR_NUMBER'
          ? e.number
          : word === 'ERROR_SEVERITY'
            ? e.level
            : word === 'ERROR_STATE'
              ? e.state
              : word === 'ERROR_LINE'
                ? e.line
                : word === 'ERROR_PROCEDURE'
                  ? e.procedure
                  : undefined
    if (v === undefined) return null
    if (v === null) return word === 'ERROR_MESSAGE' || word === 'ERROR_PROCEDURE' ? 'CAST(NULL AS nvarchar(4000))' : 'CAST(NULL AS int)'
    return typeof v === 'number' ? String(v) : `N${sqlString(v)}`
  }

  /** Runs the calls of interpreted functions in an expression (and OBJECT_ID); their values come back as variables. */
  private async calls(text: string, frame: Frame, rows: boolean): Promise<string> {
    if (!/\(/.test(text)) return text
    const tokens = lex(text)
    let out = ''
    let from = 0
    let k = 0
    for (let i = 0; i < tokens.length; i++) {
      // a (dotted) name followed by (
      let j = i
      if (!(tokens[j].type === 'word' || tokens[j].type === 'name')) continue
      while (tokens[j + 1]?.text === '.' && (tokens[j + 2]?.type === 'word' || tokens[j + 2]?.type === 'name')) j += 2
      if (tokens[j + 1]?.text !== '(' || (i > 0 && tokens[i - 1].text === '.')) continue
      const name = text.slice(tokens[i].start, tokens[j].end)
      // the closing bracket
      let depth = 0
      let close = j + 1
      for (; close < tokens.length; close++) {
        if (tokens[close].text === '(') depth++
        else if (tokens[close].text === ')' && --depth === 0) break
      }
      if (close >= tokens.length) break
      const inner = text.slice(tokens[j + 1].end, tokens[close].start)
      let value: string | null = null
      if (i === j && /^(ERROR_(MESSAGE|NUMBER|SEVERITY|STATE|LINE|PROCEDURE)|XACT_STATE)$/.test(tokens[i].up) && !inner.trim()) {
        value = await this.errorFunction(tokens[i].up)
      } else if (tokens[i].up === 'OBJECT_ID' && i === j) {
        const m = /^\s*N?'([^']*)'/.exec(inner)
        if (m) value = (await this.objectExists(m[1])) ? '1' : 'NULL'
      } else if (i < j || !/^(CAST|CONVERT|COUNT|SUM|AVG|MIN|MAX|COALESCE|ISNULL|LEFT|RIGHT|LEN|ROUND|ABS|UPPER|LOWER|SUBSTRING|DATEADD|DATEDIFF|GETDATE|YEAR|MONTH|DAY|EXISTS|IIF|NULLIF|CHARINDEX|REPLACE|LTRIM|RTRIM|TRIM|CONCAT|FORMAT|STR|ROW_NUMBER|RANK|DENSE_RANK|OVER|IN|VALUES|EXP|POWER|SQRT|FLOOR|CEILING|SIGN|DATEPART|DATENAME|EOMONTH|SCOPE_IDENTITY|IDENT_CURRENT|NEWID|RAND|CHOOSE|TRY_CAST|TRY_CONVERT|STRING_AGG|ERROR_MESSAGE|ERROR_NUMBER|ERROR_LINE|ERROR_SEVERITY|ERROR_STATE|ERROR_PROCEDURE|XACT_STATE)$/.test(tokens[i].up)) {
        const key = routineKey(name)
        const fns = await this.functionKeys()
        if (fns.has(key) && !fns.get(key)) {
          if (rows) throw new TsqlError(`${name} is a function Lab runs step by step (its body is more than one SELECT), so it can't be called once per row inside a query here. Call it on its own (SET @v = ${name}(…)), or write its body as one RETURN expression: Lab makes that a DuckDB MACRO that works per row.`, 50000, 16, 1, 0, null, true)
          const ref = await this.callFunction(name, key, inner, frame, k++)
          value = ref
        }
      }
      if (value == null) continue
      out += text.slice(from, tokens[i].start) + value
      from = tokens[close].end
      i = close
    }
    return out + text.slice(from)
  }

  /** OBJECT_ID('x'): a table, view, procedure or function of that name exists. */
  private async objectExists(name: string): Promise<boolean> {
    const key = routineKey(name)
    if (await this.stored(key)) return true
    const short = key.split('.').pop()!
    const r = await this.engine.query(`SELECT count(*) FROM duckdb_tables() WHERE lower(table_name) = ${sqlString(short)} UNION ALL SELECT count(*) FROM duckdb_views() WHERE NOT internal AND lower(view_name) = ${sqlString(short)}`)
    return Number(r.get(0, 0)) + Number(r.rowCount > 1 ? r.get(1, 0) : 0) > 0
  }

  // ---- Procedures and functions (stage B4) ----

  private async ensureStore() {
    if (this.storeReady) return
    for (const sql of ROUTINES_DDL) await this.engine.query(sql)
    this.storeReady = true
  }

  private async stored(key: string): Promise<Stored | null> {
    try {
      const r = await this.engine.query(`SELECT kind, definition, undo FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(key)}`)
      if (!r.rowCount) return null
      return { kind: r.get(0, 0) as Routine['kind'], definition: String(r.get(0, 1)), undo: String(r.get(0, 2) ?? '') }
    } catch {
      return null // no table yet: nothing stored
    }
  }

  /** Stored functions: key → whether a MACRO runs it (true) or the interpreter (false). */
  private async functionKeys(): Promise<Map<string, boolean>> {
    if (this.functions) return this.functions
    const out = new Map<string, boolean>()
    try {
      const r = await this.engine.query(`SELECT key, undo FROM ${ROUTINES_TABLE} WHERE kind = 'function'`)
      for (let i = 0; i < r.rowCount; i++) out.set(String(r.get(i, 0)), !!r.get(i, 1))
    } catch {
      /* no table yet */
    }
    this.functions = out
    return out
  }

  private routine(definition: string): Routine {
    let r = this.parsed.get(definition)
    if (!r) {
      try {
        r = parseRoutine(definition)
      } catch (e) {
        if (e instanceof TsqlSyntaxError) throw new TsqlError(e.message, 102, 15, 1, e.line, null, true)
        throw e
      }
      this.parsed.set(definition, r)
    }
    return r
  }

  /** CREATE / ALTER / CREATE OR ALTER PROCEDURE | FUNCTION: kept in lab_sys.routines; a function that is one expression is also a MACRO. */
  private async create(node: Extract<Node, { k: 'routine' }>) {
    if (node.kind === 'trigger') throw new TsqlError(REFUSED.triggers, 50000, 16, 1, 0, null, true)
    const r = this.routine(node.text)
    const key = routineKey(node.name)
    const shown = node.name
    await this.ensureStore()
    const old = await this.stored(key)
    if (old && !node.alter && !node.orAlter) throw new TsqlError(`There is already an object named '${shown}' in the database.`, 2714, 16, 3, 0, null, true)
    if (!old && node.alter) throw new TsqlError(`Invalid object name '${shown}'.`, 208, 16, 6, 0, null, true)
    if (old && old.kind !== node.kind) throw new TsqlError(`'${shown}' is not a ${node.kind}: there is already a ${old.kind} of that name.`, 2714, 16, 3, 0, null, true)
    let undo = ''
    if (node.kind === 'function') undo = await this.macro(node.text, r)
    if (old?.undo && !undo) await this.engine.query(old.undo).catch(() => undefined)
    await this.engine.query(`INSERT OR REPLACE INTO ${ROUTINES_TABLE} (key, kind, name, definition, undo) VALUES (${sqlString(key)}, ${sqlString(node.kind)}, ${sqlString(shown)}, ${sqlString(node.text)}, ${sqlString(undo)})`)
    this.functions = null
  }

  /**
   * A function whose body is one expression (RETURN …, or variables set from one SELECT each and then RETURN) as a
   * DuckDB MACRO, so a query can call it per row; '' when it isn't (the interpreter runs it when called on its own).
   * Returns the SQL that drops the MACRO.
   */
  private async macro(text: string, r: Routine): Promise<string> {
    const attempts = [text]
    const single = singleExpression(r)
    if (single) attempts.push(single)
    for (const t of attempts) {
      let st: TranslatedStatement[]
      try {
        st = await this.engine.translate(t, {})
      } catch {
        continue
      }
      const target = st.length === 1 && !st[0].error ? st[0].target ?? '' : ''
      const m = /^CREATE (?:OR REPLACE )?MACRO\s+(.+?)\(/i.exec(target)
      if (!m) continue
      try {
        await this.engine.query(target.replace(/^CREATE (?:OR REPLACE )?MACRO/i, 'CREATE OR REPLACE MACRO'))
      } catch {
        continue
      }
      return `DROP MACRO ${/\bAS\s+TABLE\b/i.test(target) ? 'TABLE ' : ''}IF EXISTS ${m[1].trim()}`
    }
    return ''
  }

  private async drop(node: Extract<Node, { k: 'drop' }>) {
    if (node.kind === 'trigger') throw new TsqlError(REFUSED.triggers, 50000, 16, 1, 0, null, true)
    for (const name of node.names) {
      const key = routineKey(name)
      const old = await this.stored(key)
      if (!old || old.kind !== node.kind) {
        if (node.ifExists) continue
        throw new TsqlError(`Cannot drop the ${node.kind} '${name}', because it does not exist or you do not have permission.`, 3701, 11, 5)
      }
      if (old.undo) await this.engine.query(old.undo).catch(() => undefined)
      await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(key)}`)
    }
    this.functions = null
  }

  /** A new frame for a call, its parameters given their values (args are T-SQL text of the caller's frame). */
  private async bind(r: Routine, shown: string, args: { name?: string; expr: string }[], caller: Frame): Promise<Frame> {
    if (this.level >= NEST_LIMIT) throw new TsqlError(`Maximum stored procedure, function, trigger, or view nesting level exceeded (limit ${NEST_LIMIT}).`, 217, 16, 1, 0, null, true)
    const depth = caller.depth + 1
    const frame: Frame = { depth, vars: new Map(), routine: shown }
    const given = new Map<string, string>()
    let positional = 0
    let named = false
    for (const a of args) {
      if (a.name) {
        named = true
        const p = r.params.find((x) => x.name.toLowerCase() === a.name!.toLowerCase())
        if (!p) throw new TsqlError(`${a.name} is not a parameter for ${r.kind} ${shown}.`, 8145, 16, 2)
        given.set(p.name.toLowerCase(), a.expr)
      } else {
        if (named) throw new TsqlError('Must pass parameter number 2 and subsequent parameters as \'@name = value\'. After the form \'@name = value\' has been used, all subsequent parameters must be passed in the form \'@name = value\'.', 119, 15, 1)
        const p = r.params[positional++]
        if (!p) throw new TsqlError(`Procedure or function ${shown} has too many arguments specified.`, 8144, 16, 2)
        given.set(p.name.toLowerCase(), a.expr)
      }
    }
    for (const p of r.params) {
      const ref: VarRef = { v: `__lab_v${depth}_${p.name.slice(1).toLowerCase().replace(/\W/g, '_')}`, t: p.type }
      let value = given.get(p.name.toLowerCase())
      const useDefault = value == null || /^default$/i.test(value.trim())
      if (useDefault && p.default == null) throw new TsqlError(`Procedure or function '${shown}' expects parameter '${p.name}', which was not supplied.`, 201, 16, 4)
      if (useDefault) await this.assign(ref, p.default!, frame)
      else await this.assign(ref, value!, caller)
      frame.vars.set(p.name.toLowerCase(), ref)
      value = undefined
    }
    return frame
  }

  /** Runs a body in its frame; RETURN ends it. */
  private async call(r: Routine, frame: Frame) {
    this.level++
    // SET options a procedure changes (NOCOUNT) go back when it returns, as in SQL Server.
    const nocount = this.nocount
    try {
      await this.body(r.body, frame)
    } catch (e) {
      if (!(e instanceof Signal)) throw e
    } finally {
      this.level--
      this.nocount = nocount
    }
  }

  /** EXEC [@rc =] proc args: positional or named, OUTPUT back into the caller's variables. */
  private async execProc(node: Extract<Node, { k: 'exec' }>, caller: Frame) {
    const key = routineKey(node.name)
    const s = await this.stored(key)
    if (!s || s.kind !== 'procedure') {
      if (s?.kind === 'function') throw new TsqlError(`${node.name} is a function: call it in an expression (SELECT ${node.name}(…)), not with EXEC.`, 2812, 16, 62)
      const system = /^(sp_|xp_)/i.test(key)
      throw new TsqlError(`Could not find stored procedure '${node.name}'.${system ? " Lab has no SQL Server system procedures (sp_help, sp_rename, …): the tree on the left shows tables and columns, and Lab's own procedures are the ones a script made." : ''}`, 2812, 16, 62)
    }
    const r = this.routine(s.definition)
    const frame = await this.bind(r, node.name, node.args, caller)
    const ret: VarRef = { v: `__lab_v${frame.depth}___return`, t: 'int' }
    frame.returnVar = ret
    frame.vars.set('@__lab_return', ret)
    await this.engine.query(`SET VARIABLE ${ret.v} = 0`)
    await this.call(r, frame)
    for (const [i, a] of node.args.entries()) {
      if (!a.output) continue
      const p = a.name ? r.params.find((x) => x.name.toLowerCase() === a.name!.toLowerCase()) : r.params[i]
      if (!p?.output) throw new TsqlError(`The formal parameter "${p?.name ?? a.name}" was not declared as an OUTPUT parameter, but the actual parameter passed in requested output.`, 8162, 16, 2)
      const target = /^@\w+$/.test(a.expr.trim()) ? this.lookup(a.expr.trim(), caller) : null
      if (target) await this.assign(target, p.name, frame)
    }
    if (node.ret) await this.assign(this.lookup(node.ret, caller), '@__lab_return', frame)
  }

  /** A function called in an expression: runs it and returns the variable (in the caller's scope) that holds its value. */
  private async callFunction(name: string, key: string, argText: string, caller: Frame, k: number): Promise<string> {
    const s = await this.stored(key)
    const r = this.routine(s!.definition)
    if (!r.returns || /^table\b/i.test(r.returns.trim())) throw new TsqlError(`${name} returns a table: use it in FROM (SELECT * FROM ${name}(…)).`, 50000, 16, 1, 0, null, true)
    const args = argText.trim() ? splitTopArgs(argText).map((expr) => ({ expr })) : []
    const frame = await this.bind(r, name, args, caller)
    const ret: VarRef = { v: `__lab_v${frame.depth}___return`, t: r.returns }
    frame.returnVar = ret
    await this.engine.query(`SET VARIABLE ${ret.v} = NULL`)
    await this.call(r, frame)
    const slot = `@__lab_f${k}`
    const out: VarRef = { v: `__lab_v${caller.depth}___f${k}`, t: r.returns }
    caller.vars.set(slot, out)
    frame.vars.set('@__lab_return', ret)
    await this.assign(out, '@__lab_return', frame)
    return slot
  }

  /** Sets the system variables a statement reads (only those it names: most statements need none). */
  private async system(text: string) {
    if (!/@@(rowcount|error|trancount)/i.test(text)) return
    const sets: string[] = []
    if (/@@rowcount/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@rowcount'].v} = ${this.rowcount}`)
    if (/@@error/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@error'].v} = ${this.lastError}`)
    if (/@@trancount/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@trancount'].v} = ${(await this.tran()) ? 1 : 0}`)
    for (const s of sets) await this.engine.query(s)
  }

  /** Runs DuckDB SQL; DuckDB's error becomes SQL Server's (Msg 547, 2627, 515, 8134 where Lab knows it). */
  private async query(sql: string, source: string): Promise<QueryResult> {
    try {
      return await this.engine.query(sql)
    } catch (e) {
      throw toTsqlError(e, source)
    }
  }

  /** `SET VARIABLE v = CAST((expr) AS type)`, in the frame's scope. */
  private async assign(ref: VarRef, expr: string, frame: Frame) {
    const text = `SELECT CAST((${expr}) AS ${ref.t})`
    await this.system(text)
    const [select] = await this.translate(text, frame)
    await this.query(`SET VARIABLE ${ref.v} = (${select})`, text)
  }

  /** The value of a T-SQL expression. */
  private async scalar(expr: string, frame: Frame): Promise<unknown> {
    const text = `SELECT ${expr}`
    await this.system(text)
    const sqls = await this.translate(text, frame)
    const r = await this.query(sqls[sqls.length - 1], text)
    return r.rowCount ? r.get(0, 0) : null
  }

  /** IF / WHILE: true only when the condition is TRUE (NULL is not), as in SQL Server. */
  private async truth(cond: string, frame: Frame): Promise<boolean> {
    const v = await this.scalar(`CASE WHEN ${cond} THEN 1 ELSE 0 END`, frame)
    // As in SQL Server, the test itself is a statement: @@ERROR is 0 after it (IF @@ERROR <> 0 PRINT @@ERROR prints 0).
    this.lastError = 0
    return Number(v) === 1
  }

  /** A statement DuckDB runs: SELECT, INSERT, UPDATE, DELETE, CREATE TABLE, BEGIN TRAN, … */
  private async statement(text: string, frame: Frame) {
    await this.system(text)
    const sqls = await this.translate(text, frame, true)
    const verb = (lex(text)[0]?.up ?? '').replace('WITH', '')
    let last: QueryResult | null = null
    let count: number | null = null
    for (const sql of sqls) {
      for (const piece of splitStatements(sql)) {
        const r = await this.query(piece, text)
        const pieceVerb = lex(piece)[0]?.up ?? ''
        if (r.columns.length === 1 && r.columns[0] === 'Count' && /^(INSERT|UPDATE|DELETE|MERGE)$/.test(pieceVerb)) {
          if (!verb || pieceVerb === verb || verb === 'MERGE') count = Number(r.get(0, 0))
        } else if (r.columns.length && /^(SELECT|WITH|VALUES|FROM|TABLE|SHOW|DESCRIBE|PRAGMA|EXPLAIN|SUMMARIZE)$/.test(pieceVerb)) last = r
      }
    }
    if (/^(CREATE|ALTER|DROP)$/.test(verb)) this.engine.schemaChanged?.()
    if (last) {
      this.results.push(last)
      count = last.rowCount
    }
    this.lastError = 0
    this.rowcount = count ?? 0
    if (count != null && !this.nocount) this.print(ROWS(count))
  }

  /** SELECT @a = x, @b = y FROM …: the last row's values (none: the variables keep theirs), as in SQL Server. */
  private async selectAssign(node: Extract<Node, { k: 'selectAssign' }>, frame: Frame) {
    const refs = node.items.map((it) => this.lookup(it.name, frame))
    const cols = node.items.map((it, i) => `${it.op === '=' ? it.expr : `${it.name} ${it.op[0]} (${it.expr})`} AS __lab_c${i}`)
    const text = `SELECT ${cols.join(', ')}${node.rest ? ` ${node.rest}` : ''}`
    await this.system(text)
    const sqls = await this.translate(text, frame)
    await this.query(`CREATE OR REPLACE TEMP TABLE __lab_select AS SELECT *, row_number() OVER () AS __lab_n FROM (${sqls[sqls.length - 1]}) __lab_q`, text)
    try {
      const n = Number((await this.query('SELECT count(*) FROM __lab_select', text)).get(0, 0))
      if (n) {
        for (const [i, ref] of refs.entries()) {
          const [last] = await this.translate(`SELECT TOP 1 CAST(__lab_c${i} AS ${ref.t}) FROM __lab_select ORDER BY __lab_n DESC`, frame)
          await this.query(`SET VARIABLE ${ref.v} = (${last})`, text)
        }
      }
      this.rowcount = n
      this.lastError = 0
      if (!this.nocount) this.print(ROWS(n))
    } finally {
      await this.engine.query('DROP TABLE IF EXISTS __lab_select').catch(() => undefined)
    }
  }
}

/** RAISERROR's message with its arguments: %d %i %u %s (a width or flags are read and left out), %% is %. */
export function formatRaiserror(msg: string, args: unknown[]): string {
  let k = 0
  return msg.replace(/%(%|[-+ 0#]*\d*(?:\.\d+)?(?:h|l|I64)?([dioxXusc]))/g, (_all, spec: string) => {
    if (spec === '%') return '%'
    const v = args[k++]
    return v == null ? '(null)' : String(v)
  })
}

/** A function's arguments: split at commas outside brackets. */
function splitTopArgs(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let from = 0
  for (const t of lex(text)) {
    if (t.text === '(') depth++
    else if (t.text === ')') depth--
    else if (t.text === ',' && !depth) {
      out.push(text.slice(from, t.start).trim())
      from = t.end
    }
  }
  out.push(text.slice(from).trim())
  return out
}

/**
 * A function body of variables each set from one expression or one SELECT, then RETURN, as CREATE FUNCTION with one
 * RETURN expression (each variable replaced by its scalar subquery), which the translator makes a MACRO; null for any other.
 */
export function singleExpression(r: Routine): string | null {
  if (r.kind !== 'function' || !r.returns || /^table\b/i.test(r.returns.trim())) return null
  let body = r.body
  if (body.length === 1 && body[0].k === 'block') body = body[0].body
  const known = new Map<string, string>()
  const swap = (expr: string) => {
    let out = ''
    let from = 0
    for (const t of lex(expr)) {
      const v = known.get(t.up.toLowerCase())
      if (t.type === 'word' && v != null) {
        out += expr.slice(from, t.start) + v
        from = t.end
      }
    }
    return out + expr.slice(from)
  }
  for (const [i, n] of body.entries()) {
    const lastOne = i === body.length - 1
    if (n.k === 'declare' && !lastOne) {
      for (const v of n.vars) known.set(v.name.toLowerCase(), v.init != null ? `(${swap(v.init)})` : 'NULL')
    } else if (n.k === 'set' && n.op === '=' && known.has(n.name.toLowerCase()) && !lastOne) {
      known.set(n.name.toLowerCase(), `(${swap(n.expr)})`)
    } else if (n.k === 'selectAssign' && n.items.length === 1 && n.items[0].op === '=' && known.has(n.items[0].name.toLowerCase()) && !lastOne) {
      known.set(n.items[0].name.toLowerCase(), `(SELECT ${swap(n.items[0].expr)} ${swap(n.rest)})`)
    } else if (n.k === 'return' && lastOne && n.expr) {
      const ret = swap(n.expr)
      if (/@\w/.test(lex(ret).filter((t) => t.type === 'word').map((t) => t.text).join(' ')) && lex(ret).some((t) => t.type === 'word' && t.text.startsWith('@') && !r.params.some((p) => p.name.toLowerCase() === t.text.toLowerCase())))
        return null
      const params = r.params.map((p) => `${p.name} ${p.type}${p.default != null ? ` = ${p.default}` : ''}`).join(', ')
      return `CREATE FUNCTION ${r.name} (${params}) RETURNS ${r.returns} AS BEGIN RETURN ${ret} END`
    } else return null
  }
  return null
}

/** Splits DuckDB SQL at semicolons outside strings and comments. */
export function splitStatements(sql: string): string[] {
  const out: string[] = []
  let from = 0
  for (const t of lex(sql)) {
    if (t.text === ';') {
      const s = sql.slice(from, t.start).trim()
      if (s) out.push(s)
      from = t.end
    }
  }
  const s = sql.slice(from).trim()
  if (s) out.push(s)
  return out
}

/** DuckDB's error as SQL Server's: its number where Lab knows it, else 50000 with DuckDB's text. */
export function toTsqlError(e: unknown, statement: string): TsqlError {
  if (e instanceof TsqlError) return e
  const raw = String(e instanceof Error ? e.message : e)
  const own = /Msg (\d+): ([^\n]*)/.exec(raw)
  if (own) return new TsqlError(own[2], Number(own[1]))
  const server = sqlServerError(raw, statement)
  const m = server && /^Msg (\d+), Level (\d+): ([\s\S]*)$/.exec(server)
  if (m) return new TsqlError(m[3], Number(m[1]), Number(m[2]))
  return new TsqlError(raw.split('\n')[0].replace(/^[A-Za-z ]+Error: /, ''))
}

const WHERE = 'Practise it in SQL Server (Express or Developer edition, Docker, or the Azure SQL free tier).'
const REFUSED: Record<string, string> = {
  cursor: `Lab does not run cursors (DECLARE … CURSOR, OPEN, FETCH): a set-based query (UPDATE … FROM, a window function) usually does the same here. ${WHERE}`,
  'table variable': `Lab does not run table variables (DECLARE @t TABLE): use a temporary table (CREATE TABLE #t …) instead. ${WHERE}`,
  dynamic: `Lab does not run dynamic SQL (EXEC('…'), sp_executesql): write the statement itself. ${WHERE}`,
  goto: `Lab does not run GOTO and labels: use WHILE, BREAK and IF instead. ${WHERE}`,
  waitfor: `Lab does not run WAITFOR. ${WHERE}`,
  triggers: 'Triggers are not in Lab yet (planned: stage C of the T-SQL interpreter).',
}

/** Runs a T-SQL script with the interpreter. */
export function runTsqlScript(script: string, engine: TsqlEngine): Promise<TsqlRunResult> {
  return new TsqlRunner(engine).run(script)
}
