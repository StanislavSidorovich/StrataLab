// Python tabs (stage 7), page side: starts the Python worker, runs a tab's cells one at a time,
// fetching from DuckDB the tables each cell names before it runs (src/core/pyCells.ts), and the
// ones named at run time when the worker asks (JSPI). One Python session for every Python tab;
// Stop and Restart end the worker, so the next run starts a fresh one.
import type { Table } from 'apache-arrow'
import { query } from '../db/engine'
import { callKey, labCalls, tableSql, type LabCall } from '../core/pyCells'
import { readsName } from '../core/dmCode'
import { sqlUrlRefusal } from '../core/sqlUrlGuard'
import { EXTRA_WHEELS, PYODIDE_DIR, STARTUP_PACKAGES, pyodideCdn, type PackageSize } from '../core/python'
import { arrowFromFrame, frameFromArrow, transferables, type PyFrame } from './columns'
import type { CellResult, FromWorker, Given, ToWorker } from './pythonWorker'

/** Whether the site serves the packages under pyodide/ (all of them), and Pyodide's version (vite.config.ts). */
declare const __OWN_PYTHON_PACKAGES__: boolean
declare const __PYODIDE_VERSION__: string
/** Module name → Pyodide package, for the packages the site serves (src/core/python.ts servedImports). */
declare const __PYTHON_IMPORTS__: Record<string, string>
/** The package files under pyodide/ (none when the site doesn't serve them). */
declare const __PYTHON_FILES__: string[]
/** Each package's size on disk and what it needs, and Pyodide's core files' size: the download bar's totals. */
declare const __PYTHON_SIZES__: Record<string, PackageSize>
declare const __PYTHON_CORE_BYTES__: number

export type KernelState = { status: 'off' } | { status: 'loading'; text: string; bytes?: { loaded: number; total: number | null } } | { status: 'ready'; version: string; jspi: boolean } | { status: 'error'; error: string }

let worker: Worker | null = null
let started: Promise<void> | null = null
let listener: ((s: KernelState) => void) | null = null
let count = 0
const pending = new Map<number, { resolve: (r: CellResult) => void; reject: (e: Error) => void }>()
let nextId = 0
let readyState: KernelState | null = null

/** Hears about the session starting, failing, and what is downloading. */
export function onKernelState(fn: (s: KernelState) => void) {
  listener = fn
}

const say = (s: KernelState) => listener?.(s)

function siteBase(): URL {
  return new URL('.', document.baseURI)
}

/** Starts Python (once per session): Pyodide, numpy and pandas, and lab.py. */
export function startKernel(): Promise<void> {
  if (started) return started
  const w = new Worker(new URL('./pythonWorker.ts', import.meta.url), { type: 'module' })
  worker = w
  count = 0
  started = new Promise<void>((resolve, reject) => {
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const msg = e.data
      // An empty progress line: the downloads a cell needed are done.
      if (msg.type === 'progress') say(msg.text || !readyState ? { status: 'loading', text: msg.text || 'Starting Python', bytes: msg.bytes } : readyState)
      else if (msg.type === 'ready') {
        readyState = { status: 'ready', version: msg.version, jspi: msg.jspi }
        say(readyState)
        resolve()
        warmCache()
      } else if (msg.type === 'failed') {
        say({ status: 'error', error: msg.error })
        reject(new Error(msg.error))
        stopKernel(false)
      } else if (msg.type === 'result') {
        pending.get(msg.id)?.resolve(msg.result)
        pending.delete(msg.id)
      } else if (msg.type === 'fetch') void answerFetch(w, msg.fid, { kind: msg.kind, arg: msg.arg })
    }
    w.onerror = (e) => {
      const error = e.message || 'Python stopped unexpectedly'
      for (const p of pending.values()) p.reject(new Error(error))
      pending.clear()
      reject(new Error(error))
      // The next run starts a new worker rather than waiting on this one.
      stopKernel(false)
      say({ status: 'error', error })
    }
  })
  const base = siteBase()
  const indexURL = new URL(`${PYODIDE_DIR}/`, base).href
  const own = __OWN_PYTHON_PACKAGES__
  const init: ToWorker = {
    type: 'init',
    indexURL,
    packageBaseUrl: own ? indexURL : pyodideCdn(__PYODIDE_VERSION__),
    startup: [...STARTUP_PACKAGES],
    imports: __PYTHON_IMPORTS__,
    sizes: __PYTHON_SIZES__,
    coreBytes: __PYTHON_CORE_BYTES__,
    extra: EXTRA_WHEELS.map((x) => ({ module: x.module, url: own ? new URL(x.file, indexURL).href : x.url, needs: x.needs })),
  }
  say({ status: 'loading', text: 'Downloading Python' })
  w.postMessage(init)
  return started
}

/**
 * Once Python is up, the packages not downloaded yet (matplotlib, seaborn…) are fetched in the
 * background, one at a time, so the service worker keeps them: Python tabs then work offline in full
 * after their first use, not only with what that first session imported. Production only (the
 * service worker), once per page.
 */
