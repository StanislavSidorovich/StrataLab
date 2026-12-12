import { useState } from 'react'
import { AlertTriangle, ArrowLeftRight, ChartColumn, ChevronDown, ClipboardCopy, Download, History, Lightbulb, ListTree, Loader2, MessageSquareText, Search, Sparkles, TableProperties, Trash2, X } from 'lucide-react'
import { ChartView } from './Chart'
import { DataGrid } from './DataGrid'
import { PlanView } from './PlanView'
import { PythonOutput } from './PythonOutput'
import { EngineLoading } from './EngineLoading'
import { Menu, type MenuItem } from './Menu'
import { STOPPED, aiIsReady, askAiFromError, clearHistory, setNextRowLimit, openFromHistory, ownTables, runSql, saveResultAsTable, setResultView, setTabDialect, tabDialect, useLab } from './store'
import { historyDay, searchHistory } from '../core/history'
import { TranslationView } from './TranslationView'
import { UnsupportedLink } from './TsqlSupport'
import { sideBySide } from '../core/diff'
import { splitError } from '../core/dialect'
import { tableNameFrom } from '../core/sql'
import { limitLabel, moreLimits, safeToRerun } from '../core/rowLimit'
import { exportResultCsv, exportResultJson, exportResultParquet, exportResultXlsx } from '../db/export'
import { formatterFor } from '../db/format'
import { TriggerTrace } from './TriggerTrace'
import type { Table } from 'apache-arrow'

/** Copies rows (all by default) and columns of a result as tab-separated text, which pastes into Excel as cells. */
function copyAsTsv(table: Table, { header = true, rows = [0, table.numRows], cols }: { header?: boolean; rows?: [number, number]; cols?: number[] } = {}) {
  const fields = table.schema.fields
  const which = cols ?? fields.map((_, i) => i)
  const fmt = fields.map(formatterFor)
  const cell = (v: unknown) => String(v ?? '').replace(/[\t\n]/g, ' ')
  const lines = header ? [which.map((i) => fields[i].name).join('\t')] : []
  const end = Math.min(rows[1], rows[0] + 100_000)
  for (let r = rows[0]; r < end; r++) lines.push(which.map((i) => cell(fmt[i](table.getChildAt(i)?.get(r)))).join('\t'))
  void navigator.clipboard.writeText(lines.join('\n'))
}

/** Save as table: asks for a name (the tab's title, as a table name), and before replacing a table. */
function saveAsTable(table: Table, title: string) {
  const name = prompt('Save the result as a table named', tableNameFrom(title))?.trim()
  if (!name) return
  const same = ownTables(useLab.getState().tables).find((t) => t.name.toLowerCase() === name.toLowerCase())
  if (same?.kind === 'view') return alert(`${same.name} is a view: choose another name.`)
  if (same && !confirm(`Replace the table ${same.name} (${same.rows?.toLocaleString() ?? '?'} rows) with this result?`)) return
  void saveResultAsTable(table, name, !!same)
}

