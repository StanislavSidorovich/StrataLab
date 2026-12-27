// The rows of the command of "Guess first" (src/core/commandRows.ts), where no time line shows them: number, who, what is
// written, when, the status. From the project's own rows.
import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { commandOf, commandQueries, commandTable, writtenRows, type CommandTable, type Rows } from '../../core/commandRows'
import { namesOf } from '../../core/projectNames'
import { setupTables } from '../../core/projectSchema'
import type { TriggerProject } from '../../data/triggerProject/types'
import { withProjectDb } from './projectEngine'

const kept = new Map<string, CommandTable | null>()

const SAY = { insert: 'The rows the command sends', update: 'The rows the command changes: now → as written', delete: 'The rows the command removes' }

export function CommandRows({ project, statement }: { project: TriggerProject; statement: string }) {
  const command = commandOf(statement)
  const key = JSON.stringify([project.id, project.setup.length, statement])
  const [, setTurn] = useState(0)
  const [loading, setLoading] = useState(false)
  const load = useCallback(() => {
    const command = commandOf(statement)
    const tables = setupTables(project.setup)
    const q = command && commandQueries(command, tables)
    if (!command || !q || kept.has(key)) return
    setLoading(true)
    withProjectDb(project.database, async (db) => {
      await db.fresh(project.setup, [])
      const read = async (sql: string): Promise<Rows> => {
        const r = await db.run(sql)
        if (!r.table) throw new Error(r.errors.join('\n'))
        return r.table
      }
      const before = await read(q.all)
      const picked = q.picked ? (await read(q.picked)).rows : null
      const names: Record<string, Map<string, string>> = {}
      for (const [column, sql] of Object.entries(q.names)) names[column] = namesOf((await read(sql)).rows)
      const table = tables.find((t) => t.name.toLowerCase() === command.table.toLowerCase())!
      // a row the command sends may clash with one that is there, which is for the trigger to stop: show it as written
      if ((await db.run(statement)).errors.length) return writtenRows(command, table, statement, names)
      return commandTable(command, table, before, await read(q.all), picked, names)
    }, () => {}).catch(() => null).then((t) => { kept.set(key, t); setTurn((n) => n + 1) }).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    // a phone waits for the first tap: the engine is a second copy in memory
    if (window.innerWidth >= 768) load()
  }, [load])
  if (!command) return null
  const table = kept.get(key)
  if (table === null) return null
  if (!table) return (
    <button type="button" className="mk-btn" onClick={load} disabled={loading} data-testid="command-show">
      {loading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} Show the rows
    </button>
  )
  return (
    <figure className="tp-command">
      <figcaption className="mk-muted">{SAY[table.kind]}</figcaption>
      <div className="mk-tablewrap" tabIndex={0} role="group" aria-label={SAY[table.kind]}>
        <table className="mk-table" data-testid="command-rows">
          <thead><tr>{table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.key}>{r.cells.map((c, i) => <td key={i}>{c.was !== undefined && <><s className="mk-muted">{c.was ?? 'NULL'}</s> → </>}{c.value === null ? <span className="tp-null">NULL</span> : c.value}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
