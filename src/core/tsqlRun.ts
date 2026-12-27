// Procedural T-SQL, stages B2-B5: runs what src/core/tsqlScript.ts read, statement by statement, the way
// SQL Server runs a batch. Every value lives in DuckDB: a variable is a DuckDB variable (SET VARIABLE /
// getvariable), an IF condition or a PRINT is a SELECT, and each statement is T-SQL that the translator
// turns into DuckDB SQL with the variables in scope (src/dialects/translate.py, context.vars). Pure: the
// translator and DuckDB come in through TsqlEngine (src/ui/store.ts in the app, the tests' own in tests/).
import type { TranslatedStatement } from '../dialects/tsql'
import { databaseId, DatabaseError, listDatabases, parseDatabaseOp, runDatabaseOp, searchPathSql, type DatabaseEngine, type DatabaseOp, type DbSession } from './databases'
import { sqlServerError } from './dialect'
import { DEFAULT_SCHEMAS } from '../data/demo'
import { fkCommentSql } from './fkActions'
import { identitySequence } from './identityColumns'
import { identitySyncSql } from './identitySync'
import { lex, parseRoutine, parseScript, routineKey, TsqlSyntaxError, unquote, type Node, type Routine, type TriggerHeader } from './tsqlScript'
import { createdViews, dmlTargets, flatten, parseView, viewFailure, viewRewrite, insertColumns, type ViewCtx, type ViewDef } from './tsqlViews'
import { changedRows, emptyTable, TRACE_FIRINGS, TRACE_ROUNDS, TRACE_ROWS, type LoopTrace, type TraceTable, type TriggerFiring, type TriggerTrace } from './triggerTrace'
import { dmlShape, insertInto, rowsAfterUpdate, rowsBefore, tableKey, type DmlShape, type DmlVerb } from './tsqlTriggers'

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
  /** Write down every round of the WHILE loops of triggers, with the rows each changed (the trigger project's pages) */
  loopRounds?: boolean
  /** A statement changed the tables (CREATE / ALTER / DROP) or the database in use: what the translator was told is out of date */
  schemaChanged?(): void
  /** The database the tab is in; USE changes it, and the translator reads it (src/core/databases.ts) */
  database?: DbSession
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
  /** every trigger firing of the run, in order (src/core/triggerTrace.ts); absent when none fired */
  trace?: TriggerTrace
}

/** A WHILE loop stops after this many rounds (Lab's limit, so a loop that never ends can't hang the page). */
export const WHILE_LIMIT = 5000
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
  /** RAISERROR: never dooms a transaction, and inside a trigger the trigger goes on */
  raised = false
  /** came out of a trigger's body (SQL Server runs triggers with XACT_ABORT ON: the transaction is rolled back) */
  inTrigger = false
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
  /** a trigger's body: what fired it (UPDATE(col) reads it) */
  trig?: { verb: DmlVerb; cols: Set<string> | null }
  /** LOCAL cursors of this batch or routine */
  cursors?: Map<string, Cursor>
  /** the table of the last INSERT in this scope (batch, procedure or trigger), as DuckDB names it: SCOPE_IDENTITY() reads its IDENTITY */
  identityTable?: string
}

/** A cursor: read-only, forward-only, its rows written down when it is opened (STATIC). */
interface Cursor {
  name: string
  /** T-SQL SELECT */
  select: string
  /** the frame it was declared in (its variables are read at OPEN) */
  frame: Frame
  /** temp table of its rows while open, else null */
  table: string | null
  /** row last fetched (0-based; -1 before the first FETCH) */
  pos: number
  rows: number
  columns: string[]
}

/** A trigger as Lab keeps it. */
interface Trig {
  key: string
  name: string
  /** tableKey of its table */
  table: string
  timing: TriggerHeader['timing']
  events: DmlVerb[]
  disabled: boolean
  routine: Routine
}

/** The rows a statement touched, written down for a trigger: temp tables behind `inserted` and `deleted`. */
interface Capture {
  seq: number
  ins: string
  del: string
  /** rows affected */
  n: number
  verb: DmlVerb
  /** UPDATE: the columns its SET names (UPDATE(col)); null otherwise */
  cols: Set<string> | null
}

interface Acc {
  last: QueryResult | null
  count: number | null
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
/**
 * Columns added after the table (stage C: a trigger's table, and ENABLE / DISABLE). Added only when missing: DuckDB's
 * ADD COLUMN IF NOT EXISTS … DEFAULT writes the default over a column that is already there, which switched every
 * disabled trigger back on.
 */
const ROUTINES_COLUMNS: [name: string, definition: string][] = [
  ['parent', 'parent VARCHAR'],
  ['disabled', 'disabled BOOLEAN DEFAULT false'],
]

const SYS: Record<string, VarRef> = {
  '@@rowcount': { v: '__lab_sys_rowcount', t: 'int' },
  '@@error': { v: '__lab_sys_error', t: 'int' },
  '@@trancount': { v: '__lab_sys_trancount', t: 'int' },
  '@@fetch_status': { v: '__lab_sys_fetch_status', t: 'int' },
}

const TRIGGER_ROLLBACK = 'The transaction ended in the trigger. The batch has been aborted.'
const TRIGGER_DOOMED = 'An error was raised during trigger execution. The batch has been aborted and the user transaction, if any, has been rolled back.'
const FK_IN_TRANSACTION = /still referenced by a foreign key/i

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
  // ---- triggers (stage C) ----
  private trigs: Trig[] | null = null
  /** ALTER DATABASE … SET RECURSIVE_TRIGGERS of the database in use (null: not read yet) */
  private recursive: boolean | null = null
  /** trigger bodies running now */
  private firing = 0
  /** keys of the triggers running, innermost last (RECURSIVE_TRIGGERS OFF: a trigger does not fire itself) */
  private trigStack: string[] = []
  /** 'table|VERB' of the INSTEAD OF triggers running: their own statement on the table runs as it is */
  private insteadActive = new Set<string>()
  /** captures behind `inserted` / `deleted` now, innermost last */
  private capStack: Capture[] = []
  private capSeq = 0
  /** ROLLBACK ran in the trigger running now */
  private trigRolledBack = false
  /** the trigger trace: firings kept (at most TRACE_FIRINGS), firings in all, and the top-level statement being run */
  private traceFirings: TriggerFiring[] = []
  private traceTotal = 0
  /** the firing whose body runs now, when its loops are written down */
  private loopsOf: TriggerFiring | null = null
  private stmtNo = 0
  /** Lab opened a transaction around a statement and its triggers */
  private wrapping = false
  /** DuckDB refused a parent's DELETE inside that transaction (it still sees the children deleted before) */
  private fkLimit = false
  private said = new Set<string>()
  private columnsCache = new Map<string, { name: string; type: string }[]>()
  /** the views of the database (key → DuckDB definition), read once per run and after each CREATE / ALTER / DROP */
  private viewsRead: Map<string, { name: string; sql: string }> | null = null
  // ---- cursors ----
  private cursors = new Map<string, Cursor>()
  private cursorSeq = 0
  private cursorTables = new Set<string>()
  private fetchStatus = -1
  /** the table of the last INSERT in any scope (a trigger's too): @@IDENTITY reads its IDENTITY */
  private identityTable: string | undefined
  /** IDENTITY sequences to move past ids a script gave itself, run at the end (as runSql does after a script) */
  private identitySync: string[] = []
  // ---- databases ----
  private session: DbSession
  /** lower case → name, of the databases there are */
  private databases: Map<string, string> | null = null

  constructor(private engine: TsqlEngine) {
    this.session = engine.database ?? { current: null }
  }

  /** A name as lab_sys.routines keys it, in the database in use. */
  private routineKey(name: string): string {
    return routineKey(name, this.session.current)
  }

  private tableKey(name: string): string {
    return tableKey(name, this.session.current, this.homes ?? undefined)
  }

  /** Bare names that DuckDB finds in demo or exam (main has none of that name); read again after CREATE / DROP. */
  private homes: Map<string, string> | null = null

  private async loadHomes() {
    if (this.homes) return
    const homes = new Map<string, string>()
    try {
      const r = await this.engine.query(
        "SELECT lower(schema_name), lower(table_name) FROM duckdb_tables() WHERE NOT temporary AND database_name = current_database() AND lower(schema_name) IN ('main', 'demo', 'exam') " +
          "UNION ALL SELECT lower(schema_name), lower(view_name) FROM duckdb_views() WHERE NOT internal AND NOT temporary AND database_name = current_database() AND lower(schema_name) IN ('main', 'demo', 'exam')",
      )
      const rows = Array.from({ length: r.rowCount }, (_, i) => [String(r.get(i, 0)), String(r.get(i, 1))])
      const rank = (s: string) => DEFAULT_SCHEMAS.indexOf(s as (typeof DEFAULT_SCHEMAS)[number])
      for (const [schema, name] of rows.sort((a, b) => rank(b[0]) - rank(a[0]))) homes.set(name, schema)
    } catch {
      /* no catalog: bare names stay as they are */
    }
    this.homes = homes
  }

  private databaseEngine(): DatabaseEngine {
    return {
      rows: async (sql) => {
        const r = await this.engine.query(sql)
        return Array.from({ length: r.rowCount }, (_, i) => r.columns.map((_, c) => r.get(i, c)))
      },
      inTransaction: () => this.tran(),
    }
  }

  private async databaseNames(): Promise<Map<string, string>> {
    this.databases ??= new Map((await listDatabases(this.databaseEngine())).map((d) => [d.name.toLowerCase(), d.name]))
    return this.databases
  }

  /** What was read in one database means nothing in another. */
  private databaseMoved() {
    this.cache.clear()
    this.columnsCache.clear()
    this.viewsRead = null
    this.homes = null
    this.functions = null
    this.trigs = null
    this.recursive = null
    this.databases = null
    this.engine.schemaChanged?.()
  }