export function Results() {
  const activeTab = useLab((s) => s.activeTab)
  const res = useLab((s) => s.results[s.activeTab])
  const title = useLab((s) => s.tabs.find((t) => t.id === s.activeTab)?.title ?? 'result')
  const log = useLab((s) => s.log)
  const dialect = useLab((s) => tabDialect(s.tabs.find((t) => t.id === s.activeTab)))
  const translation = useLab((s) => s.translations[s.activeTab])
  const stored = useLab((s) => s.resultView)
  const view = (stored === 'translation' && dialect !== 'tsql') || (stored === 'plan' && dialect === 'python') || (stored === 'table' && dialect !== 'python') ? 'result' : stored
  // The view that shows the grid, with its row count and Copy / Export / Save: DataFrame in Python tabs, Result elsewhere.
  const gridView = dialect === 'python' ? 'table' : 'result'
  const changes = translation?.status === 'done' ? translation.statements.reduce((n, st) => n + (st.target == null ? 1 : sideBySide(st.source, st.target).changes), 0) : null
  const views =
    dialect === 'tsql'
      ? (['result', 'chart', 'plan', 'translation', 'messages', 'history'] as const)
      : dialect === 'python'
        ? (['result', 'table', 'chart', 'messages', 'history'] as const)
        : (['result', 'chart', 'plan', 'messages', 'history'] as const)
  const fileName = title.replace(/[^\w-]+/g, '_').toLowerCase()

  return (
    <div className="h-full flex flex-col" style={{ background: 'var(--panel)' }} key={activeTab}>
      <div className="result-bar flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2 shrink-0" style={{ borderBottom: '1px solid var(--line)', height: 36 }}>
        {/* On a phone the views scroll sideways inside the bar, never the page. */}
        <div className="result-views flex items-center gap-0.5 sm:gap-1 min-w-0 overflow-x-auto">
        {views.map((v) => (
          <button
            key={v}
            className="px-2 sm:px-3 py-1.5 rounded-md flex items-center gap-1.5 whitespace-nowrap"
            style={view === v ? { background: 'var(--panel-2)', fontWeight: 600 } : { color: 'var(--muted)' }}
            onClick={() => setResultView(v)}
          >
            {v === 'result' && (dialect === 'python' ? <span title="Every cell's output in one column: printed text, values, figures, errors">Output</span> : 'Result')}
            {v === 'table' && (
              <span className="flex items-center gap-1.5" title="A DataFrame on the whole pane: the last one a cell showed, or the one you opened from Output" aria-label="DataFrame">
                <TableProperties size={13} /> <span className="hidden sm:inline">DataFrame</span>
              </span>
            )}
            {v === 'chart' && (
              <span className="flex items-center gap-1.5" title="The result as bars, a line or a scatter" aria-label="Chart">
                <ChartColumn size={13} /> <span className="hidden sm:inline">Chart</span>
              </span>
            )}
            {v === 'plan' && (
              <span className="flex items-center gap-1.5" title="The query plan: how the database runs the query (Explain)" aria-label="Plan">
                <ListTree size={13} /> <span className="hidden sm:inline">Plan</span>
              </span>
            )}
            {v === 'translation' && (
              <>
                <ArrowLeftRight size={13} /> <span className="hidden sm:inline">T-SQL → </span>DuckDB{changes != null && ` (${changes})`}
              </>
            )}
            {v === 'messages' && (
              <span className="flex items-center gap-1.5" title="Every query and import of this visit" aria-label="Messages">
                <MessageSquareText size={13} className="sm:hidden" />
                <span className="hidden sm:inline">Messages</span>
                {log.length > 0 && <span className="hidden sm:inline">({log.length})</span>}
              </span>
            )}
            {v === 'history' && (
              <span className="flex items-center gap-1.5" title="Queries you ran, kept in this browser between visits" aria-label="History">
                <History size={13} /> <span className="hidden sm:inline">History</span>
              </span>
            )}
          </button>
        ))}
        </div>
        <div className="flex-1" />
        {view === gridView && res?.status === 'done' && res.table && res.table.numCols > 0 && (
          <>
            <span style={{ color: 'var(--muted)' }} className="ml-1 mr-1 whitespace-nowrap" title={`${res.table.numRows.toLocaleString()}${res.more ? '+' : ''} rows · ${res.ms?.toFixed(0)} ms`}>
              {res.table.numRows.toLocaleString()}
              {res.more && '+'}
              <span className="hidden sm:inline"> rows · {res.ms?.toFixed(0)} ms</span>
            </span>
            <ResultActions table={res.table} title={title} fileName={fileName} cut={res.more ? res.table.numRows : null} />
          </>
        )}
      </div>
      <div className="flex-1 min-h-0">
        {view === 'history' ? <HistoryView /> : view === 'plan' ? <PlanView /> : view === 'messages' ? <Messages /> : view === 'translation' ? <TranslationView /> : view === 'table' ? <PythonTable /> : view === 'chart' && res?.status === 'done' && res.table && res.table.numRows > 0 ? <ChartView table={res.table} tabId={activeTab} fileName={fileName} /> : <ResultBody />}
      </div>
    </div>
  )
}

