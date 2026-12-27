// Runs a trigger project (src/data/triggerProject/) on a DuckDB of its own: the page opens a second, in-memory database
// (src/ui/project/projectEngine.ts), so nothing here can meet the user's tables, triggers or open transaction. The same code runs
// in the tests on Node (tests/helpers/projectDb.ts). T-SQL goes through Lab's interpreter as in a T-SQL tab after
// `USE <database>`; what Check says about it: src/core/triggerProject.ts.
import type { Table } from 'apache-arrow'
import { runDatabaseOp, searchPathSql, type DatabaseEngine, type DbSession } from '../core/databases'
import { examSeedSql } from '../core/examPrep'
import { fkContext, FK_COMMENTS_SQL, FK_CONSTRAINTS_SQL, type CommentRow, type ConstraintRow } from '../core/fkActions'
import { identityTables, IDENTITY_COLUMNS_SQL, type ColumnRow } from '../core/identityColumns'
import { errorText, rowsText, type CaseResult, type DraftProblem, draftProblem, stepTable } from '../core/triggerProject'
import { runTsqlScript, ROUTINES_TABLE, type QueryResult, type TsqlRunResult } from '../core/tsqlRun'
import type { TranslatedStatement } from '../dialects/tsql'
import type { ProjectCase, ProjectStep, TriggerProject } from '../data/triggerProject/types'
import { resultRows } from './export'

export interface ProjectIo {
  translate(script: string, context: object): Promise<TranslatedStatement[]>
  query(sql: string): Promise<Table>
  stopped(): boolean
}

export interface ScriptRun {
  /** the last result set, as text cells */
  table: { header: string[]; rows: (string | number | null)[][] } | null
  errors: string[]
  trace?: TsqlRunResult['trace']
  stoppedBy?: string
}

/** `river_kayaks.rentals` → `rentals` */
const last = (key: unknown) => String(key).split('.').pop()!

/** Thrown when Stop was pressed (or Lab's own limit cut a script that is not the student's). */
export class ProjectStopped extends Error {}

export class ProjectDb {
  private session: DbSession = { current: null }
  private opened = false
  /** Every case starts with the same setup and triggers: a text already translated in the same surroundings is not translated again. */
  private translated = new Map<string, Promise<TranslatedStatement[]>>()

  constructor(
    private io: ProjectIo,
    private database: string,
  ) {}

  private translate(script: string, context: object): Promise<TranslatedStatement[]> {
    const key = JSON.stringify([script, context])
    let hit = this.translated.get(key)
    if (!hit) {
      if (this.translated.size > 1000) this.translated.clear()
      this.translated.set(key, (hit = this.io.translate(script, context)))
      hit.catch(() => this.translated.delete(key))
    }
    return hit.then((r) => structuredClone(r))
  }

  private async rows(sql: string): Promise<Record<string, unknown>[]> {
    return (await this.io.query(sql)).toArray().map((r) => r.toJSON() as Record<string, unknown>)
  }

  private async inTransaction(): Promise<boolean> {
    // two reads of the transaction id agree only inside a transaction (src/db/engine.ts)
    try {
      const txid = async () => (await this.io.query('SELECT txid_current() AS t')).getChildAt(0)?.get(0)
      return (await txid()) === (await txid())
    } catch {
      return true
    }
  }

  private async context(): Promise<object> {
    const columns: Record<string, Record<string, string>> = {}
    const cols = (await this.rows(IDENTITY_COLUMNS_SQL)) as unknown as (ColumnRow & { data_type: string })[]
    for (const r of cols) (columns[`${r.schema_name}.${r.table_name}`.toLowerCase()] ??= {})[String(r.column_name).toLowerCase()] = String(r.data_type)
    return {
      ints: true,
      ci: true,
      columns,
      identity: identityTables(cols),
      ...fkContext((await this.rows(FK_CONSTRAINTS_SQL)) as unknown as ConstraintRow[], (await this.rows(FK_COMMENTS_SQL)) as unknown as CommentRow[]),
      inTransaction: false,
      databases: [this.database],
      ...(this.session.current ? { database: this.session.current } : {}),
    }
  }

  /** An empty database: tables, triggers and an open transaction of the run before are gone. */
  private async empty() {
    if (this.opened && (await this.inTransaction())) await this.io.query('ROLLBACK').catch(() => {})
    const engine: DatabaseEngine = {
      rows: async (sql) => (await this.rows(sql)).map((r) => Object.values(r)),
      inTransaction: () => this.inTransaction(),
    }
    if (!this.opened) await this.io.query("SET default_collation = 'NOCASE'")
    this.opened = true
    this.session = { current: null }
    await this.io.query(searchPathSql(null)).catch(() => {}) // Lab's demo schemas are not in this engine
    const temps = (await this.rows('SELECT table_name FROM duckdb_tables() WHERE temporary')).map((r) => String(r.table_name))
    for (const t of temps) await this.io.query(`DROP TABLE IF EXISTS temp.main."${t.replace(/"/g, '""')}"`).catch(() => {})
    await this.io.query(`DELETE FROM ${ROUTINES_TABLE}`).catch(() => {})
    await runDatabaseOp({ op: 'drop', name: this.database, ifExists: true }, this.session, engine)
    await runDatabaseOp({ op: 'create', name: this.database, ifExists: false }, this.session, engine)
    await runDatabaseOp({ op: 'use', name: this.database, ifExists: false }, this.session, engine)
  }