let warmed = false
function warmCache() {
  if (warmed || !__PYTHON_FILES__.length || !navigator.serviceWorker?.controller) return
  warmed = true
  const dir = new URL(`${PYODIDE_DIR}/`, siteBase())
  setTimeout(async () => {
    for (const f of __PYTHON_FILES__)
      try {
        // Through the service worker, which stores what it hasn't got; the body is read to the end.
        await (await fetch(new URL(f, dir), { priority: 'low' } as RequestInit)).arrayBuffer()
      } catch {
        return // offline or gone: the next visit tries again
      }
  }, 5000)
}

/** Ends the Python session (Stop, Restart): its variables are gone; the next run starts a new one. */
export function stopKernel(tell = true) {
  worker?.terminate()
  worker = null
  started = null
  readyState = null
  sent.clear()
  for (const p of pending.values()) p.reject(new Error(STOPPED_PY))
  pending.clear()
  if (tell) say({ status: 'off' })
}

export const STOPPED_PY = 'Stopped: Python was restarted, so its variables are gone. Run the cells again.'

export const kernelRunning = () => worker !== null

/** A table or query result for Python, or the DuckDB error it gave. */
async function fetchFrame(c: LabCall): Promise<PyFrame | { error: string }> {
  try {
    const sql = c.kind === 'table' ? tableSql(c.arg) : c.arg
    // DuckDB is outside the Python worker's network lock: a statement naming another site never runs.
    const refused = sqlUrlRefusal(sql, location.origin)
    if (refused) return { error: refused }
    const table = await query(sql)
    return frameFromArrow(table)
  } catch (e) {
    return { error: String(e instanceof Error ? e.message : e) }
  }
}

async function answerFetch(w: Worker, fid: number, c: LabCall) {
  const frame = await fetchFrame(c)
  w.postMessage({ type: 'fetched', fid, frame } satisfies ToWorker, 'error' in frame ? [] : transferables(frame))
}

/** A DataFrame a cell showed: its first rows (the grid's limit) and how many it had. */
export interface ShownFrame {
  at: number
  table: Table
  total: number
}

export interface RanCell {
  count: number
  result: CellResult
  /** every DataFrame the cell showed, as an Arrow table (at most ROW_LIMIT rows), by its place in the outputs */
  frames: ShownFrame[]
  saves: { name: string; table: Table }[]
  /** on the practice page: the cell's last line as a table to compare */
  answer: Table | null
}

/** Runs one cell: fetches what it names, then runs it in the session. `line`: where it starts in the tab. */
export function runCell(code: string, line: number, names: string[]): Promise<RanCell> {
  return run(code, line, names)
}

/** The variables of the practice books already in the session. */
const sent = new Set<string>()
let bookQueue: Promise<unknown> = Promise.resolve()

/** A file of the site as a table's text: fetched once, when a cell first names it. */
async function fileText(name: string, path: string): Promise<{ csv: string }> {
  const res = await fetch(new URL(path, siteBase())).catch(() => null)
  const csv = res?.ok ? await res.text() : ''
  if (!csv) throw new Error(`The ${name} table could not be loaded. Connect to the internet once, then it also works offline.`)
  return { csv }
}

/**
 * Runs a cell of a practice page on a clean start, with the book's tables ready as variables: `tables` from
 * DuckDB (short name → table), `files` from the site (name → path, only when the cell names it). One at a time:
 * a Check runs the learner's cell, then the answer's.
 */
export function runBookCell(code: string, tables: Record<string, string>, names: string[], files: Record<string, string> = {}): Promise<RanCell> {
  const go = async () => {
    await startKernel()
    const given: Record<string, Given> = {}
    for (const [name, table] of Object.entries(tables)) if (!sent.has(name)) given[name] = await fetchFrame({ kind: 'table', arg: table })
    for (const [name, path] of Object.entries(files)) if (!sent.has(name) && readsName(code, name)) given[name] = await fileText(name, path)
    const ran = await run(code, 1, names, given, true)
    // A cell that never ran left the tables unsent: they go with the next one.
    if (!ran.result.skipped) for (const [name, f] of Object.entries(given)) if (!('error' in f)) sent.add(name)
    return ran
  }
  const next = bookQueue.then(go, go)
  bookQueue = next.catch(() => {})
  return next
}

async function run(code: string, line: number, names: string[], given: Record<string, Given> = {}, practice = false): Promise<RanCell> {
  await startKernel()
  const w = worker!
  const fetched: Record<string, Given> = { ...given }
  for (const c of labCalls(code)) fetched[callKey(c)] = await fetchFrame(c)
  const id = ++nextId
  const n = ++count
  const result = await new Promise<CellResult>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    const msg: ToWorker = { type: 'run', id, code, line, count: n, fetched, names, practice }
    w.postMessage(msg, Object.values(fetched).flatMap((f) => ('error' in f || 'csv' in f ? [] : transferables(f))))
  })
  return {
    count: n,
    result,
    frames: result.frames.map((f) => ({ at: f.at, table: arrowFromFrame(f.frame), total: f.frame.total ?? f.frame.rows })),
    saves: result.saves.map((s) => ({ name: s.name, table: arrowFromFrame(s.frame) })),
    answer: result.answer ? arrowFromFrame(result.answer) : null,
  }
}