/** Copy ▾, Export ▾ and Save as table, over the result grid. */
function ResultActions({ table, title, fileName, cut }: { table: Table; title: string; fileName: string; cut: number | null }) {
  const [open, setOpen] = useState<'copy' | 'export' | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const copy = (header: boolean) => (copyAsTsv(table, { header }), setCopied(true), setTimeout(() => setCopied(false), 1500))
  const exportAs = (fn: () => void | Promise<void>) => async () => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      useLab.setState({ importError: `Could not export the result: ${String(e instanceof Error ? e.message : e)}` })
    } finally {
      setBusy(false)
    }
  }
  const copyItems: MenuItem[] = [
    ['Copy with headers', () => copy(true)],
    ['Copy without headers', () => copy(false)],
  ]
  const exportItems: MenuItem[] = [
    ...(cut ? [[`The ${cut.toLocaleString()} rows shown`, () => {}, { disabled: true }] as MenuItem, 'separator' as const] : []),
    ['CSV (.csv)', exportAs(() => exportResultCsv(table, fileName))],
    ['Excel (.xlsx)', exportAs(() => exportResultXlsx(table, fileName))],
    ['JSON (.json)', exportAs(() => exportResultJson(table, fileName))],
    ['Parquet (.parquet, for pandas)', exportAs(() => exportResultParquet(table, fileName))],
  ]
  const close = () => setOpen(null)
  return (
    <>
      <div className="relative">
        <button className="btn btn-ghost" onClick={() => setOpen(open === 'copy' ? null : 'copy')} title="Copy as a table to paste into Excel; right-click a cell to copy one value, its row or its column" aria-label="Copy" aria-haspopup="menu">
          <ClipboardCopy size={14} /> <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          <ChevronDown size={12} />
        </button>
        {open === 'copy' && <Menu items={copyItems} close={close} label="Copy" />}
      </div>
      <div className="relative">
        <button className="btn btn-ghost" onClick={() => setOpen(open === 'export' ? null : 'export')} title="Download the result as CSV, Excel, JSON or Parquet" aria-label="Export" aria-haspopup="menu" disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} <span className="hidden sm:inline">Export</span>
          <ChevronDown size={12} />
        </button>
        {open === 'export' && <Menu items={exportItems} close={close} label="Export" />}
      </div>
      <button className="btn btn-ghost" onClick={() => saveAsTable(table, title)} title="Save the result as a new table (it stays when the tab is closed)" aria-label="Save as table">
        <TableProperties size={14} /> <span className="hidden md:inline">Save as table</span>
      </button>
    </>
  )
}

/** Right-click on a cell: copy that value, its row, its column, or the whole result. */
function CellMenu({ table, row, col, at, close }: { table: Table; row: number; col: number; at: { x: number; y: number }; close: () => void }) {
  const name = table.schema.fields[col].name
  const items: MenuItem[] = [
    ['Copy value', () => copyAsTsv(table, { header: false, rows: [row, row + 1], cols: [col] })],
    [`Copy row ${row + 1}`, () => copyAsTsv(table, { header: false, rows: [row, row + 1] })],
    [`Copy column ${name}`, () => copyAsTsv(table, { header: false, cols: [col] })],
    'separator',
    ['Copy all with headers', () => copyAsTsv(table)],
    ['Copy all without headers', () => copyAsTsv(table, { header: false })],
  ]
  return <Menu items={items} close={close} at={at} label="Copy" />
}

/** A Python tab's DataFrame view: the last DataFrame a cell showed (or one opened from Output), on the whole pane. */
function PythonTable() {
  const res = useLab((s) => s.results[s.activeTab])
  const t = res?.table
  if (!t || t.numCols === 0)
    return <Empty text={res?.status === 'running' ? 'Running…' : 'No DataFrame yet. When a cell ends with a DataFrame (df.head(), df.groupby(…).sum()…) or calls display(df), it shows in Output, and the last one here on the whole pane.'} />
  return <GridWithMenu table={t} />
}