  /** CREATE DATABASE / DROP DATABASE / USE. */
  private async databaseStatement(op: DatabaseOp) {
    try {
      const note = await runDatabaseOp(op, this.session, this.databaseEngine())
      if (note) this.print(note)
    } catch (e) {
      // USE of a database that is not there ends the batch, as in SQL Server: what follows was meant for it.
      if (e instanceof DatabaseError) throw new TsqlError(e.message, e.number, e.level, e.state, 0, null, op.op === 'use')
      throw toTsqlError(e, '')
    } finally {
      this.databaseMoved()
    }
  }

  private async enter(database: string | null) {
    this.session.current = database
    await this.engine.query(searchPathSql(database))
    this.databaseMoved()
  }

  /** Runs a procedure, function or trigger in the database it was made in: its names are that database's. */
  private async inDatabaseOf<T>(key: string, run: () => Promise<T>): Promise<T> {
    const before = this.session.current
    const dot = key.indexOf('.')
    const home = dot < 0 ? null : ((await this.databaseNames()).get(key.slice(0, dot)) ?? before)
    if ((home?.toLowerCase() ?? null) === (before?.toLowerCase() ?? null)) return run()
    await this.enter(home)
    try {
      return await run()
    } finally {
      await this.enter(before).catch(() => undefined)
    }
  }

  async run(script: string): Promise<TsqlRunResult> {
    try {
      if (this.session.current) await this.engine.query(searchPathSql(this.session.current))
      return await this.runBatches(script)
    } finally {
      // Cursors end with the Run (SSMS keeps a GLOBAL one open in the session; Lab has no session between Runs).
      for (const t of this.cursorTables) await this.engine.query(`DROP TABLE IF EXISTS ${t}`).catch(() => undefined)
      for (const sql of this.identitySync) await this.engine.query(sql).catch(() => undefined)
    }
  }

