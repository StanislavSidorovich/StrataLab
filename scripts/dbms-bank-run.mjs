// Runs every piece of T-SQL in the three DBMS exam banks on Lab's engine AND on the local SQL Server, and lists what differs.
// Local only (needs the setup of scripts/mssql-compare.ps1; databases lab_check_* only). Run from lab/:
//   node scripts/dbms-bank-run.mjs [--dir data-local/dbms-check] [--skip-lab] [--skip-sql] [--only <regex>]
// Writes <dir>/cases.json, lab-side.json, sql-side.json and <dir>/report.json (one row per case: both outcomes, verdict).
// SQL Server not reachable -> stops with a message, writes no report, never reports a pass.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractCases } from './dbms-check/extract.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const dir = opt('--dir', 'data-local/dbms-check')
const only = opt('--only', '')
mkdirSync(dir, { recursive: true })
const run = (cmd, a, env = {}) => {
  const r = spawnSync(cmd, a, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } })
  if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')} failed (${r.status})`)
}
const cases = extractCases().filter((c) => !only || new RegExp(only).test(c.id))
const casesFile = join(dir, 'cases.json')
writeFileSync(casesFile, JSON.stringify(cases.map((c) => ({ id: c.id, kind: 'bank', code: c.code, ordered: c.ordered }))))
run('node', ['scripts/make-library-sql.mjs'])
const labFile = join(dir, 'lab-side.json')
const sqlFile = join(dir, 'sql-side.json')
if (!args.includes('--skip-lab')) run('npx', ['vitest', 'run', 'tests/sqlserverCheck.test.ts'], { MSSQL_CHECK_OUT: labFile, MSSQL_CHECK_CASES: casesFile })
if (!args.includes('--skip-sql')) {
  const probe = spawnSync('powershell', ['-NoProfile', '-Command', "try { $c = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=5'; $c.Open(); $c.Close(); 'ok' } catch { 'FAIL ' + $_.Exception.Message }"], { encoding: 'utf8' })
  if (!/^ok/.test(probe.stdout.trim())) {
    console.error(`SQL Server is not reachable: ${probe.stdout.trim()}\nStopping. Nothing was checked.`)
    process.exit(2)
  }
  run('powershell', ['-NoProfile', '-File', 'scripts/mssql-full-check.ps1', '-CasesFile', casesFile, '-Out', sqlFile])
}
const lab = JSON.parse(readFileSync(labFile, 'utf8'))
const sql = JSON.parse(readFileSync(sqlFile, 'utf8').replace(/^\uFEFF/, ''))
const labBy = new Map(lab.results.map((r) => [r.id, r]))
const sqlBy = new Map(sql.map((s) => [s.id, s]))
const num = (t) => (String(t).match(/Msg (\d+)/) ?? [])[1]
const sqlErrors = (s) => [...(s.messages ?? []).filter((m) => m.kind === 'error').map((m) => m.number), ...(s.batchErrors ?? []).map((e) => e.number)]
const lastSet = (s) => [...(s.results ?? [])].reverse().find((r) => r.columns.length > 0) ?? null
const cell = (v) => (v === null || v === undefined ? 'NULL' : String(v).replace(/ 00:00:00(\.000)?$/, '').replace(/(\d\d:\d\d:\d\d)\.000$/, '$1'))
const rep = []
for (const c of cases) {
  const L = labBy.get(c.id)
  const S = sqlBy.get(c.id)
  const sErr = [...new Set(sqlErrors(S))].sort().join(',')
  const lErr = L.thrown ? 'THROWN' : [...new Set((L.errors ?? []).map(num).filter(Boolean))].sort().join(',')
  const sSet = lastSet(S)
  const sRows = sSet ? sSet.rows.map((r) => r.map(cell).join(' | ')) : null
  const lRows = L.data && !(L.data.header?.length === 1 && ['Count', 'Success'].includes(L.data.header[0]) && !sSet) ? L.data.rows.map((r) => r.map(cell).join(' | ')) : null
  rep.push({ id: c.id, role: c.role, label: c.label, sqlErr: sErr, labErr: lErr, sqlRows: sRows, labRows: lRows, sqlPrints: (S.messages ?? []).filter((m) => m.kind === 'info' && m.number === 0).map((m) => m.text), labPrints: (L.prints ?? []).filter((t) => !/^Note:/.test(t)), sqlOpenTran: S.openTransaction })
}
writeFileSync(join(dir, 'report.json'), JSON.stringify(rep, null, 1))
console.log(`done: ${rep.length} cases -> ${join(dir, 'report.json')}`)