function ResultBody() {
  const res = useLab((s) => s.results[s.activeTab])
  const loading = useLab((s) => s.engine.status === 'loading')
  const dialect = useLab((s) => tabDialect(s.tabs.find((t) => t.id === s.activeTab)))
  const pgStarting = useLab((s) => s.postgres.status === 'loading')
  const translating = useLab((s) => s.translations[s.activeTab]?.status === 'loading')
  if (loading) return <EngineLoading />
  if (dialect === 'python') {
    if (!res) return <Empty text={'Run the cells to see their output here: Ctrl+Enter runs the cell at the cursor, Shift+Enter that cell and moves on, Ctrl+Shift+Enter (or F5) every cell. Tables come in with lab.table("name").'} />
    return <PythonOutput res={res} />
  }
  if (!res) return <Empty text={`Run a query to see its result here — Ctrl+Enter runs the statement at the cursor, F5 the whole tab.${dialect === 'tsql' ? ' It is translated to DuckDB first.' : dialect === 'postgres' ? ' It runs on PostgreSQL.' : ''}`} />
  if (res.status === 'running')
    return (
      <div className="h-full flex items-center justify-center gap-2 p-6 text-center" style={{ color: 'var(--muted)' }}>
        <Loader2 size={16} className="animate-spin shrink-0" />
        {dialect === 'postgres' && pgStarting
          ? 'Starting PostgreSQL: a ~10 MB download the first time, then from the browser’s cache…'
          : dialect === 'tsql' && translating
            ? 'Translating T-SQL to DuckDB: the translator (Python + sqlglot, ~12 MB) downloads once…'
            : dialect === 'postgres'
              ? 'Running…'
              : 'Running… Stop (or Esc in the editor) cancels it.'}
      </div>
    )
  if (res.status === 'error' && res.error === STOPPED) return <Empty text={`Stopped after ${((res.ms ?? 0) / 1000).toFixed(1)} s, before the query finished.`} />
  if (res.status === 'error') return <ErrorBox error={res.error!} hints={res.hints ?? []} />
  if (res.output)
    return (
      <div className="h-full flex flex-col">
        <ScriptOutput lines={res.output} full={!res.table && !res.trace} />
        {res.trace && (
          <div className={res.table ? 'shrink-0 overflow-auto' : 'flex-1 min-h-0 overflow-auto'} style={res.table ? { maxHeight: '35%' } : undefined}>
            <TriggerTrace trace={res.trace} />
          </div>
        )}
        {res.table && (
          <div className="flex-1 min-h-0">
            <DoneResult />
          </div>
        )}
      </div>
    )
  if (res.messages?.length)
    return (
      <div className="h-full flex flex-col">
        <ScriptErrors lines={res.messages} />
        <div className="flex-1 min-h-0">
          <DoneResult />
        </div>
      </div>
    )
  return <DoneResult />
}

/** T-SQL tab, a script the interpreter ran: SSMS's Messages (PRINT, "(n rows affected)", Msg … errors), above the last result set. */
function ScriptOutput({ lines, full }: { lines: { kind: 'info' | 'error'; text: string }[]; full: boolean }) {
  return (
    <div
      className="shrink-0 overflow-auto px-3 py-1.5 mono"
      style={{ maxHeight: full ? '100%' : '40%', flex: full ? 1 : undefined, fontSize: 12, borderBottom: '1px solid var(--line)' }}
      role="log"
      aria-label="Messages of the script"
    >
      {lines.map((l, i) => (
        <div key={i} className="whitespace-pre-wrap" style={{ color: l.kind === 'error' ? 'var(--danger)' : 'var(--text)', padding: '1px 0' }}>
          {l.text || ' '}
        </div>
      ))}
      <UnsupportedLink texts={lines.filter((l) => l.kind === 'error').map((l) => l.text)} />
    </div>
  )
}

/** T-SQL tab: the statements that failed while the script went on (SSMS's Messages), above the last result. */
function ScriptErrors({ lines }: { lines: string[] }) {
  const [head, ...rest] = lines
  return (
    <div className="shrink-0 overflow-auto px-3 py-1.5" style={{ maxHeight: '40%', background: 'var(--danger-soft, var(--warn-soft))', color: 'var(--danger, var(--warn-text))', fontSize: 12.5, borderBottom: '1px solid var(--line)' }} role="status">
      <div className="flex items-center gap-2">
        <AlertTriangle size={14} className="shrink-0" />
        <span>{head}</span>
      </div>
      {rest.map((l, i) => (
        <div key={i} className="mono whitespace-pre-wrap mt-1" style={{ fontSize: 12 }}>
          {l}
        </div>
      ))}
      <UnsupportedLink texts={lines} />
    </div>
  )
}

/** A finished run's result: the last table a statement returned, or “Done”. */
function DoneResult() {
  const res = useLab((s) => s.results[s.activeTab])!
  const t = res.table!
  if (t.numCols === 0 || (t.numRows === 0 && t.schema.fields.length === 1 && t.schema.fields[0].name === 'Count'))
    return <Empty text={`Done in ${res.ms?.toFixed(0)} ms.`} />
  if (t.numRows === 0)
    return (
      <div className="h-full flex flex-col">
        <div className="shrink-0" style={{ height: 48 }}>
          <DataGrid table={t} />
        </div>
        <Empty text="The query returned no rows." />
      </div>
    )
  if (res.more)
    return (
      <div className="h-full flex flex-col">
        <MoreRows />
        <div className="flex-1 min-h-0">
          <GridWithMenu table={t} />
        </div>
      </div>
    )
  return <GridWithMenu table={t} />
}