  private async runBatches(script: string): Promise<TsqlRunResult> {
    let stoppedBy: string | undefined
    let batches
    try {
      batches = parseScript(script)
    } catch (e) {
      if (!(e instanceof TsqlSyntaxError)) throw e
      // SQL Server compiles a batch before running it: a syntax error runs none of it. Lab reads the whole script first.
      this.error(new TsqlError(e.message, e.number, 15, 1, e.line))
      return this.result()
    }
    for (const batch of batches) {
      for (let n = 0; n < batch.times; n++) {
        const frame: Frame = { depth: 0, vars: new Map(), routine: null }
        // SQL Server compiles the batch first: a PRINT with a subquery stops all of it before anything runs.
        const bad = printSubquery(batch.body)
        if (bad) {
          this.error(new TsqlError('Subqueries are not allowed in this context. Only scalar expressions are allowed.', 1046, 15, 1, bad.line, bad.routine))
          continue
        }
        try {
          for (const nd of batch.body) {
            this.stmtNo++
            await this.node(nd, frame)
          }
          await this.dropLocalCursors(frame)
        } catch (e) {
          await this.dropLocalCursors(frame)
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
    const trace = this.traceTotal ? { trace: { firings: this.traceFirings, cut: this.traceTotal > this.traceFirings.length, total: this.traceTotal } } : {}
    return { messages: this.messages, results: this.results, errors: this.errors, ...(stoppedBy ? { stoppedBy } : {}), ...trace }
  }

  private transactionStop() {
    const text = 'Lab stopped here: DuckDB aborts a transaction at its first error, so nothing after it could run (SQL Server, without SET XACT_ABORT ON, would go on). ROLLBACK ends the transaction.'
    this.messages.push({ kind: 'error', text })
    return text
  }

  private error(e: TsqlError) {
    this.errors++
    this.messages.push({ kind: 'error', text: `Msg ${e.number}, Level ${e.level}, State ${e.state}${e.procedure ? `, Procedure ${bareName(e.procedure)}` : ''}, Line ${e.line}\n${e.message}` })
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
      if (this.firing && !this.inTry) {
        // In a trigger: RAISERROR is a message and the trigger goes on; any other error ends it (and undoes its statement).
        if (!e.raised) throw e
        this.lastError = e.number
        this.rowcount = 0
        this.error(e)
        return
      }
      // RAISERROR never touches DuckDB: the transaction is still good.
      if (inTran && !e.raised) this.aborted = true
      if (this.inTry) {
        this.lastError = e.number
        throw e
      }
      if (e.abortsBatch) throw e
      if (inTran && !e.raised) {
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
        // only the outer loop of a trigger is written down
        const firing = this.loopsOf
        this.loopsOf = null
        const loop: LoopTrace | null = firing ? { condition: node.cond.trim(), rounds: [], total: 0, ended: 'stopped' } : null
        if (firing && loop) (firing.loops ??= []).push(loop)
        let rows = loop ? await this.tableRows() : null
        try {
        while (await this.truth(node.cond, frame)) {
          if (++rounds > WHILE_LIMIT)
            throw new Halt(`Lab stopped the WHILE loop of line ${node.line} after ${WHILE_LIMIT.toLocaleString('en')} rounds: its limit, so a loop that never ends cannot hang the page (SQL Server has no such limit). Check that the loop changes what its condition tests.`)
          if (this.engine.stopped()) throw new Halt('Stopped: the script was cancelled before it finished.')
          let leave = false
          try {
            await this.node(node.body, frame)
          } catch (s) {
            if (s instanceof Signal && s.kind === 'break') leave = true
            else if (!(s instanceof Signal && s.kind === 'continue')) throw s
          }
          if (loop && rows) {
            loop.total++
            if (loop.rounds.length < TRACE_ROUNDS) {
              const now = await this.tableRows()
              loop.rounds.push(changedRows(rows, now))
              rows = now
            }
          }
          if (leave) {
            if (loop) loop.ended = 'break'
            return
          }
        }
        if (loop) loop.ended = 'condition'
        return
        } finally {
          this.loopsOf = firing
        }
      }
      case 'break':
      case 'continue':
        throw new Signal(node.k)
      case 'return':
        if (node.expr && !frame.returnVar) throw new TsqlError('The RETURN statement with a return value cannot be used in this context.', 178, 15, 1, 0, null, true)
        if (node.expr && frame.returnVar) await this.assign(frame.returnVar, node.expr, frame)
        throw new Signal('return')
      case 'sql':
        if (this.firing && /^\s*rollback\b/i.test(node.text)) this.trigRolledBack = true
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
      case 'triggerState':
        return this.triggerState(node)
      case 'dbcc':
        return this.dbcc(node.text, frame)
      case 'cursor':
        return this.declareCursor(node, frame)
      case 'cursorOp':
        return this.cursorOp(node, frame)
      case 'fetch':
        return this.fetch(node, frame)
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
    return (await this.translateFull(text, frame, rows)).filter((s) => s.target).map((s) => s.target!)
  }

  private async translateFull(text: string, frame: Frame, rows = false): Promise<TranslatedStatement[]> {
    // A PowerDesigner drop guard (`if exists (select 1 from sysobjects … object_id('T') …) drop …`, see the parser)
    // goes to the translator whole: its OBJECT_ID is part of the shape the translator knows, not a call to run.
    if (!/^\s*if\s+exists\b/i.test(text)) text = identityCalls(await this.calls(text, frame, rows), frame.identityTable, this.identityTable)
    text = await this.sysDatabases(text)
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
    return st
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
      // In a trigger SQL Server dooms the transaction too (XACT_ABORT ON): nothing to explain there.
      if (!this.firing)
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
    const e = new TsqlError(text, 50000, Math.min(level, 18), Number(state) || 1)
    e.raised = true
    throw e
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
      if (i === j && tokens[i].up === 'UPDATE' && frame.trig) {
        // UPDATE(col) in a trigger: true for an INSERT, for an UPDATE whose SET names the column; false for a DELETE.
        const col = unquote(lex(inner).filter((t) => t.text !== '.').pop()?.text ?? '').toLowerCase()
        const t = frame.trig
        value = t.verb === 'INSERT' || (t.verb === 'UPDATE' && !!t.cols?.has(col)) ? '(1 = 1)' : '(1 = 0)'
      } else if (i === j && /^(ERROR_(MESSAGE|NUMBER|SEVERITY|STATE|LINE|PROCEDURE)|XACT_STATE)$/.test(tokens[i].up) && !inner.trim()) {
        value = await this.errorFunction(tokens[i].up)
      } else if (i === j && tokens[i].up === 'DB_ID') {
        const wanted = inner.trim() ? String((await this.scalar(inner, frame)) ?? '') : null
        const id = await databaseId(this.databaseEngine(), wanted, this.session)
        value = id == null ? 'CAST(NULL AS int)' : String(id)
      } else if (i === j && tokens[i].up === 'TRIGGER_NESTLEVEL') {
        // The triggers running now, all of them (the optional object id and parameters of SQL Server's function are not read).
        value = String(this.trigStack.length)
      } else if (i === j && tokens[i].up === 'DB_NAME' && !inner.trim()) {
        value = `N${sqlString(this.session.current ?? 'master')}`
      } else if (tokens[i].up === 'OBJECT_ID' && i === j) {
        const m = /^\s*N?'([^']*)'/.exec(inner)
        if (m) value = (await this.objectExists(m[1])) ? '1' : 'NULL'
      } else if (i < j || !/^(CAST|CONVERT|COUNT|SUM|AVG|MIN|MAX|COALESCE|ISNULL|LEFT|RIGHT|LEN|ROUND|ABS|UPPER|LOWER|SUBSTRING|DATEADD|DATEDIFF|GETDATE|YEAR|MONTH|DAY|EXISTS|IIF|NULLIF|CHARINDEX|REPLACE|LTRIM|RTRIM|TRIM|CONCAT|FORMAT|STR|ROW_NUMBER|RANK|DENSE_RANK|OVER|IN|VALUES|EXP|POWER|SQRT|FLOOR|CEILING|SIGN|DATEPART|DATENAME|EOMONTH|SCOPE_IDENTITY|IDENT_CURRENT|NEWID|RAND|CHOOSE|TRY_CAST|TRY_CONVERT|STRING_AGG|ERROR_MESSAGE|ERROR_NUMBER|ERROR_LINE|ERROR_SEVERITY|ERROR_STATE|ERROR_PROCEDURE|XACT_STATE)$/.test(tokens[i].up)) {
        const key = this.routineKey(name)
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
    const key = this.routineKey(name)
    if (await this.stored(key)) return true
    const short = key.split('.').pop()!
    // In a database only its own objects count; outside one, none of any database's.
    const databases = await this.databaseNames()
    const prefix = key.includes('.') ? key.split('.')[0] : ''
    const where = databases.has(prefix) ? ` AND lower(schema_name) = ${sqlString(prefix)}` : databases.size ? ` AND lower(schema_name) NOT IN (${[...databases.keys()].map(sqlString).join(', ')})` : ''
    const r = await this.engine.query(`SELECT count(*) FROM duckdb_tables() WHERE lower(table_name) = ${sqlString(short)}${where} UNION ALL SELECT count(*) FROM duckdb_views() WHERE NOT internal AND lower(view_name) = ${sqlString(short)}${where}`)
    return Number(r.get(0, 0)) + Number(r.rowCount > 1 ? r.get(1, 0) : 0) > 0
  }

  // ---- Procedures and functions (stage B4) ----

  private async ensureStore() {
    if (this.storeReady) return
    for (const sql of ROUTINES_DDL) await this.engine.query(sql)
    const [schema, table] = ROUTINES_TABLE.split('.')
    const r = await this.engine.query(`SELECT column_name FROM duckdb_columns() WHERE schema_name = ${sqlString(schema)} AND table_name = ${sqlString(table)}`)
    const have = new Set(Array.from({ length: r.rowCount }, (_, i) => String(r.get(i, 0))))
    for (const [name, definition] of ROUTINES_COLUMNS) if (!have.has(name)) await this.engine.query(`ALTER TABLE ${ROUTINES_TABLE} ADD COLUMN IF NOT EXISTS ${definition}`)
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
    if (node.kind === 'trigger') return this.createTrigger(node)
    const r = this.routine(node.text)
    const key = this.routineKey(node.name)
    const shown = node.name
    await this.ensureStore()
    const old = await this.stored(key)
    if (old && !node.alter && !node.orAlter) throw new TsqlError(`There is already an object named '${bareName(shown)}' in the database.`, 2714, 16, 3, 0, null, true)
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
      // Named with its database: the DROP may run from another, where the same name is another function's.
      const made = m[1].trim()
      const home = this.session.current && !made.includes('.') ? `"${this.session.current.replace(/"/g, '""')}".` : ''
      return `DROP MACRO ${/\bAS\s+TABLE\b/i.test(target) ? 'TABLE ' : ''}IF EXISTS ${home}${made}`
    }
    return ''
  }

  private async drop(node: Extract<Node, { k: 'drop' }>) {
    for (const name of node.names) {
      const key = this.routineKey(name)
      const old = await this.stored(key)
      if (!old || old.kind !== node.kind) {
        if (node.ifExists) continue
        throw new TsqlError(`Cannot drop the ${node.kind} '${name}', because it does not exist or you do not have permission.`, 3701, 11, 5)
      }
      if (old.undo) await this.engine.query(old.undo).catch(() => undefined)
      await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(key)}`)
    }
    this.functions = null
    this.trigs = null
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
      await this.dropLocalCursors(frame)
    }
  }

  /** EXEC [@rc =] proc args: positional or named, OUTPUT back into the caller's variables. */
  private async execProc(node: Extract<Node, { k: 'exec' }>, caller: Frame) {
    const key = this.routineKey(node.name)
    const bare = routineKey(node.name)
    if (bare === 'sp_settriggerorder') {
      this.print("Note: Lab fires a table's triggers in the order they were made (CREATE OR ALTER makes one the last); sp_settriggerorder changes nothing here.")
      return
    }
    const s = await this.stored(key)
    if (!s || s.kind !== 'procedure') {
      if (s?.kind === 'function') throw new TsqlError(`${node.name} is a function: call it in an expression (SELECT ${node.name}(…)), not with EXEC.`, 2812, 16, 62)
      const system = /^(sp_|xp_)/i.test(bare)
      throw new TsqlError(`Could not find stored procedure '${node.name}'.${system ? " Lab has no SQL Server system procedures (sp_help, sp_rename, …): the tree on the left shows tables and columns, and Lab's own procedures are the ones a script made." : ''}`, 2812, 16, 62)
    }
    const r = this.routine(s.definition)
    const frame = await this.bind(r, node.name, node.args, caller)
    const ret: VarRef = { v: `__lab_v${frame.depth}___return`, t: 'int' }
    frame.returnVar = ret
    frame.vars.set('@__lab_return', ret)
    await this.engine.query(`SET VARIABLE ${ret.v} = 0`)
    await this.inDatabaseOf(key, () => this.call(r, frame))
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
    await this.inDatabaseOf(key, () => this.call(r, frame))
    const slot = `@__lab_f${k}`
    const out: VarRef = { v: `__lab_v${caller.depth}___f${k}`, t: r.returns }
    caller.vars.set(slot, out)
    frame.vars.set('@__lab_return', ret)
    await this.assign(out, '@__lab_return', frame)
    return slot
  }

  /** Sets the system variables a statement reads (only those it names: most statements need none). */
  private async system(text: string) {
    if (!/@@(rowcount|error|trancount|fetch_status)/i.test(text)) return
    const sets: string[] = []
    if (/@@rowcount/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@rowcount'].v} = ${this.rowcount}`)
    if (/@@error/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@error'].v} = ${this.lastError}`)
    if (/@@trancount/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@trancount'].v} = ${(await this.tran()) ? 1 : 0}`)
    if (/@@fetch_status/i.test(text)) sets.push(`SET VARIABLE ${SYS['@@fetch_status'].v} = ${this.fetchStatus}`)
    for (const s of sets) await this.engine.query(s)
  }

  /** Runs DuckDB SQL; DuckDB's error becomes SQL Server's (Msg 547, 2627, 515, 8134 where Lab knows it). */
  private async query(sql: string, source: string): Promise<QueryResult> {
    try {
      return await this.engine.query(sql)
    } catch (e) {
      if (this.wrapping && FK_IN_TRANSACTION.test(String(e instanceof Error ? e.message : e))) this.fkLimit = true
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
    if (/^\s*ALTER\s+DATABASE\b/i.test(text)) return this.alterDatabase(text)
    if (/\bWHERE\s+CURRENT\s+OF\b/i.test(text)) throw new TsqlError(REFUSED['updatable cursor'], 50000, 16, 1, 0, null, true)
    // The translator sees one statement at a time here, so it cannot follow the INSERT before a SCOPE_IDENTITY(): the
    // interpreter keeps the INSERT's table, for its scope (SCOPE_IDENTITY) and for any (@@IDENTITY, set before the
    // statement runs, so that an INSERT its trigger makes comes after it). A failed INSERT counts too: SQL Server would
    // keep the earlier value, a corner Lab skips.
    await this.loadHomes()
    const target = /^\s*INSERT\b/i.test(text) ? dmlShape((await this.translate(text, frame, true).catch(() => [] as string[]))[0] ?? '', this.session.current, this.homes ?? undefined) : null
    if (target?.verb === 'INSERT') this.identityTable = target.target
    try {
      await this.statementOnly(text, frame)
    } finally {
      if (target?.verb === 'INSERT') frame.identityTable = target.target
    }
  }

  private async statementOnly(text: string, frame: Frame) {
    await this.system(text)
    const translated = await this.translateFull(text, frame, true)
    const words = lex(text)
    const verb = (words[0]?.up ?? '').replace('WITH', '')
    const pieces = await this.throughViews(translated.flatMap((s) => (s.target ? splitStatements(s.target) : [])), text)
    const acc: Acc = { last: null, count: null }
    const trigs = /^(INSERT|UPDATE|DELETE)$/.test(verb) ? (await this.triggerList()).filter((t) => !t.disabled) : []
    const fires = trigs.length > 0 && pieces.some((p) => {
      const s = dmlShape(p, this.session.current, this.homes ?? undefined)
      return !!s && trigs.some((t) => t.table === s.key && t.events.includes(s.verb))
    })
    if (fires) await this.withTriggers(verb, pieces, text, frame, acc, trigs)
    else for (const piece of pieces) await this.runPiece(piece, text, verb, acc)
    // What runSql does after a script, for each statement here: ON DELETE actions kept with the table, IDENTITY moved on.
    for (const st of translated) {
      for (const sql of fkCommentSql([st])) await this.engine.query(sql).catch(() => undefined)
      this.identitySync.push(...identitySyncSql([st]))
    }
    if (/^(CREATE|ALTER|DROP)$/.test(verb)) {
      this.engine.schemaChanged?.()
      // An INSERT translated before may name other columns now.
      this.cache.clear()
      this.columnsCache.clear()
      this.viewsRead = null
      // Before the homes are read again: DROP TABLE loans is still exam.loans here.
      if ((words[1]?.up === 'TABLE' || words[1]?.up === 'VIEW') && verb !== 'ALTER') await this.forgetTriggersOf(words, verb)
      this.homes = null
    }
    if (acc.last) {
      this.results.push(acc.last)
      acc.count = acc.last.rowCount
    }
    this.lastError = 0
    this.rowcount = acc.count ?? 0
    if (acc.count != null && !this.nocount) this.print(ROWS(acc.count))
  }



  // ---- ALTER DATABASE … SET RECURSIVE_TRIGGERS, sys.databases ----

  /** The key of a database option in lab_sys.routines: it goes with the database, and Restore / DROP DATABASE clean it up. */
  private optionKey(database: string | null, option: string): string {
    return `${database ? `${database.toLowerCase()}.` : ''}option.${option}`
  }

  /** RECURSIVE_TRIGGERS of the database in use: OFF unless ALTER DATABASE turned it ON (SQL Server's default is OFF). */
  private async recursiveOn(): Promise<boolean> {
    if (this.recursive != null) return this.recursive
    let on = false
    try {
      const r = await this.engine.query(`SELECT definition FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(this.optionKey(this.session.current, 'recursive_triggers'))} AND kind = 'option'`)
      on = r.rowCount > 0 && String(r.get(0, 0)) === 'ON'
    } catch {
      /* no routines table yet: OFF */
    }
    this.recursive = on
    return on
  }

  /**
   * ALTER DATABASE {name | CURRENT} SET RECURSIVE_TRIGGERS {ON | OFF}: whether a trigger that changes its own table fires
   * itself again (default OFF; indirect recursion, A to B to A, always runs). Other SET options are read and left out, with a note.
   */
  private async alterDatabase(text: string) {
    const t = lex(text)
    const name = t[2] && (t[2].type === 'word' || t[2].type === 'name') ? unquote(t[2].text) : ''
    const option = t[3]?.up === 'SET' ? (t[4]?.up ?? '') : ''
    const value = t[5]?.up ?? ''
    const listed = await listDatabases(this.databaseEngine())
    const own = name.toUpperCase() === 'CURRENT' || !!this.session.current && name.toLowerCase() === this.session.current.toLowerCase()
    const known = own || listed.some((d) => d.name.toLowerCase() === name.toLowerCase())
    if (!known && (this.session.current || ['MASTER', 'TEMPDB', 'MODEL', 'MSDB'].includes(name.toUpperCase()))) {
      throw new TsqlError(`User does not have permission to alter database '${name}', the database does not exist, or the database is not in a state that allows access checks.`, 5011, 14, 1, 0, null, true)
    }
    if (option !== 'RECURSIVE_TRIGGERS' || !['ON', 'OFF'].includes(value)) {
      this.print(`Note: Lab has no use for ALTER DATABASE … ${t.slice(3, 6).map((x) => x.text).join(' ')}; only SET RECURSIVE_TRIGGERS { ON | OFF } changes how it runs, so this statement did nothing.`)
      return
    }
    if (!known && !this.said.has('one-db')) {
      this.said.add('one-db')
      this.print(`Note: Lab has one database unless a script makes more, so ALTER DATABASE ${name} SET RECURSIVE_TRIGGERS applies to the one you are in.`)
    }
    // The option belongs to the database named (the one in use, for CURRENT and for a name Lab does not know).
    const database = known && !own ? (listed.find((d) => d.name.toLowerCase() === name.toLowerCase())?.name ?? null) : this.session.current
    await this.ensureStore()
    const key = this.optionKey(database, 'recursive_triggers')
    await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(key)}`)
    await this.engine.query(`INSERT INTO ${ROUTINES_TABLE} (key, kind, name, definition, undo) VALUES (${sqlString(key)}, 'option', 'recursive_triggers', ${sqlString(value)}, '')`)
    if ((database ?? '').toLowerCase() === (this.session.current ?? '').toLowerCase()) this.recursive = value === 'ON'
    if (!known && !this.session.current && name) {
      // The name a lesson script uses for the database (any name): sys.databases lists it, with the option of the one database
      const alias = this.optionKey(null, `alias.${name.toLowerCase()}`)
      await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(alias)}`)
      await this.engine.query(`INSERT INTO ${ROUTINES_TABLE} (key, kind, name, definition, undo) VALUES (${sqlString(alias)}, 'option', 'alias', ${sqlString(name)}, '')`)
    }
    this.rowcount = 0
  }