  /** Runs a T-SQL script as a T-SQL tab does. Throws ProjectStopped after Stop. */
  async run(script: string): Promise<ScriptRun> {
    let context: object | null = null
    const r = await runTsqlScript(script, {
      translate: async (sql, vars) => this.translate(sql, { ...(context ??= await this.context()), vars }),
      query: async (sql): Promise<QueryResult> => {
        const table = await this.io.query(sql)
        return {
          columns: table.schema.fields.map((f) => f.name),
          rowCount: table.numRows,
          get: (row, col) => {
            const v = table.getChildAt(col)?.get(row)
            return typeof v === 'bigint' ? Number(v) : v
          },
          table,
        }
      },
      stopped: () => this.io.stopped(),
      loopRounds: true,
      inTransaction: () => this.inTransaction(),
      schemaChanged: () => {
        context = null
      },
      database: this.session,
    })
    if (this.io.stopped()) throw new ProjectStopped('Stopped.')
    const errors = r.messages.filter((m) => m.kind === 'error').map((m) => m.text)
    if (r.stoppedBy && !errors.some((e) => e.includes(r.stoppedBy!))) errors.push(r.stoppedBy)
    const shown = r.results[r.results.length - 1]?.table as Table | undefined
    return { table: shown ? resultRows(shown) : null, errors, trace: r.trace }
  }

  private seeds = new Map<string, string>()

  /** The setup script as one DuckDB script (as the exam page builds its library): every case starts with it. */
  private async seed(setup: string): Promise<string> {
    let sql = this.seeds.get(setup)
    if (sql === undefined) {
      const statements = await this.translate(setup, await this.context())
      const bad = statements.find((s) => s.error)
      if (bad) throw new Error(`The tables could not be made: ${bad.error}`)
      this.seeds.set(setup, (sql = examSeedSql(statements).join(';\n')))
    }
    return sql
  }

  /** The tables as the project starts, with these triggers on them. Throws when one of them can't be made. */
  async fresh(setup: string, triggers: readonly string[]) {
    await this.empty()
    await this.io.query(await this.seed(setup))
    for (const sql of triggers) {
      const r = await this.run(sql)
      if (r.errors.length) throw new Error(r.errors.join('\n'))
    }
  }

  /** What `look` shows on fresh tables before the statement of a case: for "Run this case". */
  async before(project: TriggerProject, triggers: readonly string[], c: ProjectCase): Promise<(string | number | null)[][]> {
    await this.fresh(project.setup, triggers)
    const look = await this.run(c.look)
    if (look.errors.length) throw new Error(look.errors.map(errorText).join('\n'))
    return look.table?.rows ?? []
  }

  /** One case on fresh tables. An error of the statement is part of the answer, never thrown. */
  async runCase(project: TriggerProject, triggers: readonly string[], c: ProjectCase): Promise<CaseResult> {
    await this.fresh(project.setup, triggers)
    const done = await this.run(c.do)
    const errors = done.errors.map(errorText)
    if (await this.inTransaction()) {
      await this.io.query('ROLLBACK').catch(() => {})
      errors.push('A transaction was still open at the end.')
    }
    const look = await this.run(c.look)
    if (look.errors.length) errors.push(...look.errors.map(errorText))
    const rows = look.table?.rows ?? []
    // a case that must be refused: the statement has its error, and nothing else went wrong
    const asExpected = c.fails ? done.errors.length > 0 && errors.length === done.errors.length : !errors.length
    return { id: c.id, ok: asExpected && rowsText(rows) === c.expect, rows, errors, trace: done.trace }
  }

  /** Makes the student's trigger on fresh tables and says what stops it from being checked; null when Check can go on. */
  async tryDraft(project: TriggerProject, others: readonly string[], draft: string, step: ProjectStep): Promise<DraftProblem | null> {
    const { trigger, script } = step
    const table = stepTable(step)
    const early = draftProblem(draft, trigger, table, script)
    if (early) return early
    await this.fresh(project.setup, others)
    const before = await this.dataNow(project)
    const r = await this.run(draft)
    if (r.errors.length) return { kind: 'error', title: script ? 'Your script stops with an error' : 'The trigger could not be created', text: r.errors.map(errorText).join('\n') }
    if (script) return null
    const made = (await this.rows(`SELECT key, parent FROM ${ROUTINES_TABLE} WHERE coalesce(parent, '') <> ''`)).map((m) => ({ name: last(m.key), table: last(m.parent) }))
    const mine = made.find((m) => m.name === trigger)
    if (!mine) return { kind: 'name', title: `There is no trigger called ${trigger} yet`, text: `This step checks a trigger with exactly this name: ${trigger}.` }
    if (mine.table.toLowerCase() !== table.toLowerCase()) return { kind: 'table', title: `Your trigger is on ${mine.table}`, text: `The rule is about ${table}: write ON ${table}.` }
    if ((await this.dataNow(project)) !== before)
      return { kind: 'data', title: 'Your code also changes the tables', text: 'Leave only the trigger in the editor. Check runs the statements of the cases itself, each on fresh tables.' }
    return null
  }

  private async dataNow(project: TriggerProject): Promise<string> {
    const out: string[] = []
    for (const t of project.tables) out.push(JSON.stringify((await this.run(`SELECT * FROM ${t.name}`)).table?.rows ?? 'gone'))
    return out.join('\n')
  }
}