/**
 * Over a result cut at the row limit (src/core/rowLimit.ts): what was left out and how to see more.
 * A query that only reads runs again with the higher limit; a script that changes data is not run
 * again by itself (its changes would happen twice): the next Run uses the higher limit instead.
 */
function MoreRows() {
  const tabId = useLab((s) => s.activeTab)
  const res = useLab((s) => s.results[s.activeTab])
  const [armed, setArmed] = useState<number | null>(null)
  if (!res?.table || !res.sql) return null
  const shown = res.table.numRows.toLocaleString()
  const rerun = safeToRerun(res.sql)
  const show = (limit: number) => {
    if (rerun) void runSql(tabId, res.sql!, limit)
    else (setNextRowLimit(tabId, limit), setArmed(limit))
  }
  return (
    <div className="shrink-0 flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)', fontSize: 12.5 }} role="status">
      <AlertTriangle size={14} className="shrink-0" />
      <span className="mr-1">
        The first {shown} rows: the query returned more.{' '}
        {armed != null ? `The next Run of this tab shows ${limitLabel(armed)}.` : rerun ? 'Add a WHERE or LIMIT, or show more:' : 'This script changes data, so it is not run again by itself. Show more on the next Run:'}
      </span>
      {armed == null &&
        moreLimits(res.limit ?? res.table.numRows).map((n) => (
          <button key={n} className="btn" style={{ padding: '2px 8px' }} onClick={() => show(n)} title={Number.isFinite(n) ? `Run again and bring in up to ${limitLabel(n)} rows` : 'Run again and bring in every row: a very large result can slow the tab down'}>
            {Number.isFinite(n) ? `Up to ${limitLabel(n)}` : 'All rows'}
          </button>
        ))}
    </div>
  )
}


function GridWithMenu({ table }: { table: Table }) {
  const [menu, setMenu] = useState<{ row: number; col: number; at: { x: number; y: number } } | null>(null)
  return (
    <>
      <DataGrid table={table} onCellMenu={(row, col, at) => setMenu({ row, col, at })} />
      {menu && <CellMenu table={table} {...menu} close={() => setMenu(null)} />}
    </>
  )
}

function ErrorBox({ error, hints }: { error: string; hints: { id: string; found: string; use: string }[] }) {
  const { kind, text } = splitError(error)
  const tab = useLab((s) => s.tabs.find((t) => t.id === s.activeTab))
  const aiReady = useLab(aiIsReady)
  // The hints said “this is T-SQL”: run the tab as T-SQL, translated to DuckDB.
  const runAsTsql = () => {
    if (!tab) return
    setTabDialect(tab.id, 'tsql')
    setResultView('translation')
    void runSql(tab.id, tab.sql)
  }
  return (
    <div className="h-full overflow-auto p-4 space-y-3">
      <div className="rounded-lg p-3 flex gap-3" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
        <AlertTriangle size={18} className="shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold mb-1">{kind}</div>
          <pre className="mono whitespace-pre-wrap" style={{ fontSize: 12.5 }}>{text}</pre>
          {tabDialect(tab) === 'tsql' && <UnsupportedLink texts={[error]} />}
          {aiReady && error !== STOPPED && (
            <button
              type="button"
              className="btn mt-2"
              style={{ color: 'var(--text)', background: 'var(--panel)' }}
              onClick={() => askAiFromError(error)}
              title="Open the AI helper and ask why this statement failed"
            >
              <Sparkles size={13} style={{ color: 'var(--accent)' }} /> Ask AI why this failed
            </button>
          )}
        </div>
      </div>
      {hints.length > 0 && (
        <div className="rounded-lg p-3" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
          <div className="flex items-center gap-2 font-semibold mb-2">
            <Lightbulb size={16} /> Looks like SQL Server (T-SQL). Quaera Lab speaks DuckDB, close to PostgreSQL:
          </div>
          <ul className="space-y-1">
            {hints.map((h) => (
              <li key={h.id}>
                <code className="mono">{h.found}</code> → <code className="mono">{h.use}</code>
              </li>
            ))}
          </ul>
          <button className="btn mt-3" onClick={runAsTsql} title="Switch this tab to T-SQL: it is translated to DuckDB before it runs, and you see both side by side">
            <ArrowLeftRight size={13} /> Run this tab as T-SQL (translated to DuckDB)
          </button>
        </div>
      )}
    </div>
  )
}

