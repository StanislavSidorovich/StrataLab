// Full comparison of Lab's T-SQL against a local SQL Server (local only, never in CI; needs the setup of
// scripts/mssql-compare.ps1). Run from lab/:
//   node scripts/mssql-full-check.mjs [--dir <work folder>] [--skip-lab] [--skip-sql] [--only <regex>]
// Steps: (1) docs/sqlserver/library-sqlserver.sql is regenerated; (2) every case of tests/helpers/sqlserverCases.ts runs
// on Lab's engine (vitest, tests/sqlserverCheck.test.ts); (3) the same cases run on SQL Server, each in a fresh scratch
// database (scripts/mssql-full-check.ps1); (4) the two are compared. Writes <dir>/lab-side.json, <dir>/sql-side.json,
// <dir>/comparison.json (everything) and docs/sqlserver/full-check-summary.json (verdicts only, no data).
// If the server is not reachable the script stops with a message and writes no comparison.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def)
const dir = opt('--dir', 'data-local/sqlserver-check')
const only = opt('--only', '')
mkdirSync(dir, { recursive: true })
const labFile = join(dir, 'lab-side.json')
const sqlFile = join(dir, 'sql-side.json')
const run = (cmd, a, env = {}) => {
  const r = spawnSync(cmd, a, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } })
  if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed (${r.status})`)
}

run('node', ['scripts/make-library-sql.mjs'])
if (!args.includes('--skip-lab')) run('npx', ['vitest', 'run', 'tests/sqlserverCheck.test.ts'], { MSSQL_CHECK_OUT: labFile, ...(only ? { MSSQL_CHECK_ONLY: only } : {}) })
const lab = JSON.parse(readFileSync(labFile, 'utf8'))
if (!args.includes('--skip-sql')) {
  const probe = spawnSync('powershell', ['-NoProfile', '-Command', "try { $c = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=5'; $c.Open(); $c.Close(); 'ok' } catch { 'FAIL ' + $_.Exception.Message }"], { encoding: 'utf8' })
  if (!/^ok/.test(probe.stdout.trim())) {
    console.error(`SQL Server is not reachable: ${probe.stdout.trim()}\nStopping. No comparison was made.`)
    process.exit(2)
  }
  const casesFile = join(dir, 'cases.json')
  writeFileSync(casesFile, JSON.stringify(lab.cases.map((c) => ({ id: c.id, code: c.code }))))
  run('powershell', ['-NoProfile', '-File', 'scripts/mssql-full-check.ps1', '-CasesFile', casesFile, '-Out', sqlFile])
}
const sql = JSON.parse(readFileSync(sqlFile, 'utf8').replace(/^\uFEFF/, ''))

// ---------- comparison ----------
const UNDEFINED = new Set(['ex7-fix-one-row#start', 'ex7-fix-one-row#trap1', 'dt-procedures-one-row'])
const DECIMAL_COLS = { books: [7], loans: [6] }
const TABLES = ['shelves', 'authors', 'books', 'members', 'loans', 'reviews', 'log']
const normDate = (s) => s.replace(/ 00:00:00(\.000)?$/, '').replace(/(\d\d:\d\d:\d\d)\.000$/, '$1')
const norm = (v) => {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const s = normDate(String(v).trim())
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s
}
const key = (row) => JSON.stringify(row.map(norm))
const sortRows = (rows) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
const sameRows = (a, b, ordered) => {
  if (a.length !== b.length) return false
  const x = ordered ? a : sortRows(a)
  const y = ordered ? b : sortRows(b)
  return x.every((r, i) => key(r) === key(y[i]))
}
/** Lab's Node helper shows DECIMAL as the unscaled integer (9.90 as 990); find a power of ten per column that makes a match. */
function rescale(labRows, sqlRows) {
  if (!labRows.length || labRows.length !== sqlRows.length) return null
  const cols = labRows[0].length
  const out = labRows.map((r) => [...r])
  let changed = false
  for (let j = 0; j < cols; j++) {
    const lv = labRows.map((r) => norm(r[j])).sort(String)
    const sv = sqlRows.map((r) => norm(r[j])).sort(String)
    const eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i])
    if (eq(lv.map(String).sort(), sv.map(String).sort())) continue
    if (!lv.every((v) => v === null || typeof v === 'number')) return null
    let found = false
    for (const k of [1, 2, 3, 4]) {
      const scaled = labRows.map((r) => (norm(r[j]) === null ? null : Math.round((norm(r[j]) / 10 ** k) * 1e6) / 1e6))
      if (eq(scaled.map(String).sort(), sv.map((v) => (v === null ? null : Math.round(v * 1e6) / 1e6)).map(String).sort())) {
        out.forEach((r, i) => (r[j] = scaled[i]))
        found = true
        changed = true
        break
      }
    }
    if (!found) return null
  }
  return changed ? out : null
}
/** 'same' | 'format' | 'differ' */
function compareRows(labRows, sqlRows, ordered) {
  if (sameRows(labRows, sqlRows, ordered)) return 'same'
  const r = rescale(labRows, sqlRows)
  if (r && sameRows(r, sqlRows, ordered)) return 'format'
  return 'differ'
}
const nums = (list) => (list ?? []).map((t) => Number((String(t).match(/Msg (\d+)/) ?? [])[1])).filter((n) => n)
const sqlLast = (s) => [...(s.results ?? [])].reverse().find((r) => r.columns.length > 0) ?? null
const sqlErrors = (s) => [...(s.messages ?? []).filter((m) => m.kind === 'error').map((m) => m.number), ...(s.batchErrors ?? []).map((e) => e.number)]
const sqlPrints = (s) => (s.messages ?? []).filter((m) => m.kind === 'info' && m.number === 0).map((m) => String(m.text).trim())

const byId = new Map(sql.map((s) => [s.id, s]))
const labById = new Map(lab.results.map((r) => [r.id, r]))
const rows = []
for (const c of lab.cases) {
  const L = labById.get(c.id)
  const S = byId.get(c.id)
  // The order of the rows is not compared for wrong answers and options (a join may list rows in any order).
  const ordered = c.ordered && c.kind !== 'trap' && c.kind !== 'option'
  const reasons = []
  let level = 'same'
  const bump = (l) => {
    if (l === 'differ') level = 'differ'
    else if (l === 'format' && level === 'same') level = 'format'
  }
  const detail = {}
  if (!L || !S) {
    rows.push({ id: c.id, kind: c.kind, verdict: 'missing', reasons: ['no result on ' + (!L ? 'Lab' : 'SQL Server')] })
    continue
  }
  const errSql = sqlErrors(S)
  const errLab = L.thrown ? [] : nums(L.errors)
  // errors
  const eSql = [...errSql].sort().join(',')
  const eLab = [...errLab].sort().join(',')
  if (L.thrown && errSql.length === 0) {
    reasons.push(`Lab failed with "${L.thrown.slice(0, 120)}", SQL Server ran it`)
    bump('differ')
  } else if (!L.thrown && eSql !== eLab) {
    reasons.push(`errors: Lab ${eLab || 'none'}, SQL Server ${eSql || 'none'}`)
    bump('differ')
  }
  // PRINT lines
  if (!L.thrown) {
    // Lab's own "Note: ..." lines explain a workaround; they are not output of the script.
    const notes = (L.prints ?? []).filter((t) => /^(Note:|A transaction was still open)/.test(t))
    if (notes.length) bump('format')
    L.prints = (L.prints ?? []).filter((t) => !notes.includes(t))
    const pl = (L.prints ?? []).join('\n')
    const ps = sqlPrints(S).join('\n')
    if (pl !== ps) {
      const norm2 = (t) => t.replace(/\s+/g, ' ')
      if (norm2(pl) === norm2(ps)) bump('format')
      else {
        reasons.push(`PRINT lines: Lab ${JSON.stringify(L.prints)}, SQL Server ${JSON.stringify(sqlPrints(S))}`)
        bump('differ')
      }
    }
  }
  // last result
  const sl = sqlLast(S)
  // The page shows no grid for a statement that only changes rows (hasColumns): its one-column "Count" table is not a result.
  // Lab also shows "Success", or an "error"(...) header, as a zero-row grid for a statement that returns nothing.
  if (L.data && L.data.header?.length === 1 && !sl && (L.data.header[0] === 'Count' || (L.data.rows.length === 0 && /^(Success|"error")/.test(String(L.data.header[0]))))) L.data = null
  if (!L.thrown) {
    if (L.data && sl) {
      const r = compareRows(L.data.rows, sl.rows, ordered)
      if (r !== 'same') {
        bump(r)
        reasons.push(r === 'format' ? 'result: same values, DECIMAL shown unscaled by the test harness' : `result rows differ: Lab ${JSON.stringify(L.data.rows).slice(0, 160)}, SQL Server ${JSON.stringify(sl.rows).slice(0, 160)}`)
      }
      const hl = (L.data.header ?? []).map((h) => String(h).toLowerCase())
      const hs = sl.columns.map((h) => String(h).toLowerCase())
      if (hl.length !== hs.length) {
        bump('differ')
        reasons.push(`result columns: Lab ${hl.length}, SQL Server ${hs.length}`)
      }
    } else if (L.data && !sl) {
      reasons.push('Lab returns a result set, SQL Server none')
      bump('differ')
    } else if (!L.data && sl && !(sl.rows.length === 0 && errSql.length)) {
      reasons.push(`SQL Server returns a result set (${sl.rows.length} rows), Lab none`)
      bump('differ')
    }
  }
  // tables
  const badTables = []
  for (const t of TABLES) {
    const a = L.states?.[t]
    const b = S.states?.[t]
    if (!a || !b) {
      if (!!a !== !!b) badTables.push(`${t} (missing on one side)`)
      continue
    }
    // The Node test helper shows DECIMAL(n,2) columns unscaled (9.90 as 990): put the two back, a harness artefact, not a result.
    const dec = DECIMAL_COLS[t] ?? []
    const labRows = dec.length ? a.rows.map((r) => r.map((v, j) => (dec.includes(j) && (typeof v === 'number' || (typeof v === 'string' && /^-?\d+$/.test(v))) ? Number(v) / 100 : v))) : a.rows
    const r = compareRows(labRows, b, false)
    if (r === 'differ') badTables.push(t)
    else if (r === 'format') bump('format')
  }
  if (badTables.length) {
    reasons.push(`tables differ after the run: ${badTables.join(', ')}`)
    bump('differ')
    detail.tables = Object.fromEntries(badTables.map((t) => t.split(' ')[0]).map((t) => [t, { lab: L.states?.[t]?.rows, sql: S.states?.[t] }]))
  }
  if (level === 'differ' && UNDEFINED.has(c.id)) {
    level = 'undefined'
    reasons.push('SQL Server does not define the result: SELECT @v = col FROM inserted picks an arbitrary row of a multi-row INSERT (Lab takes the last, SQL Server 2025 the first)')
  }
  const row = { id: c.id, kind: c.kind, verdict: level, reasons, note: c.note, expectErrors: c.expectErrors, sqlErrors: errSql, labErrors: errLab, openTransaction: S.openTransaction }
  if (c.expectErrors) row.expectationHeld = c.expectErrors.every((n) => errSql.includes(n))
  rows.push({ ...row, ...(level === 'differ' ? { detail } : {}) })
}
const count = (f) => rows.filter(f).length
const summary = {
  date: new Date().toISOString().slice(0, 10),
  server: 'SQL Server 2025 Developer, collation SQL_Latin1_General_CP1_CI_AS',
  total: rows.length,
  identical: count((r) => r.verdict === 'same'),
  formattingOnly: count((r) => r.verdict === 'format'),
  undefinedOrder: count((r) => r.verdict === 'undefined'),
  differences: count((r) => r.verdict === 'differ'),
  missing: count((r) => r.verdict === 'missing'),
  byKind: Object.fromEntries([...new Set(rows.map((r) => r.kind))].map((k) => [k, { total: count((r) => r.kind === k), identical: count((r) => r.kind === k && r.verdict === 'same'), formattingOnly: count((r) => r.kind === k && r.verdict === 'format'), undefinedOrder: count((r) => r.kind === k && r.verdict === 'undefined'), differences: count((r) => r.kind === k && r.verdict === 'differ') }])),
  expectationsNotMet: rows.filter((r) => r.expectationHeld === false).map((r) => r.id),
}
writeFileSync(join(dir, 'comparison.json'), JSON.stringify({ summary, rows }, null, 1))
const slim = rows.map(({ detail, ...r }) => r)
mkdirSync('docs/sqlserver', { recursive: true })
writeFileSync('docs/sqlserver/full-check-summary.json', JSON.stringify({ summary, cases: slim }, null, 1))
console.log(JSON.stringify(summary, null, 1))
for (const r of rows.filter((x) => x.verdict === 'differ' || x.verdict === 'missing')) console.log(`DIFF ${r.id} [${r.kind}]: ${r.reasons.join(' ; ')}`)
if (!existsSync(join(dir, 'comparison.json'))) process.exit(1)