  /** `sys.databases` in a statement: a temporary view of the databases (name, database_id, state_desc, is_recursive_triggers_on). */
  private async sysDatabases(text: string): Promise<string> {
    if (!/\bsys\s*\.\s*databases\b/i.test(text)) return text
    const t = lex(text)
    let out = ''
    let from = 0
    let found = false
    for (let i = 0; i + 2 < t.length; i++) {
      if (t[i].up !== 'SYS' || t[i + 1].text !== '.' || t[i + 2].up !== 'DATABASES' || (i > 0 && t[i - 1].text === '.')) continue
      out += `${text.slice(from, t[i].start)}__lab_sys_databases`
      from = t[i + 2].end
      i += 2
      found = true
    }
    if (!found) return text
    const flag = async (db: string | null) => {
      try {
        const r = await this.engine.query(`SELECT definition FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(this.optionKey(db, 'recursive_triggers'))} AND kind = 'option'`)
        return r.rowCount > 0 && String(r.get(0, 0)) === 'ON' ? 1 : 0
      } catch {
        return 0
      }
    }
    const rows: [string, number, number][] = [['master', 1, await flag(null)], ['tempdb', 2, 0], ['model', 3, 0], ['msdb', 4, 0]]
    for (const d of await listDatabases(this.databaseEngine())) rows.push([d.name, d.id, await flag(d.name)])
    try {
      // names ALTER DATABASE was given in master that Lab does not have: shown as the one database
      const named = await this.engine.query(`SELECT definition FROM ${ROUTINES_TABLE} WHERE key LIKE 'option.alias.%' AND kind = 'option' ORDER BY key`)
      for (let k = 0; k < named.rowCount; k++) {
        const alias = String(named.get(k, 0))
        if (!rows.some(([n]) => n.toLowerCase() === alias.toLowerCase())) rows.push([alias, 5 + rows.length, await flag(null)])
      }
    } catch {
      /* no routines table yet */
    }
    const values = rows.map(([n, id, f]) => `(${sqlString(n)}, ${id}, 'ONLINE', ${f})`).join(', ')
    await this.engine.query(`CREATE OR REPLACE TEMP VIEW __lab_sys_databases AS SELECT * FROM (VALUES ${values}) AS v(name, database_id, state_desc, is_recursive_triggers_on)`)
    return out + text.slice(from)
  }

  // ---- DML through views ----

  /** The views of the database by key ('v_it', 'sales.v_it'). */
  private async viewMap(): Promise<Map<string, { name: string; sql: string }>> {
    if (this.viewsRead) return this.viewsRead
    const out = new Map<string, { name: string; sql: string }>()
    try {
      const r = await this.engine.query('SELECT schema_name, view_name, sql FROM duckdb_views() WHERE NOT internal AND NOT temporary')
      for (let i = 0; i < r.rowCount; i++) out.set(tableKey(`"${String(r.get(i, 0))}"."${String(r.get(i, 1))}"`, this.session.current), { name: String(r.get(i, 1)), sql: String(r.get(i, 2)) })
    } catch {
      /* no catalog: no views */
    }
    this.viewsRead = out
    return out
  }

  /** The view as typed in the T-SQL statement ('dbo.v_calc' stays 'dbo.v_calc'): SQL Server's messages quote it so. */
  private typedName(text: string, verb: string, fallback: string): string {
    const t = lex(text)
    let i = t.findIndex((x) => x.up === verb)
    if (i < 0) return fallback
    i++
    if (t[i]?.up === 'INTO' || t[i]?.up === 'FROM') i++
    const parts: string[] = []
    while (t[i] && (t[i].type === 'word' || t[i].type === 'name')) {
      parts.push(unquote(t[i].text))
      if (t[i + 1]?.text !== '.') break
      i += 2
    }
    return parts.length ? parts.join('.') : fallback
  }

  /**
   * INSERT / UPDATE / DELETE on a view become the same statement on its base table (SQL Server's updatable views), or
   * SQL Server's error when the view does not allow it. A view with an INSTEAD OF trigger for the verb is left alone:
   * the trigger runs in the statement's place.
   */
  private async throughViews(pieces: string[], text: string): Promise<string[]> {
    if (!pieces.some((p) => /^\s*(INSERT|UPDATE|DELETE)\b/i.test(p))) return pieces
    const views = await this.viewMap()
    if (!views.size) return pieces
    const out: string[] = []
    for (const piece of pieces) {
      const s = dmlShape(piece, this.session.current, this.homes ?? undefined)
      const view = s ? views.get(s.key) : undefined
      if (!s || !view) {
        out.push(piece)
        continue
      }
      const instead = (await this.triggerList()).some((t) => !t.disabled && t.timing === 'instead' && t.table === s.key && t.events.includes(s.verb) && !this.insteadActive.has(`${s.key}|${s.verb}`))
      if (instead) {
        out.push(piece)
        continue
      }
      const defs = new Map<string, ViewDef>()
      const cols = new Map<string, string[]>()
      const load = async (name: string, depth: number): Promise<void> => {
        if (cols.has(name) || depth > 32) return
        const v = views.get(this.tableKey(name))
        if (v) {
          const d = parseView(v.sql)
          defs.set(name, d)
          if (d.from) await load(d.from.name, depth + 1)
        }
        cols.set(name, (await this.columnsOf(name).catch(() => [])).map((c) => c.name))
      }
      await load(s.target, 0)
      const ctx: ViewCtx = { def: (n) => defs.get(n), columns: (n) => cols.get(n) ?? [] }
      const flat = flatten(s.target, ctx)
      const shown = this.typedName(text, s.verb, view.name)
      let touched: string[] = []
      if (s.verb === 'UPDATE') touched = s.sets.map((x) => x.column)
      else if (s.verb === 'INSERT') touched = insertColumns(piece, s, flat.names)?.columns ?? []
      const bad = viewFailure(s.verb, shown, flat, touched)
      if (bad) throw new TsqlError(bad.message, bad.number, 16, 1, 0, null, true)
      let aim = flat
      if (s.verb === 'UPDATE' && flat.join && flat.narrow) {
        const n = flat.narrow(touched)
        if ('inline' in n) aim = n
      }
      const rewritten = viewRewrite(piece, s, aim, s.target)
      if (!rewritten) throw new TsqlError(`Lab cannot change data through the view '${shown}' with this statement. Change the base table, or make an INSTEAD OF trigger.`, 50000, 16, 1, 0, null, true)
      out.push(rewritten)
    }
    return out
  }

  /** One DuckDB statement of a T-SQL one; the row count and the result set it gives are kept in `acc`. */
  private async runPiece(piece: string, text: string, verb: string, acc: Acc) {
    const database = parseDatabaseOp(piece)
    if (database) return this.databaseStatement(database)
    const r = await this.query(piece, text)
    const pieceVerb = lex(piece)[0]?.up ?? ''
    if (r.columns.length === 1 && r.columns[0] === 'Count' && /^(INSERT|UPDATE|DELETE|MERGE)$/.test(pieceVerb)) {
      if (!verb || pieceVerb === verb || verb === 'MERGE') acc.count = Number(r.get(0, 0))
    } else if (r.columns.length && /^(SELECT|WITH|VALUES|FROM|TABLE|SHOW|DESCRIBE|PRAGMA|EXPLAIN|SUMMARIZE)$/.test(pieceVerb)) acc.last = r
  }

