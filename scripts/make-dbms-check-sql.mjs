// Writes public/for-teachers/dbms-check.sql: one self-contained SSMS script that checks the SQL of the DBMS exam banks
// (dbms, dbms-slides, dbms-open) on a real SQL Server. Run from lab/:
//   node scripts/make-dbms-check-sql.mjs             rebuild the script from the banks (no server needed)
//   node scripts/make-dbms-check-sql.mjs --record    first re-record the expected outcome of every answer on the local
//                                                    SQL Server (databases lab_check_* only), then rebuild
// What goes into the script:
//   * every runnable piece of T-SQL in the banks (options, model answers, code in stems; scripts/dbms-check/extract.mjs):
//     its outcome (error numbers, rows of the last result, row counts of the library tables afterwards) must equal the
//     outcome recorded in scripts/dbms-check/expected.json. The record is made by --record on SQL Server itself and was
//     compared with Lab's engine (scripts/dbms-bank-run.mjs) and read against the text of the question.
//   * the claims of scripts/dbms-check/claims.mjs: small checks whose expected values come from the TEXT of the question.
// Needs SQL Server 2019 or newer (STRING_AGG, CONCAT_WS, CREATE OR ALTER). The script makes its own database and drops it.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { BANK_FILES, NOT_RUNNABLE, extractCases, loadBank } from './dbms-check/extract.mjs'
import { CLAIMS } from './dbms-check/claims.mjs'

const args = process.argv.slice(2)
const OUT = 'public/for-teachers/dbms-check.sql'
const EXPECTED = 'scripts/dbms-check/expected.json'
const WORK = 'data-local/dbms-check'
const DB = 'dbms_check'

