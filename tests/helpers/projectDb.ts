// The trigger project's engine in Node: Pyodide with translate.py and a DuckDB-WASM of its own, driven by the same class as the page
// (src/db/projectRun.ts). Used by tests/triggerProject.test.ts.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import type { Table } from 'apache-arrow'
import { loadPyodide } from 'pyodide'
import { foldKeys } from '../../src/core/pdScript'
import { ProjectDb } from '../../src/db/projectRun'
import { SQLGLOT_VERSION, type TranslatedStatement } from '../../src/dialects/tsql'

const require = createRequire(import.meta.url)

export async function openProjectDb(database: string): Promise<ProjectDb> {
  const py = await loadPyodide()
  py.unpackArchive(new Uint8Array(readFileSync(`public/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl`)), 'wheel')
  py.runPython(readFileSync('src/dialects/translate.py', 'utf8'))
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs')
  const dist = resolve('node_modules/@duckdb/duckdb-wasm/dist')
  const db = await duckdb.createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME)
  await db.instantiate()
  const conn = db.connect() as { query: (sql: string) => Table }
  return new ProjectDb(
    {
      translate: async (script, context) => {
        py.globals.set('_script', script)
        py.globals.set('_ctx', JSON.stringify(context))
        return foldKeys(JSON.parse(py.runPython('import json\njson.dumps(translate(_script, context=json.loads(_ctx)))'))) as TranslatedStatement[]
      },
      query: async (sql) => conn.query(sql),
      stopped: () => false,
    },
    database,
  )
}