  // ---- DBCC CHECKIDENT ----

  /**
   * DBCC CHECKIDENT ('t' [, NORESEED | RESEED [, n]]) [WITH NO_INFOMSGS], with SQL Server's messages. RESEED n: the next
   * row gets n + 1, or n in a table that never had a row. DuckDB cannot restart a sequence, so the column gets a new one.
   */
  private async dbcc(text: string, frame: Frame) {
    const command = readCheckident(text)
    const t = await this.identityColumn(command.table)
    const q = (sql: string) => this.query(sql, text)
    const last = (await q(`SELECT last_value FROM duckdb_sequences() WHERE lower(schema_name) = ${sqlString(t.schema.toLowerCase())} AND lower(sequence_name) = ${sqlString(t.sequence.toLowerCase())}`))
    const given = last.rowCount && last.get(0, 0) != null ? Number(last.get(0, 0)) : null
    const stats = await q(`SELECT CAST(max(${t.column}) AS BIGINT), count(*) FROM ${t.table}`)
    const top = stats.get(0, 0) == null ? null : Number(stats.get(0, 0))
    // An id written into the column by hand moves SQL Server's current identity too.
    const current = top != null && (given == null || top > given) ? top : given
    const shown = (v: number | null) => `'${v ?? 'NULL'}'`
    if (command.value != null) {
      const n = Number(await this.scalar(command.value, frame))
      if (!Number.isSafeInteger(n)) throw new TsqlError(`DBCC CHECKIDENT: the new identity value must be a whole number, not ${command.value}.`)
      await this.reseed(t, n, given != null || Number(stats.get(0, 1)) > 0, text)
      if (!command.quiet) this.print(`Checking identity information: current identity value ${shown(current)}.`)
    } else {
      if (command.reseed && top != null && (given == null || top > given)) await this.reseed(t, top, true, text)
      if (!command.quiet) this.print(`Checking identity information: current identity value ${shown(current)}, current column value ${shown(top)}.`)
    }
    if (!command.quiet) this.print('DBCC execution completed. If DBCC printed error messages, contact your system administrator.')
    this.rowcount = 0
    this.lastError = 0
  }

  /** The IDENTITY column of a table named as T-SQL writes it; SQL Server's errors for no such table or no IDENTITY. */
  private async identityColumn(name: string) {
    const key = this.tableKey(name)
    const [schema, table] = key.includes('.') ? key.split('.') : ['', key]
    const r = await this.engine.query(
      `SELECT schema_name, table_name, column_name, column_default FROM duckdb_columns() WHERE database_name = current_database() AND lower(table_name) = ${sqlString(table)}` +
        `${schema ? ` AND lower(schema_name) = ${sqlString(schema)}` : " AND schema_name IN ('main', 'demo', 'exam')"} ORDER BY schema_name <> 'main', schema_name <> 'demo', column_index`,
    )
    if (!r.rowCount) throw new TsqlError(`Cannot find a table or object with the name "${name}". Check the system catalog.`, 2501, 16, 45)
    const found = String(r.get(0, 0))
    for (let i = 0; i < r.rowCount && String(r.get(i, 0)) === found; i++) {
      const column = String(r.get(i, 2))
      const sequence = identitySequence(column, r.get(i, 3))
      if (!sequence) continue
      const parts = lex(sequence).filter((x) => x.text !== '.').map((x) => unquote(x.text))
      const quoted = (s: string) => `"${s.replace(/"/g, '""')}"`
      return {
        schema: parts.length > 1 ? parts[parts.length - 2] : found,
        sequence: parts[parts.length - 1],
        table: `${quoted(found)}.${quoted(String(r.get(i, 1)))}`,
        tableName: String(r.get(i, 1)),
        column: quoted(column),
        columnName: column,
      }
    }
    throw new TsqlError(`'${name}' does not contain an identity column.`, 7997, 16, 1)
  }

  /** A new sequence behind the IDENTITY column: `used` as if `n` had just been given (next n + 1), else it gives `n` first. */
  private async reseed(t: Awaited<ReturnType<TsqlRunner['identityColumn']>>, n: number, used: boolean, text: string) {
    const taken = await this.query('SELECT lower(sequence_name) FROM duckdb_sequences()', text)
    const names = new Set(Array.from({ length: taken.rowCount }, (_, i) => String(taken.get(i, 0))))
    const word = (s: string) => s.replace(/[^\p{L}\p{N}_]/gu, '_')
    let k = 1
    let seq = ''
    do seq = `${word(t.tableName)}_r${k++}_${word(t.columnName)}_seq`
    while (names.has(seq.toLowerCase()))
    const prefix = t.schema === 'main' ? '' : /^[A-Za-z_]\w*$/.test(t.schema) ? `${t.schema}.` : `"${t.schema.replace(/"/g, '""')}".`
    await this.query(`CREATE SEQUENCE ${prefix}${seq} INCREMENT 1 MINVALUE ${Math.min(n, 1)} START ${n}`, text)
    if (used) await this.query(`SELECT nextval(${sqlString(prefix + seq)})`, text)
    await this.query(`ALTER TABLE ${t.table} ALTER COLUMN ${t.column} SET DEFAULT nextval(${sqlString(prefix + seq)})`, text)
    // The old one is nobody's default now; a table of the same name made again gets its own anew.
    await this.engine.query(`DROP SEQUENCE IF EXISTS "${t.schema}"."${t.sequence}"`).catch(() => undefined)
    this.engine.schemaChanged?.()
    this.cache.clear()
  }

  // ---- Triggers (stage C) ----

  /** Every trigger Lab keeps whose table is still there, in the order they were made. */
  private async triggerList(): Promise<Trig[]> {
    if (this.trigs) return this.trigs
    const out: Trig[] = []
    try {
      const r = await this.engine.query(`SELECT key, name, definition, coalesce(disabled, false), parent FROM ${ROUTINES_TABLE} WHERE kind = 'trigger' ORDER BY rowid`)
      for (let i = 0; i < r.rowCount; i++) {
        let routine: Routine
        try {
          routine = this.routine(String(r.get(i, 2)))
        } catch {
          continue
        }
        if (!routine.trigger) continue
        const h = routine.trigger
        out.push({ key: String(r.get(i, 0)), name: String(r.get(i, 1)), table: r.get(i, 4) ? String(r.get(i, 4)) : tableKey(h.table), timing: h.timing, events: h.events, disabled: !!r.get(i, 3), routine })
      }
    } catch {
      /* no table yet, or one without the trigger columns: no triggers */
    }
    if (out.length) {
      // A trigger whose table was dropped outside a T-SQL script (the tree's menu) fires no more.
      const tables = await this.engine.query('SELECT schema_name, table_name FROM duckdb_tables() WHERE NOT temporary UNION ALL SELECT schema_name, view_name FROM duckdb_views() WHERE NOT internal AND NOT temporary')
      const live = new Set<string>()
      for (let i = 0; i < tables.rowCount; i++) live.add(tableKey(`"${String(tables.get(i, 0))}"."${String(tables.get(i, 1))}"`))
      this.trigs = out.filter((t) => live.has(t.table))
    } else this.trigs = out
    return this.trigs
  }