function Messages() {
  const log = useLab((s) => s.log)
  if (!log.length) return <Empty text="Nothing yet: every query and import is listed here." />
  return (
    <div className="h-full overflow-auto mono" style={{ fontSize: 12 }}>
      {log.map((e, i) => (
        <div key={i} className="flex gap-3 px-3 py-1.5" style={{ borderBottom: '1px solid var(--line)' }}>
          <span style={{ color: 'var(--muted)' }}>{new Date(e.at).toLocaleTimeString()}</span>
          <span style={{ color: e.ok ? 'var(--accent)' : 'var(--danger)' }}>{e.ok ? '✓' : '✗'}</span>
          <span className="truncate flex-1" title={e.sql}>{e.sql.replace(/\s+/g, ' ').slice(0, 120)}</span>
          <span style={{ color: e.ok ? 'var(--muted)' : 'var(--danger)' }}>{e.text}</span>
        </div>
      ))}
    </div>
  )
}

const DIALECT_LABEL: Record<string, string> = { tsql: 'T-SQL', postgres: 'PostgreSQL' }

/** Queries run from tabs, newest first, grouped by day: click one to open it in a new tab. */
function HistoryView() {
  const history = useLab((s) => s.history)
  const [search, setSearch] = useState('')
  const shown = searchHistory(history, search)
  if (!history.length) return <Empty text="No queries yet: every query you run is kept here, in this browser, between visits." />
  let day = ''
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-2 py-1.5 shrink-0" style={{ borderBottom: '1px solid var(--line)' }}>
        <div className="relative flex-1 max-w-sm">
          <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
          <input
            className="field w-full"
            style={{ paddingLeft: 26, paddingTop: 3, paddingBottom: 3 }}
            placeholder="Search the history"
            aria-label="Search the history"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
          />
          {search && (
            <button className="absolute right-1.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} onClick={() => setSearch('')} aria-label="Clear the search">
              <X size={13} />
            </button>
          )}
        </div>
        <span className="whitespace-nowrap" style={{ color: 'var(--muted)', fontSize: 12 }}>
          {search ? `${shown.length} of ${history.length}` : `${history.length} quer${history.length === 1 ? 'y' : 'ies'}`}
        </span>
        <div className="flex-1" />
        <button className="btn btn-ghost" onClick={() => confirm('Clear the query history in this browser?') && clearHistory()} title="Forget every query in the history (tabs and tables are not touched)">
          <Trash2 size={13} /> <span className="hidden sm:inline">Clear</span>
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        {!shown.length && <Empty text="No query in the history matches." />}
        {shown.map((e, i) => {
          const heading = historyDay(e.at)
          const first = heading !== day
          day = heading
          return (
            <div key={`${e.at}-${i}`}>
              {first && (
                <div className="px-3 pt-2 pb-1 sticky top-0" style={{ background: 'var(--panel)', color: 'var(--muted)', fontSize: 11, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  {heading}
                </div>
              )}
              <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--panel-2)] block" style={{ borderBottom: '1px solid var(--line)' }} onClick={() => openFromHistory(e)} title="Open in a new tab (it does not run)">
                <div className="flex items-center gap-2" style={{ fontSize: 12 }}>
                  <span className="tabular-nums whitespace-nowrap" style={{ color: 'var(--muted)' }}>{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span style={{ color: e.ok ? 'var(--accent)' : 'var(--danger)' }}>{e.ok ? '✓' : '✗'}</span>
                  {DIALECT_LABEL[e.dialect] && (
                    <span className="px-1.5 rounded" style={{ background: 'var(--panel-2)', color: 'var(--muted)', fontSize: 11 }}>{DIALECT_LABEL[e.dialect]}</span>
                  )}
                  <span className="truncate" style={{ color: e.ok ? 'var(--muted)' : 'var(--danger)' }}>{e.text}</span>
                  {e.tab && <span className="ml-auto truncate shrink-0 max-w-[40%]" style={{ color: 'var(--muted)' }}>{e.tab}</span>}
                </div>
                <pre className="mono whitespace-pre-wrap break-words mt-0.5" style={{ fontSize: 12, maxHeight: '4.5em', overflow: 'hidden' }}>{e.sql.trim().split('\n').slice(0, 3).join('\n')}</pre>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="h-full flex items-center justify-center p-6 text-center" style={{ color: 'var(--muted)' }}>
      {text}
    </div>
  )
}