// ---------- helpers shared with the recording ----------
/** GO lines outside '...' strings and comments split a script into batches, as SSMS does (same rule as scripts/mssql-full-check.ps1). */
export function splitBatches(text) {
  const batches = []
  let cur = []
  let inStr = false
  let inCom = false
  for (const line of text.split(/\r?\n/)) {
    if (!inStr && !inCom && /^\s*GO(\s+\d+)?\s*;?\s*(--.*)?$/i.test(line)) {
      batches.push(cur.join('\n'))
      cur = []
      continue
    }
    cur.push(line)
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (inCom) {
        if (ch === '*' && line[i + 1] === '/') {
          inCom = false
          i++
        }
      } else if (inStr) {
        if (ch === "'") inStr = false
      } else if (ch === "'") inStr = true
      else if (ch === '-' && line[i + 1] === '-') break
      else if (ch === '/' && line[i + 1] === '*') {
        inCom = true
        i++
      }
    }
  }
  if (cur.join('\n').trim()) batches.push(cur.join('\n'))
  return batches.filter((b) => b.trim())
}
/** The text of one cell, the way chk.cell() in the script writes it: numbers without trailing zeros, dates without 00:00:00, NULL as NULL. */
export function canon(v) {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'boolean') return v ? '1' : '0'
  if (typeof v === 'number') return String(v)
  let s = String(v)
  if (/^-?\d+\.\d+$/.test(s)) return s.replace(/0+$/, '').replace(/\.$/, '')
  s = s.replace(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\.\d+$/, '$1')
  s = s.replace(/^(\d{4}-\d\d-\d\d) 00:00:00$/, '$1')
  return s.replace(/\s+$/, '')
}
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export const rowsText = (rows, ordered) => {
  const lines = rows.map((r) => r.map(canon).join(' | '))
  return (ordered ? lines : [...lines].sort(byCode)).join('¶')
}
const NONDET = /\b(GETDATE|SYSDATETIME|GETUTCDATE|SYSUTCDATETIME|CURRENT_TIMESTAMP|NEWID|RAND)\s*\(|\bCURRENT_TIMESTAMP\b/i
const TABLES = ['shelves', 'authors', 'books', 'members', 'loans', 'reviews', 'log']
const stateText = (states) => TABLES.map((t) => `${t}=${states?.[t]?.length ?? 'x'}`).join(' ')
const lit = (s) => `N'${String(s).replace(/'/g, "''")}'`

// ---------- the cases ----------
const questions = new Map()
for (const f of BANK_FILES) for (const q of loadBank(f).questions) questions.set(q.id, { ...q, file: f })

function buildCases(expected) {
  const cases = []
  for (const c of extractCases()) {
    const e = expected[c.id]
    if (!e) throw new Error(`no recorded outcome for ${c.id}: run  node scripts/make-dbms-check-sql.mjs --record`)
    const nondet = NONDET.test(c.code)
    cases.push({ qid: c.qid, label: `${c.label}: runs as recorded`, batches: splitBatches(c.code), capture: e.cols > 0, ncols: e.cols, ordered: c.ordered, expErrors: e.errors, expRows: nondet ? null : e.rows, expState: nondet ? null : e.state, nondet })
  }
  for (const c of CLAIMS) {
    const batches = [...(c.pre ?? [])]
    if (c.final) batches.push(c.final)
    cases.push({
      qid: c.qid,
      label: c.label,
      batches,
      capture: !!c.final,
      ncols: c.final ? c.expect[0]?.length ?? 1 : 0,
      ordered: !!c.ordered,
      expErrors: c.errors === 'any' ? 'ANY' : (c.errors ?? []).slice().sort((a, b) => a - b).join(','),
      expRows: c.final ? rowsText(c.expect, !!c.ordered) : null,
      expState: null,
      recursive: !!c.recursive,
      claim: true,
    })
  }
  return cases
}

const shortTitle = (q) => {
  let t = q.stem.replace(/```[\s\S]*?```/g, ' ').replace(/`/g, '').replace(/\s+/g, ' ').trim()
  const cut = t.search(/[.?!](\s|$)/)
  if (cut > 20) t = t.slice(0, cut + 1)
  if (t.length > 78) t = t.slice(0, 75).replace(/\s+\S*$/, '') + '...'
  return t
}

// ---------- recording ----------
function record() {
  mkdirSync(WORK, { recursive: true })
  const cs = extractCases()
  writeFileSync(`${WORK}/rec-cases.json`, JSON.stringify(cs.map((c) => ({ id: c.id, kind: 'bank', code: c.code, ordered: c.ordered }))))
  const run = (cmd, a) => {
    const r = spawnSync(cmd, a, { stdio: 'inherit', shell: process.platform === 'win32' })
    if (r.status !== 0) throw new Error(`${cmd} failed (${r.status})`)
  }
  const probe = spawnSync('powershell', ['-NoProfile', '-Command', "try { $c = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=5'; $c.Open(); $c.Close(); 'ok' } catch { 'FAIL ' + $_.Exception.Message }"], { encoding: 'utf8' })
  if (!/^ok/.test(probe.stdout.trim())) {
    console.error(`SQL Server is not reachable: ${probe.stdout.trim()}\nStopping. Nothing was recorded.`)
    process.exit(2)
  }
  run('node', ['scripts/make-library-sql.mjs'])
  run('powershell', ['-NoProfile', '-File', 'scripts/mssql-full-check.ps1', '-CasesFile', `${WORK}/rec-cases.json`, '-Out', `${WORK}/rec-sql.json`])
  const sql = JSON.parse(readFileSync(`${WORK}/rec-sql.json`, 'utf8').replace(/^\uFEFF/, ''))
  const out = {}
  const warnings = []
  for (const c of cs) {
    const s = sql.find((x) => x.id === c.id)
    const errs = [...new Set([...(s.messages ?? []).filter((m) => m.kind === 'error').map((m) => m.number), ...(s.batchErrors ?? []).map((e) => e.number)])].sort((a, b) => a - b)
    const set = [...(s.results ?? [])].reverse().find((r) => r.columns.length > 0)
    out[c.id] = { errors: errs.join(','), cols: set ? set.columns.length : 0, rows: set ? rowsText(set.rows, c.ordered) : null, state: stateText(s.states) }
    // the "why" of an option names the error number it shows: the recorded run must show it too
    const q = questions.get(c.qid)
    const m = c.id.match(/#opt(\d+)/)
    if (q && m) {
      const nums = [...String(q.options[Number(m[1]) - 1].why).matchAll(/Msg (\d+)/g)].map((x) => Number(x[1]))
      for (const n of nums) if (!errs.includes(n)) warnings.push(`${c.id}: its why names Msg ${n}, SQL Server raised [${errs.join(',') || 'none'}]`)
    }
  }
  writeFileSync(EXPECTED, JSON.stringify(out, null, 1) + '\n')
  console.log(`recorded ${cs.length} outcomes -> ${EXPECTED}`)
  for (const w of warnings) console.log('WARNING ' + w)
}

if (args.includes('--record')) record()
if (!existsSync(EXPECTED)) {
  console.error(`${EXPECTED} is missing: run with --record on a machine with SQL Server.`)
  process.exit(1)
}
const expected = JSON.parse(readFileSync(EXPECTED, 'utf8'))
const cases = buildCases(expected)

// ---------- library text ----------
const libFull = readFileSync('docs/sqlserver/library-sqlserver.sql', 'utf8').replace(/^\uFEFF/, '')
const libParts = splitBatches(libFull.slice(libFull.indexOf('-- BEGIN LIBRARY')))
// parts: 0 = clean start (drops), 1 = DROP TABLE IF EXISTS, 2 = CREATE TABLEs, 3 = rows, 4 = row counts (not needed)
const libDdl = libParts.slice(1, 3).join('\n')
const libRows = libParts[3]
if (!/CREATE TABLE dbo\.shelves/.test(libDdl) || !/INSERT INTO dbo\.shelves/.test(libRows)) throw new Error('library-sqlserver.sql changed shape: check the parts in scripts/make-dbms-check-sql.mjs')

// ---------- skipped questions ----------
const covered = new Set(cases.map((c) => c.qid))
const SKIP_REASON = { 'dbms-l09-013': "uses the slides' own Movies and Ratings tables, which the library does not have: checked by reading", 'dbms-l12-009': "refers to the course file RidesAndRepetitions.sql, which is not part of this script" }
const skips = []
for (const [id, q] of questions) if (!covered.has(id)) skips.push({ qid: id, title: shortTitle(q), reason: SKIP_REASON[id] ?? (q.kind === 'essay' && !q.modelCode ? 'a written answer with no SQL' : 'no SQL to run: a question about concepts') })

// ---------- emit ----------
const ids = [...questions.keys()]
const nQ = ids.length
const nChecked = new Set(cases.map((c) => c.qid)).size
const rowsOf = (list) => list.map((l) => `  ${l}`).join(',\n')
const caseRows = cases.map((c, i) => `(${i + 1}, ${lit(c.qid)}, ${lit(c.label)}, ${c.capture ? c.ncols : 0}, ${c.ordered ? 1 : 0}, ${lit(c.expErrors)}, ${c.expRows === null ? 'NULL' : lit(c.expRows)}, ${c.expState === null || c.expState === undefined ? 'NULL' : lit(c.expState)}, ${c.nondet ? 1 : 0}, ${c.recursive ? 1 : 0})`)
const batchRows = []
cases.forEach((c, i) => c.batches.forEach((b, j) => batchRows.push(`(${i + 1}, ${j + 1}, ${j === c.batches.length - 1 ? 1 : 0}, ${lit(b)})`)))
const skipRows = skips.map((s) => `(${lit(s.qid)}, ${lit(s.reason)})`)
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
const insertAll = (table, cols, list) => chunk(list, 400).map((c) => `INSERT INTO ${table} (${cols}) VALUES\n${rowsOf(c)};\nGO\n`).join('')

const sql = `/*
  Quaera Lab: does the SQL of the DBMS exam questions really run on SQL Server?   (dbms-check.sql)
  ===========================================================================================

  WHAT THIS DOES
  Quaera Lab (https://lab.quaera.app/#mock=dbms) has DBMS exam questions whose answers are T-SQL: queries, INSERT/UPDATE/DELETE
  statements, triggers, procedures, functions, views. This script runs that SQL on YOUR SQL Server and reports, for every
  question, PASS or FAIL. It checks ${nChecked} of the ${nQ} questions (the others have no SQL in them; they are listed as SKIP with the reason).
  For each question it checks two kinds of things:
    1. Every statement of the question (each answer option, the model answer, the code printed in the question) is run on the
       small exam library (shelves, authors, books, members, loans, reviews, log). It must give the same outcome as recorded
       on SQL Server 2025 Developer: the same error number (or none), the same rows, the same row counts in the tables.
    2. Claims the question makes in its text ("7 members", "Msg 547", "the trigger fires once", "the log gets 4 and 3") are
       tested with a small query, and the number or message must be the one the question states.
  An answer that is an error message passes when SQL Server raises exactly that error. An answer that is an empty result passes
  when the result really is empty. Output that depends on today's date (GETDATE) is only checked to run without error.

  HOW TO RUN IT (one click)
  1. Open this file in SQL Server Management Studio (SSMS) and connect to SQL Server 2019 or newer (version 15.x and up; any
     edition, Express and Developer are fine; Azure SQL Database is not supported, it cannot create databases this way).
     You need the right to create a database (the CREATE ANY DATABASE permission, which sysadmin and dbcreator have).
  2. Press F5 (Execute). It takes about a minute. Open the Messages tab: one line per question, "PASS id title" or
     "FAIL id title" with what was expected and what came back, and at the very end one summary line:
         RESULT: PASS n / FAIL 0 / SKIP m   (n + m = ${nQ} questions)
     "FAIL 0" means every SQL answer in the exam bank behaves on your server as the bank says. The Results tab shows the same
     list as a table.
  3. SKIP is not a failure. A SKIP is a question with no SQL in it to run (a written essay, a model to draw, a definition to
     recall), so there is nothing to check on a server; its reason is printed next to it.
  WHAT IT TOUCHES
  The script creates one scratch database called ${DB}, works only inside it, and drops it at the end. It does not read or change
  any other database, login or server setting. Nothing is installed. A leftover ${DB} of its own (an earlier run that was
  stopped) is dropped first, so running it twice in a row is fine. If the server already has a database named ${DB} that is
  NOT from this script, the script stops at the start without touching it and says so. If you cannot create databases, or the
  server is older than 2019, it stops at the start with a clear message and does nothing (see the note below).
  The script sets SET LANGUAGE us_english and DATEFORMAT ymd for its own session only, and creates ${DB} with the collation
  SQL_Latin1_General_CP1_CI_AS (the default of an English installation) so that sorting and UNIQUE behave as in the recording.
  NOTE: when the script stops at the start it uses SET NOEXEC ON to skip the rest; close that query window (or reconnect)
  before running anything else in it.

  Generated by scripts/make-dbms-check-sql.mjs from src/data/examBanks/dbms*.bank.json. Do not edit by hand.
*/
SET NOCOUNT ON;
SET LANGUAGE us_english;
SET DATEFORMAT ymd;
GO
-- ===== 0. Before anything is created: can this server run the script, and is the name free? ========================
IF ISNULL(CAST(SERVERPROPERTY('ProductMajorVersion') AS INT), 0) < 15 OR SERVERPROPERTY('EngineEdition') IN (5, 8)
BEGIN
  PRINT N'STOPPED: this script needs SQL Server 2019 or newer (a box or VM instance, not Azure SQL Database). This server is: ' + CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(50)) + N'. Nothing was created.';
  SET NOEXEC ON;
END;
GO
IF HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE') <> 1
BEGIN
  PRINT N'STOPPED: your login has no right to create a database (CREATE ANY DATABASE). Ask the server administrator for it, or run the script on your own SQL Server (the free Developer or Express edition). Nothing was created.';
  SET NOEXEC ON;
END;
GO
IF DB_ID(N'${DB}') IS NOT NULL AND OBJECT_ID(N'${DB}.chk.cases') IS NULL
BEGIN
  PRINT N'STOPPED: this server already has a database called ${DB} that this script did not make. It was not touched. Rename it, or drop it yourself, and run the script again.';
  SET NOEXEC ON;
END;
GO
IF DB_ID(N'${DB}') IS NOT NULL BEGIN ALTER DATABASE ${DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${DB}; END;
GO
CREATE DATABASE ${DB} COLLATE SQL_Latin1_General_CP1_CI_AS;
GO
IF DB_ID(N'${DB}') IS NULL
BEGIN
  PRINT N'STOPPED: the database ${DB} could not be created (see the error above). Nothing else was done.';
  SET NOEXEC ON;
END;
GO
USE ${DB};
GO
IF DB_NAME() <> N'${DB}' SET NOEXEC ON;
GO
CREATE SCHEMA chk;
GO
-- ===== 1. Helpers: how a value is written, and the exam library ====================================================
CREATE FUNCTION chk.cell (@v SQL_VARIANT) RETURNS NVARCHAR(4000) AS
BEGIN
  IF @v IS NULL RETURN N'NULL';
  DECLARE @t sysname = CAST(SQL_VARIANT_PROPERTY(@v, 'BaseType') AS sysname), @r NVARCHAR(4000);
  IF @t IN (N'int', N'bigint', N'smallint', N'tinyint', N'bit') RETURN CAST(CAST(@v AS BIGINT) AS NVARCHAR(30));
  IF @t IN (N'decimal', N'numeric', N'money', N'smallmoney', N'float', N'real')
  BEGIN
    SET @r = CONVERT(NVARCHAR(60), CAST(@v AS DECIMAL(38, 6)));
    IF CHARINDEX(N'.', @r) > 0
    BEGIN
      WHILE RIGHT(@r, 1) = N'0' SET @r = LEFT(@r, LEN(@r) - 1);
      IF RIGHT(@r, 1) = N'.' SET @r = LEFT(@r, LEN(@r) - 1);
    END;
    RETURN @r;
  END;
  IF @t = N'date' RETURN CONVERT(NVARCHAR(10), CAST(@v AS DATE), 23);
  IF @t IN (N'datetime', N'datetime2', N'smalldatetime')
  BEGIN
    SET @r = CONVERT(NVARCHAR(19), CAST(@v AS DATETIME2(0)), 120);
    IF RIGHT(@r, 9) = N' 00:00:00' SET @r = LEFT(@r, 10);
    RETURN @r;
  END;
  RETURN RTRIM(CAST(@v AS NVARCHAR(4000)));
END;
GO
CREATE TABLE chk.lib (seq INT PRIMARY KEY, sql NVARCHAR(MAX) NOT NULL);
GO
INSERT INTO chk.lib (seq, sql) VALUES
  (1, ${lit(libDdl)}),
  (2, ${lit(libRows)});
GO
CREATE PROCEDURE chk.reset @keep_recursive BIT = 0 AS
BEGIN
  SET NOCOUNT ON;
  IF @@TRANCOUNT > 0 ROLLBACK;
  IF @keep_recursive = 0 AND EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID() AND is_recursive_triggers_on = 1) ALTER DATABASE ${DB} SET RECURSIVE_TRIGGERS OFF;
  DECLARE @s NVARCHAR(MAX) = N'';
  SELECT @s += N'DROP ' + CASE type WHEN 'P' THEN N'PROCEDURE' WHEN 'V' THEN N'VIEW' ELSE N'FUNCTION' END + N' dbo.' + QUOTENAME(name) + N';' FROM sys.objects WHERE schema_id = SCHEMA_ID(N'dbo') AND type IN ('P', 'V', 'FN', 'IF', 'TF');
  EXEC (@s);
  SET @s = N''; SELECT @s += N'ALTER TABLE dbo.' + QUOTENAME(t.name) + N' DROP CONSTRAINT ' + QUOTENAME(f.name) + N';' FROM sys.foreign_keys f JOIN sys.tables t ON t.object_id = f.parent_object_id WHERE t.schema_id = SCHEMA_ID(N'dbo');
  EXEC (@s);
  SET @s = N''; SELECT @s += N'DROP TABLE dbo.' + QUOTENAME(name) + N';' FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo');
  EXEC (@s);
  SET @s = N''; SELECT @s += N'DROP TYPE dbo.' + QUOTENAME(name) + N';' FROM sys.types WHERE is_user_defined = 1 AND schema_id = SCHEMA_ID(N'dbo');
  EXEC (@s);
  DECLARE @q NVARCHAR(MAX);
  DECLARE l CURSOR LOCAL FAST_FORWARD FOR SELECT sql FROM chk.lib ORDER BY seq;
  OPEN l; FETCH NEXT FROM l INTO @q;
  WHILE @@FETCH_STATUS = 0 BEGIN EXEC (@q); FETCH NEXT FROM l INTO @q; END;
  CLOSE l; DEALLOCATE l;
END;
GO
EXEC chk.reset;
GO
CREATE FUNCTION chk.state () RETURNS NVARCHAR(300) AS
BEGIN
  RETURN CONCAT(N'shelves=', (SELECT COUNT(*) FROM dbo.shelves), N' authors=', (SELECT COUNT(*) FROM dbo.authors), N' books=', (SELECT COUNT(*) FROM dbo.books), N' members=', (SELECT COUNT(*) FROM dbo.members), N' loans=', (SELECT COUNT(*) FROM dbo.loans), N' reviews=', (SELECT COUNT(*) FROM dbo.reviews), N' log=', (SELECT COUNT(*) FROM dbo.log));
END;
GO
-- ===== 2. The questions, their statements and what each must give ===================================================
CREATE TABLE chk.q (qid VARCHAR(60) PRIMARY KEY, title NVARCHAR(200) NOT NULL, ord INT NOT NULL IDENTITY(1, 1));
CREATE TABLE chk.skip (qid VARCHAR(60) PRIMARY KEY, reason NVARCHAR(300) NOT NULL);
CREATE TABLE chk.cases (case_no INT PRIMARY KEY, qid VARCHAR(60) NOT NULL, label NVARCHAR(500) NOT NULL, ncols INT NOT NULL, ordered BIT NOT NULL,
  exp_errors VARCHAR(100) NOT NULL, exp_rows NVARCHAR(MAX) NULL, exp_state NVARCHAR(300) NULL, nondet BIT NOT NULL, recursive BIT NOT NULL);
CREATE TABLE chk.batches (case_no INT NOT NULL, seq INT NOT NULL, is_last BIT NOT NULL, sql NVARCHAR(MAX) NOT NULL, PRIMARY KEY (case_no, seq));
CREATE TABLE chk.fails (case_no INT NOT NULL, what NVARCHAR(30) NOT NULL, expected NVARCHAR(MAX) NULL, actual NVARCHAR(MAX) NULL);
GO
${insertAll('chk.q', 'qid, title, ord_dummy', [])}${chunk(ids.map((id) => `(${lit(id)}, ${lit(shortTitle(questions.get(id)))})`), 400).map((c) => `INSERT INTO chk.q (qid, title) VALUES\n${rowsOf(c)};\nGO\n`).join('')}${insertAll('chk.skip', 'qid, reason', skipRows)}${insertAll('chk.cases', 'case_no, qid, label, ncols, ordered, exp_errors, exp_rows, exp_state, nondet, recursive', caseRows)}${insertAll('chk.batches', 'case_no, seq, is_last, sql', batchRows)}
-- ===== 3. The runner ===============================================================================================
CREATE PROCEDURE chk.run_case @c INT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @ncols INT, @ordered BIT, @expErr VARCHAR(100), @expRows NVARCHAR(MAX), @expState NVARCHAR(300), @rec BIT;
  SELECT @ncols = ncols, @ordered = ordered, @expErr = exp_errors, @expRows = exp_rows, @expState = exp_state, @rec = recursive FROM chk.cases WHERE case_no = @c;
  EXEC chk.reset @keep_recursive = @rec;
  IF OBJECT_ID(N'tempdb..##chk_r') IS NOT NULL DROP TABLE ##chk_r;
  IF OBJECT_ID(N'tempdb..##chk_err') IS NOT NULL DROP TABLE ##chk_err;
  CREATE TABLE ##chk_err (n INT);
  DECLARE @cols NVARCHAR(MAX) = N'', @decl NVARCHAR(MAX) = N'', @rowexpr NVARCHAR(MAX) = N'', @i INT = 1;
  WHILE @i <= @ncols
  BEGIN
    SET @cols += CASE WHEN @i > 1 THEN N', ' ELSE N'' END + N'c' + CAST(@i AS NVARCHAR(10));
    SET @decl += N', c' + CAST(@i AS NVARCHAR(10)) + N' SQL_VARIANT';
    SET @rowexpr += CASE WHEN @i > 1 THEN N' + N'' | '' + ' ELSE N'' END + N'chk.cell(c' + CAST(@i AS NVARCHAR(10)) + N')';
    SET @i += 1;
  END;
  IF @ncols > 0 EXEC (N'CREATE TABLE ##chk_r (rn INT IDENTITY(1, 1)' + @decl + N')');
  DECLARE @seq INT, @last BIT, @sql NVARCHAR(MAX), @ins NVARCHAR(MAX) = N'INSERT INTO ##chk_r (' + @cols + N') EXEC sp_executesql @s';
  DECLARE b CURSOR LOCAL FAST_FORWARD FOR SELECT seq, is_last, sql FROM chk.batches WHERE case_no = @c ORDER BY seq;
  OPEN b; FETCH NEXT FROM b INTO @seq, @last, @sql;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    BEGIN TRY
      IF @ncols > 0 AND @last = 1 EXEC sp_executesql @ins, N'@s NVARCHAR(MAX)', @s = @sql;
      ELSE EXEC (@sql);
    END TRY
    BEGIN CATCH
      DECLARE @en INT = ERROR_NUMBER();
      IF XACT_STATE() = -1 ROLLBACK;
      INSERT INTO ##chk_err (n) VALUES (@en);
    END CATCH;
    FETCH NEXT FROM b INTO @seq, @last, @sql;
  END;
  CLOSE b; DEALLOCATE b;
  IF @@TRANCOUNT > 0 ROLLBACK;
  -- 1. errors
  DECLARE @actErr VARCHAR(100) = ISNULL((SELECT STRING_AGG(CAST(n AS VARCHAR(10)), ',') WITHIN GROUP (ORDER BY n) FROM (SELECT DISTINCT n FROM ##chk_err) e), '');
  IF NOT ((@expErr = 'ANY' AND @actErr <> '') OR @expErr = @actErr) INSERT INTO chk.fails VALUES (@c, 'errors', CASE WHEN @expErr = '' THEN 'no error' ELSE 'Msg ' + @expErr END, CASE WHEN @actErr = '' THEN 'no error' ELSE 'Msg ' + @actErr END);
  -- 2. rows of the last result
  IF @ncols > 0 AND @expRows IS NOT NULL
  BEGIN
    DECLARE @q NVARCHAR(MAX) = N'SELECT @out = STRING_AGG(CAST(t.rt AS NVARCHAR(MAX)), NCHAR(182)) WITHIN GROUP (ORDER BY t.sk) FROM (SELECT ' + @rowexpr + N' AS rt, '
      + CASE WHEN @ordered = 1 THEN N'RIGHT(N''0000000'' + CAST(rn AS NVARCHAR(10)), 7)' ELSE N'(' + @rowexpr + N') COLLATE Latin1_General_BIN2' END + N' AS sk FROM ##chk_r) t';
    DECLARE @actRows NVARCHAR(MAX);
    EXEC sp_executesql @q, N'@out NVARCHAR(MAX) OUTPUT', @out = @actRows OUTPUT;
    SET @actRows = ISNULL(@actRows, N'');
    IF @actRows <> @expRows COLLATE Latin1_General_BIN2 INSERT INTO chk.fails VALUES (@c, 'rows', CASE WHEN @expRows = N'' THEN N'(no rows)' ELSE @expRows END, CASE WHEN @actRows = N'' THEN N'(no rows)' ELSE @actRows END);
  END;
  -- 3. row counts of the library tables afterwards
  IF @expState IS NOT NULL AND chk.state() <> @expState INSERT INTO chk.fails VALUES (@c, 'table row counts', @expState, chk.state());
END;
GO
CREATE PROCEDURE chk.run_all AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @c INT = 1, @n INT = (SELECT MAX(case_no) FROM chk.cases);
  WHILE @c <= @n BEGIN IF NOT EXISTS (SELECT 1 FROM chk.cases WHERE case_no = @c AND recursive = 1) EXEC chk.run_case @c; SET @c += 1; END;
END;
GO
PRINT N'Running ${cases.length} checks of ${nChecked} questions on ' + @@VERSION;
GO
EXEC chk.run_all;
GO
-- The RECURSIVE_TRIGGERS option of a database is read when a batch starts, so the checks that need it ON get their own batches.
ALTER DATABASE ${DB} SET RECURSIVE_TRIGGERS ON;
GO
${cases.map((c, i) => (c.recursive ? `EXEC chk.run_case ${i + 1};\nGO\n` : '')).join('')}ALTER DATABASE ${DB} SET RECURSIVE_TRIGGERS OFF;
GO
-- ===== 4. Report ====================================================================================================
CREATE TABLE chk.report (ord INT IDENTITY(1, 1), status VARCHAR(5) NOT NULL, qid VARCHAR(60) NOT NULL, title NVARCHAR(200) NOT NULL, checks INT NOT NULL, detail NVARCHAR(MAX) NULL);
GO
INSERT INTO chk.report (status, qid, title, checks, detail)
SELECT CASE WHEN f.n > 0 THEN 'FAIL' ELSE 'PASS' END, q.qid, q.title, c.n,
       (SELECT STRING_AGG(CONCAT(N'   - ', cs.label, N' | ', f2.what, N': expected [', LEFT(f2.expected, 600), N'] got [', LEFT(f2.actual, 600), N']'), NCHAR(10))
          FROM chk.fails f2 JOIN chk.cases cs ON cs.case_no = f2.case_no WHERE cs.qid = q.qid)
FROM chk.q q
CROSS APPLY (SELECT COUNT(*) AS n FROM chk.cases WHERE qid = q.qid) c
CROSS APPLY (SELECT COUNT(*) AS n FROM chk.fails f JOIN chk.cases cs ON cs.case_no = f.case_no WHERE cs.qid = q.qid) f
WHERE c.n > 0
ORDER BY q.ord;
INSERT INTO chk.report (status, qid, title, checks, detail)
SELECT 'SKIP', q.qid, q.title, 0, s.reason FROM chk.q q JOIN chk.skip s ON s.qid = q.qid WHERE NOT EXISTS (SELECT 1 FROM chk.cases WHERE qid = q.qid) ORDER BY q.ord;
GO
DECLARE @line NVARCHAR(MAX);
DECLARE r CURSOR LOCAL FAST_FORWARD FOR SELECT CASE WHEN status = 'SKIP' THEN CONCAT(N'SKIP ', qid, N'  ', title, N'  [', detail, N']') ELSE CONCAT(status, N' ', qid, N'  ', title, N'  (', checks, N' checks)', CASE WHEN detail IS NOT NULL THEN NCHAR(10) + detail ELSE N'' END) END FROM chk.report ORDER BY ord;
OPEN r; FETCH NEXT FROM r INTO @line;
WHILE @@FETCH_STATUS = 0 BEGIN PRINT @line; FETCH NEXT FROM r INTO @line; END;
CLOSE r; DEALLOCATE r;
DECLARE @nc INT = (SELECT COUNT(*) FROM chk.cases), @p INT = (SELECT COUNT(*) FROM chk.report WHERE status = 'PASS'), @f INT = (SELECT COUNT(*) FROM chk.report WHERE status = 'FAIL'), @s INT = (SELECT COUNT(*) FROM chk.report WHERE status = 'SKIP');
PRINT N'';
PRINT CONCAT(N'RESULT: PASS ', @p, N' / FAIL ', @f, N' / SKIP ', @s, N'   (', @p + @f + @s, N' questions, ', @nc, N' checked statements. SKIP = no SQL in the question to run). ', CASE WHEN @f = 0 THEN N'Every checked question passes.' ELSE N'See the FAIL lines above.' END);
SELECT status AS [result], qid AS question, title, checks, detail FROM chk.report ORDER BY ord;
GO
-- ===== 5. Clean up =================================================================================================
USE master;
GO
ALTER DATABASE ${DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE ${DB};
GO
`
mkdirSync('public/for-teachers', { recursive: true })
writeFileSync(OUT, '\uFEFF' + sql.replace(/\r?\n/g, '\r\n'), 'utf8')
console.log(`wrote ${OUT}: ${cases.length} checks over ${nChecked} questions, ${skips.length} skipped, ${(sql.length / 1024).toFixed(0)} KB`)