  /** DROP TABLE drops the table's triggers, as in SQL Server; CREATE TABLE starts without any (a trigger left from a table dropped elsewhere). */
  private async forgetTriggersOf(words: ReturnType<typeof lex>, verb: string) {
    let i = 2
    if (verb === 'DROP' && words[i]?.up === 'IF' && words[i + 1]?.up === 'EXISTS') i += 2
    const names: string[] = []
    while (words[i] && (words[i].type === 'word' || words[i].type === 'name')) {
      let e = i + 1
      while (words[e]?.text === '.' && words[e + 1]) e += 2
      names.push(this.tableKey(words.slice(i, e).map((t) => t.text).join('')))
      if (verb !== 'DROP' || words[e]?.text !== ',') break
      i = e + 1
    }
    if (!names.length) return
    try {
      const r = await this.engine.query(`SELECT count(*) FROM ${ROUTINES_TABLE} WHERE kind = 'trigger' AND parent IN (${names.map(sqlString).join(', ')})`)
      if (!Number(r.get(0, 0))) return
      await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE kind = 'trigger' AND parent IN (${names.map(sqlString).join(', ')})`)
      this.trigs = null
    } catch {
      /* no routines table: nothing to forget */
    }
  }

  /** CREATE [OR ALTER] TRIGGER name ON table {AFTER | FOR | INSTEAD OF} events AS …: kept in lab_sys.routines. */
  private async createTrigger(node: Extract<Node, { k: 'routine' }>) {
    const r = this.routine(node.text)
    const h = r.trigger!
    const key = this.routineKey(node.name)
    const shown = node.name
    await this.loadHomes()
    const parent = this.tableKey(h.table)
    await this.ensureStore()
    const old = await this.stored(key)
    if (old && !node.alter && !node.orAlter) throw new TsqlError(`There is already an object named '${bareName(shown)}' in the database.`, 2714, 16, 3, 0, null, true)
    if (!old && node.alter) throw new TsqlError(`Invalid object name '${shown}'.`, 208, 16, 6, 0, null, true)
    if (old && old.kind !== 'trigger') throw new TsqlError(`'${shown}' is not a trigger: there is already a ${old.kind} of that name.`, 2714, 16, 3, 0, null, true)
    const [schema, table] = parent.includes('.') ? parent.split('.') : ['main', parent]
    const found = await this.engine.query(
      `SELECT (SELECT count(*) FROM duckdb_tables() WHERE NOT temporary AND lower(schema_name) = ${sqlString(schema)} AND lower(table_name) = ${sqlString(table)}), ` +
        `(SELECT count(*) FROM duckdb_views() WHERE NOT internal AND lower(schema_name) = ${sqlString(schema)} AND lower(view_name) = ${sqlString(table)})`,
    )
    const isView = !Number(found.get(0, 0)) && Number(found.get(0, 1)) > 0
    if (!Number(found.get(0, 0)) && !isView) throw new TsqlError(`The object '${h.table}' does not exist or is invalid for this operation.`, 8197, 16, 4, 0, null, true)
    // SQL Server allows only INSTEAD OF triggers on a view.
    if (isView && h.timing !== 'instead') throw new TsqlError(`The object '${h.table}' does not exist or is invalid for this operation.`, 8197, 16, 4, 0, null, true)
    if (h.timing === 'instead') {
      const other = (await this.triggerList()).find((t) => t.key !== key && t.table === parent && t.timing === 'instead' && t.events.some((e) => h.events.includes(e)))
      if (other) {
        const ev = other.events.find((e) => h.events.includes(e))
        throw new TsqlError(`Cannot CREATE trigger '${shown}' on ${isView ? 'view' : 'table'} '${h.table}' because an INSTEAD OF ${ev} trigger already exists on this object.`, 2111, 16, 1, 0, null, true)
      }
    }
    // CREATE OR ALTER makes it the last of its table's triggers (the order they fire in).
    await this.engine.query(`DELETE FROM ${ROUTINES_TABLE} WHERE key = ${sqlString(key)}`)
    await this.engine.query(
      `INSERT INTO ${ROUTINES_TABLE} (key, kind, name, definition, undo, parent, disabled) VALUES (${sqlString(key)}, 'trigger', ${sqlString(shown)}, ${sqlString(node.text)}, '', ${sqlString(parent)}, false)`,
    )
    this.trigs = null
  }

  /** ENABLE / DISABLE TRIGGER {name, … | ALL} ON t, and ALTER TABLE t ENABLE / DISABLE TRIGGER … */
  private async triggerState(node: Extract<Node, { k: 'triggerState' }>) {
    await this.loadHomes()
    const parent = node.table ? this.tableKey(node.table) : null
    let rows: { key: string; parent: string }[] = []
    try {
      const r = await this.engine.query(`SELECT key, parent FROM ${ROUTINES_TABLE} WHERE kind = 'trigger'`)
      rows = Array.from({ length: r.rowCount }, (_, i) => ({ key: String(r.get(i, 0)), parent: String(r.get(i, 1)) }))
    } catch {
      /* no triggers at all */
    }
    let keys: string[]
    if (node.all) keys = rows.filter((x) => x.parent === parent).map((x) => x.key)
    else {
      keys = []
      for (const name of node.names) {
        const key = this.routineKey(name)
        const row = rows.find((x) => x.key === key && (!parent || x.parent === parent))
        if (!row) throw new TsqlError(`Cannot find the object "${name}" because it does not exist or you do not have permissions.`, 1088, 16, 120)
        keys.push(key)
      }
    }
    if (keys.length) await this.engine.query(`UPDATE ${ROUTINES_TABLE} SET disabled = ${node.enable ? 'false' : 'true'} WHERE key IN (${keys.map(sqlString).join(', ')})`)
    this.trigs = null
  }

  /** The columns of a table, for an UPDATE's `inserted`. */
  private async columnsOf(target: string): Promise<{ name: string; type: string }[]> {
    let cols = this.columnsCache.get(target)
    if (!cols) {
      const r = await this.engine.query(`DESCRIBE ${target}`)
      const name = r.columns.indexOf('column_name')
      const type = r.columns.indexOf('column_type')
      cols = Array.from({ length: r.rowCount }, (_, i) => ({ name: String(r.get(i, name)), type: String(r.get(i, type)) }))
      this.columnsCache.set(target, cols)
    }
    return cols
  }

  private newCapture(verb: DmlVerb, s: DmlShape): Capture {
    const seq = ++this.capSeq
    return { seq, ins: `__lab_trg_${seq}_i`, del: `__lab_trg_${seq}_d`, n: 0, verb, cols: verb === 'UPDATE' ? new Set(s.sets.map((x) => x.column)) : null }
  }

  /** Before an UPDATE / DELETE runs: its rows (and an UPDATE's new values); before an INSERT: where the table ends now. */
  private async captureBefore(s: DmlShape, text: string): Promise<Capture> {
    const cap = this.newCapture(s.verb, s)
    const empty = `SELECT * FROM ${s.target} LIMIT 0`
    if (s.verb === 'INSERT') {
      await this.query(`SET VARIABLE __lab_trg_${cap.seq}_m = (SELECT coalesce(max(rowid), -1) FROM ${s.target})`, text)
      await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.del} AS ${empty}`, text)
    } else {
      await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.del} AS ${rowsBefore(s)}`, text)
      await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.ins} AS ${s.verb === 'UPDATE' ? rowsAfterUpdate(s, await this.columnsOf(s.target)) : empty}`, text)
      cap.n = Number((await this.query(`SELECT count(*) FROM ${cap.del}`, text)).get(0, 0))
    }
    return cap
  }

  /** After an INSERT ran: the rows it added (DuckDB appends them after the last rowid). */
  private async captureAfter(cap: Capture, s: DmlShape, text: string) {
    if (s.verb !== 'INSERT') return
    await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.ins} AS SELECT * FROM ${s.target} WHERE rowid > getvariable('__lab_trg_${cap.seq}_m')`, text)
    cap.n = Number((await this.query(`SELECT count(*) FROM ${cap.ins}`, text)).get(0, 0))
  }

  /** INSTEAD OF: the rows the statement would touch, without running it (an INSERT goes into an empty copy of the table). */
  private async captureInstead(s: DmlShape, sql: string, text: string): Promise<Capture> {
    if (s.verb !== 'INSERT') return this.captureBefore(s, text)
    const cap = this.newCapture('INSERT', s)
    await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.del} AS SELECT * FROM ${s.target} LIMIT 0`, text)
    await this.query(`CREATE OR REPLACE TEMP TABLE ${cap.ins} AS SELECT * FROM ${s.target} LIMIT 0`, text)
    await this.query(insertInto(sql, s, cap.ins), text)
    cap.n = Number((await this.query(`SELECT count(*) FROM ${cap.ins}`, text)).get(0, 0))
    return cap
  }

  /** `inserted` and `deleted` as views of a capture (none: dropped). */
  private async showCapture(cap: Capture | undefined) {
    const q = (sql: string) => this.engine.query(sql).catch(() => undefined)
    if (!cap) {
      await q('DROP VIEW IF EXISTS temp.inserted')
      await q('DROP VIEW IF EXISTS temp.deleted')
      return
    }
    await this.query(`CREATE OR REPLACE TEMP VIEW inserted AS SELECT * FROM ${cap.ins}`, 'inserted')
    await this.query(`CREATE OR REPLACE TEMP VIEW deleted AS SELECT * FROM ${cap.del}`, 'deleted')
  }

  private mark() {
    return { trace: this.traceFirings.length, traceTotal: this.traceTotal, messages: this.messages.length, results: this.results.length, errors: this.errors, rowcount: this.rowcount, lastError: this.lastError, cursors: new Set(this.cursors.keys()), fetch: this.fetchStatus }
  }

  private async restore(m: ReturnType<TsqlRunner['mark']>) {
    this.messages.length = m.messages
    this.traceFirings.length = Math.min(this.traceFirings.length, m.trace)
    this.traceTotal = m.traceTotal
    this.results.length = m.results
    this.errors = m.errors
    this.rowcount = m.rowcount
    this.lastError = m.lastError
    this.fetchStatus = m.fetch
    this.aborted = false
    this.doomed = false
    this.trigRolledBack = false
    for (const [k, c] of this.cursors) {
      if (m.cursors.has(k)) continue
      if (c.table) await this.engine.query(`DROP TABLE IF EXISTS ${c.table}`).catch(() => undefined)
      this.cursors.delete(k)
    }
  }

  /**
   * A DML statement on a table with triggers. Outside a transaction Lab runs it and its triggers in one BEGIN … COMMIT, so
   * an error or a ROLLBACK in a trigger undoes the statement. DuckDB refuses a parent's DELETE inside a transaction that
   * deleted its children first (the course's manual cascade): then Lab runs it all again without the transaction.
   */
  private async withTriggers(verb: string, pieces: string[], text: string, frame: Frame, acc: Acc, trigs: Trig[]) {
    const wrap = !(await this.tran())
    if (!wrap) return this.fireAround(false, verb, pieces, text, frame, acc, trigs)
    const m = this.mark()
    try {
      await this.fireAround(true, verb, pieces, text, frame, acc, trigs)
    } catch (e) {
      if (!this.fkLimit || !(e instanceof TsqlError)) throw e
      await this.restore(m)
      acc.last = null
      acc.count = null
      if (!this.said.has('fk')) {
        this.said.add('fk')
        this.print(
          "Note: DuckDB rejects a parent row's DELETE in the same transaction that deleted its child rows, so Lab ran this statement and its trigger without a transaction around them: here an error in the trigger would not undo the statement (in SQL Server it would).",
        )
      }
      await this.fireAround(false, verb, pieces, text, frame, acc, trigs)
    }
  }

  private async fireAround(wrap: boolean, verb: string, pieces: string[], text: string, frame: Frame, acc: Acc, trigs: Trig[]) {
    const shapes = pieces.map((p) => dmlShape(p, this.session.current, this.homes ?? undefined))
    let mainAt = -1
    shapes.forEach((s, i) => {
      if (s && s.verb === verb) mainAt = i
    })
    const main = mainAt >= 0 ? shapes[mainAt] : null
    const instead = main ? trigs.find((t) => t.timing === 'instead' && t.table === main.key && t.events.includes(main.verb) && !this.insteadActive.has(`${main.key}|${main.verb}`)) : undefined
    const caps: Capture[] = []
    if (wrap) {
      await this.engine.query('BEGIN TRANSACTION')
      this.wrapping = true
      this.fkLimit = false
    }
    try {
      if (instead && main) {
        // The statement does not run. Its cascade's snapshots (if any) are what its WHERE reads.
        for (const [i, p] of pieces.entries()) if (i < mainAt && /^CREATE OR REPLACE TEMP TABLE __lab_cascade_/i.test(p)) await this.query(p, text)
        const cap = await this.captureInstead(main, pieces[mainAt], text)
        caps.push(cap)
        for (const [i, p] of pieces.entries()) if (i > mainAt && /^DROP TABLE IF EXISTS __lab_cascade_/i.test(p)) await this.query(p, text)
        acc.count = cap.n
        await this.fire(instead, cap, frame)
      } else {
        // AFTER: each piece on a table with triggers is written down; the triggers fire once the statement is done
        // (a cascade's child tables first, the statement's own table last: SQL Server's order, opposite to the cascade).
        const pending: { trigs: Trig[]; cap: Capture }[] = []
        const self = this.trigStack[this.trigStack.length - 1]
        const recursive = await this.recursiveOn()
        for (const [i, p] of pieces.entries()) {
          const s = shapes[i]
          const afters = s ? trigs.filter((t) => t.timing === 'after' && t.table === s.key && t.events.includes(s.verb) && (recursive || t.key !== self)) : []
          if (!s || !afters.length) {
            await this.runPiece(p, text, verb, acc)
            continue
          }
          const cap = await this.captureBefore(s, text)
          caps.push(cap)
          await this.runPiece(p, text, verb, acc)
          await this.captureAfter(cap, s, text)
          pending.push({ trigs: afters, cap })
        }
        for (const { trigs: ts, cap } of pending) for (const t of ts) await this.fire(t, cap, frame)
      }
      if (wrap && (await this.engine.inTransaction().catch(() => false))) await this.engine.query('COMMIT')
    } catch (e) {
      // SQL Server runs a trigger with XACT_ABORT ON: an error in it rolls back the statement, and the transaction it was in.
      if ((wrap || (e instanceof TsqlError && e.inTrigger && !this.firing)) && (await this.engine.inTransaction().catch(() => false))) await this.engine.query('ROLLBACK').catch(() => undefined)
      if (wrap || !this.firing) {
        this.aborted = false
        this.doomed = false
      }
      throw e
    } finally {
      if (wrap) this.wrapping = false
      for (const c of caps) for (const t of [c.ins, c.del]) await this.engine.query(`DROP TABLE IF EXISTS ${t}`).catch(() => undefined)
    }
  }

  /** Runs a trigger's body once for its statement, `inserted` / `deleted` holding every row it touched. */
  /** `inserted` or `deleted` of a capture as the trace keeps it: every value as text, the first TRACE_ROWS rows, the real count. */
  private async snapshot(table: string): Promise<TraceTable> {
    try {
      const total = Number((await this.engine.query(`SELECT count(*) FROM ${table}`)).get(0, 0))
      const r = total ? await this.engine.query(`SELECT COLUMNS(*)::VARCHAR FROM ${table} LIMIT ${TRACE_ROWS}`) : null
      let columns = r?.columns ?? []
      // a result with no rows arrives without its columns in the browser: ask for them
      if (!columns.length) {
        const d = await this.engine.query(`DESCRIBE ${table}`)
        columns = Array.from({ length: d.rowCount }, (_, i) => String(d.get(i, 0)))
      }
      const rows: (string | null)[][] = []
      for (let i = 0; r && i < r.rowCount; i++) rows.push(columns.map((_, c) => (r.get(i, c) == null ? null : String(r.get(i, c)))))
      return { columns, rows, total }
    } catch {
      return emptyTable()
    }
  }

  /** Every row of the tables of the database, as text, for the rounds of a loop: small tables only, a few of them. */
  private async tableRows(): Promise<Map<string, { columns: string[]; rows: (string | null)[][] }> | null> {
    try {
      const list = await this.engine.query("SELECT schema_name, table_name FROM duckdb_tables() WHERE NOT temporary AND schema_name <> 'lab_sys' AND table_name NOT LIKE '!_!_lab%' ESCAPE '!' ORDER BY 1, 2 LIMIT 12")
      const out = new Map<string, { columns: string[]; rows: (string | null)[][] }>()
      for (let t = 0; t < list.rowCount; t++) {
        const [schema, table] = [String(list.get(t, 0)), String(list.get(t, 1))]
        const r = await this.engine.query(`SELECT COLUMNS(*)::VARCHAR FROM "${schema.replace(/"/g, '""')}"."${table.replace(/"/g, '""')}" LIMIT ${TRACE_ROWS * 4}`)
        const rows: (string | null)[][] = []
        for (let i = 0; i < r.rowCount; i++) rows.push(r.columns.map((_, c) => (r.get(i, c) == null ? null : String(r.get(i, c)))))
        out.set(table, { columns: r.columns, rows })
      }
      return out
    } catch {
      return null
    }
  }

  /** Writes down a firing before its body runs (its nested firings then come after it). */
  private async startTrace(trig: Trig, cap: Capture): Promise<TriggerFiring | null> {
    this.traceTotal++
    if (this.traceFirings.length >= TRACE_FIRINGS) return null
    const f: TriggerFiring = {
      statement: this.stmtNo,
      trigger: trig.name,
      timing: trig.timing === 'instead' ? 'INSTEAD OF' : 'AFTER',
      event: cap.verb,
      target: trig.table,
      level: this.firing + 1,
      inserted: emptyTable(),
      deleted: emptyTable(),
      rolledBack: false,
      failed: false,
    }
    this.traceFirings.push(f)
    f.inserted = await this.snapshot(cap.ins)
    f.deleted = await this.snapshot(cap.del)
    return f
  }

  private async fire(trig: Trig, cap: Capture, frame: Frame) {
    const traced = await this.startTrace(trig, cap)
    try {
      await this.fireBody(trig, cap, frame, traced)
    } catch (e) {
      if (traced) traced.failed = true
      throw e
    }
  }

  private async fireBody(trig: Trig, cap: Capture, frame: Frame, traced: TriggerFiring | null) {
    if (this.level >= NEST_LIMIT) {
      const e = new TsqlError(`Maximum stored procedure, function, trigger, or view nesting level exceeded (limit ${NEST_LIMIT}).`, 217, 16, 1, 0, null, true)
      e.inTrigger = true
      throw e
    }
    const tframe: Frame = { depth: frame.depth + 1, vars: new Map(), routine: trig.name, trig: { verb: cap.verb, cols: cap.cols } }
    const instead = trig.timing === 'instead' ? `${trig.table}|${cap.verb}` : null
    if (instead) this.insteadActive.add(instead)
    this.trigStack.push(trig.key)
    this.capStack.push(cap)
    const saved = { rowcount: this.rowcount, lastError: this.lastError, rolled: this.trigRolledBack, doomed: this.doomed }
    this.trigRolledBack = false
    this.rowcount = cap.n
    this.firing++
    let rolled = false
    const outerLoops = this.loopsOf
    this.loopsOf = this.engine.loopRounds ? traced : null
    try {
      await this.showCapture(cap)
      await this.inDatabaseOf(trig.table, () => this.call(trig.routine, tframe))
    } catch (e) {
      if (e instanceof TsqlError) {
        e.abortsBatch = true
        e.inTrigger = true
      }
      throw e
    } finally {
      this.loopsOf = outerLoops
      this.firing--
      this.trigStack.pop()
      this.capStack.pop()
      if (instead) this.insteadActive.delete(instead)
      rolled = this.trigRolledBack
      if (traced && rolled) traced.rolledBack = true
      this.trigRolledBack = saved.rolled
      this.rowcount = saved.rowcount
      this.lastError = saved.lastError
      await this.showCapture(this.capStack[this.capStack.length - 1]).catch(() => undefined)
    }
    if (rolled || (this.doomed && !saved.doomed)) {
      if (!rolled) this.doomed = false
      const e = new TsqlError(rolled ? TRIGGER_ROLLBACK : TRIGGER_DOOMED, rolled ? 3609 : 3616, 16, rolled ? 1 : 2, 0, null, true)
      e.inTrigger = true
      throw e
    }
  }

  // ---- Cursors ----

  private cursorOf(name: string, frame: Frame): Cursor {
    const key = name.toLowerCase()
    const c = frame.cursors?.get(key) ?? this.cursors.get(key)
    if (!c) throw new TsqlError(`A cursor with the name '${name}' does not exist.`, 16916, 16, 1)
    return c
  }

  private async declareCursor(node: Extract<Node, { k: 'cursor' }>, frame: Frame) {
    const scope = node.local ? (frame.cursors ??= new Map()) : this.cursors
    const key = node.name.toLowerCase()
    if (scope.has(key)) throw new TsqlError(`A cursor with the name '${node.name}' already exists.`, 16915, 16, 1)
    scope.set(key, { name: node.name, select: node.select, frame, table: null, pos: -1, rows: 0, columns: [] })
    if (!node.static && !this.said.has('dynamic')) {
      this.said.add('dynamic')
      this.print("Note: Lab's cursors are STATIC: the rows are read at OPEN, so a DYNAMIC or KEYSET cursor here does not see changes made after it.")
    }
    this.rowcount = 0
  }

  private async cursorOp(node: Extract<Node, { k: 'cursorOp' }>, frame: Frame) {
    const c = this.cursorOf(node.name, frame)
    if (node.op === 'open') {
      if (c.table) throw new TsqlError('The cursor is already open.', 16905, 16, 1)
      const sqls = await this.translate(c.select, c.frame, true)
      await this.system(c.select)
      const table = `__lab_cursor_${++this.cursorSeq}`
      this.cursorTables.add(table)
      // Numbered in the order the SELECT gave them (inside a transaction DuckDB's rowids of new rows don't start at 0).
      await this.query(`CREATE OR REPLACE TEMP TABLE ${table}_raw AS ${sqls[sqls.length - 1]}`, c.select)
      await this.query(`CREATE OR REPLACE TEMP TABLE ${table} AS SELECT row_number() OVER (ORDER BY rowid) - 1 AS __lab_n, * FROM ${table}_raw`, c.select)
      await this.engine.query(`DROP TABLE IF EXISTS ${table}_raw`)
      c.table = table
      c.pos = -1
      // DESCRIBE, a row per column: in the browser a result with no rows (LIMIT 0) arrives without its columns, and every FETCH INTO failed (Msg 16924).
      const described = await this.engine.query(`DESCRIBE SELECT * EXCLUDE (__lab_n) FROM ${table}`)
      c.columns = Array.from({ length: described.rowCount }, (_, i) => String(described.get(i, 0)))
      c.rows = Number((await this.engine.query(`SELECT count(*) FROM ${table}`)).get(0, 0))
      this.rowcount = 0
      return
    }
    if (node.op === 'close' && !c.table) throw new TsqlError('Cursor is not open.', 16917, 16, 2)
    if (c.table) {
      await this.engine.query(`DROP TABLE IF EXISTS ${c.table}`).catch(() => undefined)
      this.cursorTables.delete(c.table)
      c.table = null
    }
    if (node.op === 'deallocate') {
      const key = node.name.toLowerCase()
      if (frame.cursors?.get(key) === c) frame.cursors.delete(key)
      else this.cursors.delete(key)
    }
  }

  private async fetch(node: Extract<Node, { k: 'fetch' }>, frame: Frame) {
    if (node.direction !== 'NEXT') throw new TsqlError(REFUSED['scroll cursor'], 50000, 16, 1, 0, null, true)
    const c = this.cursorOf(node.name, frame)
    if (!c.table) throw new TsqlError('Cursor is not open.', 16917, 16, 2)
    if (node.into.length && node.into.length !== c.columns.length) throw new TsqlError('Cursorfetch: The number of variables declared in the INTO list must match that of selected columns.', 16924, 16, 1)
    const refs = node.into.map((v) => this.lookup(v, frame))
    c.pos = Math.min(c.pos + 1, c.rows)
    if (c.pos >= c.rows) {
      this.fetchStatus = -1
      this.rowcount = 0
      return
    }
    this.fetchStatus = 0
    this.rowcount = 1
    if (!refs.length) {
      this.results.push(await this.query(`SELECT * EXCLUDE (__lab_n) FROM ${c.table} WHERE __lab_n = ${c.pos}`, 'FETCH'))
      if (!this.nocount) this.print(ROWS(1))
      return
    }
    for (const [i, ref] of refs.entries()) {
      const [sql] = await this.translate(`SELECT CAST([${c.columns[i].replace(/]/g, ']]')}] AS ${ref.t}) FROM ${c.table}`, frame)
      await this.query(`SET VARIABLE ${ref.v} = (${sql} WHERE __lab_n = ${c.pos})`, `FETCH ${node.name}`)
    }
  }

  private async dropLocalCursors(frame: Frame) {
    if (!frame.cursors) return
    for (const c of frame.cursors.values()) {
      if (!c.table) continue
      await this.engine.query(`DROP TABLE IF EXISTS ${c.table}`).catch(() => undefined)
      this.cursorTables.delete(c.table)
    }
    frame.cursors.clear()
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
      // SQL Server sets @@ROWCOUNT but says nothing: no "(n rows affected)" for a SELECT that only assigns (checked in SQL Server 2025).
      this.rowcount = n
      this.lastError = 0
    } finally {
      await this.engine.query('DROP TABLE IF EXISTS __lab_select').catch(() => undefined)
    }
  }
}

/** DBCC CHECKIDENT's arguments; any other DBCC is refused. */
export function readCheckident(text: string): { table: string; reseed: boolean; value: string | null; quiet: boolean } {
  const tokens = lex(text)
  const command = tokens[1]?.up ?? ''
  if (command !== 'CHECKIDENT') throw new TsqlError(`DBCC ${command || '…'} is not in Lab: it works on SQL Server's own storage and settings. Of the DBCC commands Lab runs DBCC CHECKIDENT.`)
  const open = tokens[2]
  const close = tokens.map((t) => t.text).lastIndexOf(')')
  if (open?.text !== '(' || close < 0) throw new TsqlError("Incorrect syntax near 'CHECKIDENT': write DBCC CHECKIDENT ('table') or DBCC CHECKIDENT ('table', RESEED, 0).", 102, 15)
  const [first = '', mode = '', value] = splitTopArgs(text.slice(open.end, tokens[close].start))
  const table = /^N?'/i.test(first) ? first.replace(/^N?'|'$/gi, '').replace(/''/g, "'") : first
  const word = mode.toUpperCase()
  if (!table || (mode && word !== 'RESEED' && word !== 'NORESEED')) throw new TsqlError("Incorrect syntax near 'CHECKIDENT': write DBCC CHECKIDENT ('table') or DBCC CHECKIDENT ('table', RESEED, 0).", 102, 15)
  return { table, reseed: word !== 'NORESEED', value: word === 'RESEED' && value ? value : null, quiet: /\bNO_INFOMSGS\b/i.test(text.slice(tokens[close].end)) }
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
/**
 * A PRINT whose expression holds a subquery (PRINT (SELECT COUNT(*) FROM t)), anywhere in a batch or in the body of a
 * procedure, function or trigger it creates: SQL Server refuses it when it compiles the batch (Msg 1046), so nothing of
 * the batch runs. Null when there is none.
 */
/** An object's name without its schema and brackets, as SQL Server's messages give it: [exam].[p] → p. */
const bareName = (name: string) => unquote(lex(name).filter((t) => t.text !== '.').pop()?.text ?? name)

export function printSubquery(nodes: Node[], routine: string | null = null): { line: number; routine: string | null } | null {
  for (const n of nodes) {
    let found: { line: number; routine: string | null } | null = null
    if (n.k === 'print' && /\(\s*select\b/i.test(n.expr)) found = { line: n.line, routine }
    else if (n.k === 'if') found = printSubquery(n.else ? [n.then, n.else] : [n.then], routine)
    else if (n.k === 'while') found = printSubquery([n.body], routine)
    else if (n.k === 'block') found = printSubquery(n.body, routine)
    else if (n.k === 'try') found = printSubquery([...n.body, ...n.catch], routine)
    else if (n.k === 'routine') {
      try {
        const r = parseRoutine(n.text)
        const inner = printSubquery(r.body, n.name.split('.').pop()!.replace(/^\[|\]$/g, ''))
        if (inner) found = { ...inner, line: inner.line }
      } catch {
        /* its own syntax error comes when it runs */
      }
    }
    if (found) return found
  }
  return null
}

/**
 * SCOPE_IDENTITY() and @@IDENTITY in a statement the interpreter translates on its own: IDENT_CURRENT('<the table of the
 * last INSERT>') of this scope (SCOPE_IDENTITY) or of any scope (@@IDENTITY). Lab has one session, so the table's
 * current identity is the id that INSERT was given. With no INSERT before them they are left to the translator (NULL).
 * Text in quotes is left alone.
 */
export function identityCalls(text: string, scope: string | undefined, any: string | undefined): string {
  if (!/scope_identity|@@identity/i.test(text)) return text
  const current = (t: string) => `IDENT_CURRENT(${sqlString(t)})`
  return text
    .split(/('(?:[^']|'')*')/)
    .map((part, i) => {
      if (i % 2) return part
      let out = part
      if (scope) out = out.replace(/\bSCOPE_IDENTITY\s*\(\s*\)/gi, current(scope))
      if (any) out = out.replace(/@@IDENTITY\b/gi, current(any))
      return out
    })
    .join('')
}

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
  cursor: `Lab runs cursors declared by name (DECLARE c CURSOR FOR SELECT …, OPEN, FETCH NEXT FROM c INTO @a, CLOSE, DEALLOCATE), not cursor variables (DECLARE @c CURSOR). ${WHERE}`,
  'updatable cursor': `Lab's cursors are read-only (FOR UPDATE, OPTIMISTIC, SCROLL_LOCKS and WHERE CURRENT OF are not in Lab): write the UPDATE or DELETE with a WHERE on the key you fetched. ${WHERE}`,
  'scroll cursor': `Lab's cursors only go forward (FETCH NEXT): SCROLL and FETCH PRIOR / FIRST / LAST / ABSOLUTE / RELATIVE are not in Lab. ${WHERE}`,
  'ddl trigger': `Lab runs DML triggers (ON a table, for INSERT, UPDATE, DELETE), not DDL triggers (ON DATABASE / ALL SERVER). ${WHERE}`,
  'table variable': `Lab does not run table variables (DECLARE @t TABLE): use a temporary table (CREATE TABLE #t …) instead. ${WHERE}`,
  dynamic: `Lab does not run dynamic SQL (EXEC('…'), sp_executesql): write the statement itself. ${WHERE}`,
  goto: `Lab does not run GOTO and labels: use WHILE, BREAK and IF instead. ${WHERE}`,
  waitfor: `Lab does not run WAITFOR. ${WHERE}`,
}

/** Runs a T-SQL script with the interpreter. */
export function runTsqlScript(script: string, engine: TsqlEngine): Promise<TsqlRunResult> {
  return new TsqlRunner(engine).run(script)
}

/**
 * Whether a script with INSERT / UPDATE / DELETE must go through the interpreter: the database keeps a trigger (any
 * statement may fire it), or a statement aims at a view (DuckDB cannot change one; the interpreter changes its base table).
 * `count` runs a query that gives one number.
 */
export async function dmlNeedsInterpreter(sql: string, count: (query: string) => Promise<number>): Promise<boolean> {
  try {
    if ((await count(`SELECT count(*) FROM ${ROUTINES_TABLE} WHERE kind = 'trigger'`)) > 0) return true
  } catch {
    /* no routines table yet */
  }
  const targets = dmlTargets(sql)
  if (!targets.length) return false
  // A view the script makes itself and then changes data through: it is not in the database yet.
  const own = createdViews(sql)
  if (targets.some((t) => own.includes(tableKey(t).split('.').pop()!))) return true
  try {
    return (await count(`SELECT count(*) FROM duckdb_views() WHERE NOT internal AND NOT temporary AND lower(view_name) IN (${[...new Set(targets.map((t) => sqlString(tableKey(t).split('.').pop()!)))].join(', ')})`)) > 0
  } catch {
    return false
  }
}
