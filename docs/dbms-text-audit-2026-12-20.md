# DBMS text audit: report (2026-12-20)

Branch `claude/dbms-text-audit-5cda1f`. Scope: the three DBMS banks, 151 questions (`dbms.bank.json` 26, `dbms-slides.bank.json` 103, `dbms-open.bank.json` 22), checked against the course slides and against real SQL Server.

## Result on SQL Server (the actual run)

Server: Microsoft SQL Server 2025 (RTM) 17.0.1000.7, Developer, Windows auth, run through `scripts/run-sql-script.ps1` (the same batch split as SSMS).

    RESULT: PASS 127 / FAIL 0 / SKIP 24   (151 questions, 239 checked statements.)

- Run twice in a row on `public/for-teachers/dbms-check.sql` after the final edits: both runs give 127 / 0 / 24, no leftover database after either run (`dbms_check` is dropped at the end).
- The 24 SKIPs are questions with no SQL to run (essays, models to draw, definitions). 16 are in `dbms-open`, the other 8 are theory questions in the other banks; each SKIP line prints its reason.
- Before the run: leftover `lab_check_quiz` and `dbms_check` dropped. `lab_check` (not `lab_check_*`, not made by this audit) was left alone.

## Fixes of this audit

Three trigger answers said a WHERE alone stops a recursive trigger. On SQL Server it does not: an AFTER trigger also fires for an INSERT that adds 0 rows, so the chain runs to level 32 (Msg 217). Re-checked in this session on the live server: trigger `INSERT INTO R SELECT A-1, B+1 FROM inserted WHERE A*B > 10` with RECURSIVE_TRIGGERS ON: Msg 217 and 0 rows kept; the same trigger starting with `IF @@ROWCOUNT = 0 RETURN;` ends and keeps 3 rows (4,3 / 3,4 / 2,5). Fixed in `dbms-l13-005`, `dbms-l13-006` (two places) and `dbms-triggers-views-003`: the text now names the guard `IF @@ROWCOUNT = 0 RETURN;`.

## Changes in this session

1. `git merge main` (the `dbms-modeling` merge): no conflict.
2. `dbms-check.sql` regenerated (`node scripts/make-dbms-check-sql.mjs`), now with a professor-proof start:
   - Header: what it is, one-click run in SSMS (F5), the expected last line `RESULT: PASS n / FAIL 0 / SKIP m`, why SKIP is not a failure, what it touches.
   - Pre-flight batches stop with a clear `STOPPED: ...` message and create nothing when: the server is older than SQL Server 2019 (`ProductMajorVersion` < 15, also when the property is missing) or is Azure SQL Database/Managed Instance (`EngineEdition` 5 or 8); the login lacks `CREATE ANY DATABASE`; a database named `dbms_check` exists that this script did not make (recognised by its table `chk.cases`). That last one was a real hazard: the old script dropped ANY `dbms_check`. Tested: a foreign `dbms_check` with a table in it is left intact.
   - After CREATE DATABASE and after USE the script checks it is really inside `dbms_check`; if not, the rest is skipped, so nothing can be created in `master` by accident. `ALTER DATABASE CURRENT` became `ALTER DATABASE dbms_check` (it errored when the context was `master`).
   - The final line is now `RESULT: PASS n / FAIL n / SKIP n`.
   - Not tested for real: a login without CREATE DATABASE rights and a server older than 2019 (none available here); both rely on documented system functions and the same stop mechanism that was tested with the foreign-database case. Stop mechanism = `SET NOEXEC ON`; the header tells the reader to close that query window afterwards.
3. Bank edits: none new in this session (the WIP commit holds the three trigger fixes).

## Doubtful items: verdicts

| id | verdict | reason and evidence |
|---|---|---|
| `dbms-open-016` nested vs recursive triggers | **Keep, owner decides on one point** | Defaults (nested ON, RECURSIVE_TRIGGERS OFF), 32 levels and Msg 217 match slide 33 and SQL Server. The model answer says a WHERE alone does not stop recursion and needs `IF @@ROWCOUNT = 0 RETURN` or `TRIGGER_NESTLEVEL()`. That is true (see the run above) but Class 13 slide 31 says "the stop condition is a WHERE: when no row passes it, the statement changes nothing and the chain ends", which is wrong for an AFTER trigger on SQL Server. A student who answers like the slide could lose the rubric's 4th point. Owner: tell professor Jorge on Tuesday, or accept both answers in the rubric. |
| `dbms-open-020` bike-sharing CDM | **Keep** | Four entities, Trip as its own entity, two Trip-Station relationships with (1,1) / (0,1), Bike-Station (0,1)/(0,N): all follow from the stem and the course convention (Class 1 slides 22-24: min 0/1, max 1/many). `sourceRef` cites Class 2 pp. 21-28, which hold the practice cases (Santa, festival, TV shows), not this one: the question is our own, the reference is for the method. |
| `dbms-open-021` CDM to PDM | **Keep** | Five tables (Instructor, Student, Workshop, Enrollment, Session) counted from the stem; 1:N foreign key, M:N bridge with the attribute, weak entity with composite key: Class 1 slides 28-32 (relationship, 1:N, M:N, "key inheritance"); slide 25 gives the weak entity's (1,1) toward the parent. |
| `dbms-open-022` normalisation | **Keep** | Dependencies from the stem (appt_id gives date, patient, doctor; patient_id gives name; doctor_id gives name and dept_code; dept_code gives name; test_code gives fee) lead to exactly the six tables listed; the three anomalies match Class 4 slides 20-22. |
| `dbms-l12-009` NULL frequency inserts 1 row | **Keep (fixed nothing)** | `RidesAndRepetitions.sql` lines 53-55: `if (@freq is null) insert into Repetitions select @id_ride, @i, @d` with `@i = 1`: one row. It PASSes on SQL Server. |
| `dbms-l12-019` trigger loops over `inserted` | **Keep** | `Triggers_Exercises.sql` lines 296-308: `MIN(ID_RIDE)` then `ID_RIDE > @id`; slide 61 says "use a loop only to call a procedure"; slide 71 asks for the multi-row insert. It PASSes on SQL Server. |

## Checks run

- `npm run bank:check`: OK, 0 errors, 0 warnings (all banks).
- `npx tsc --noEmit`: no errors.
- `npx vitest run tests/sqlserverCheck.test.ts`: 1 test, skipped by design (it only runs with `MSSQL_CHECK_OUT` set, local and slow).

## For the owner to decide

1. `dbms-open-016`: slide 31 of Class 13 says a WHERE is the stop condition; SQL Server needs the `@@ROWCOUNT` guard. Keep the bank as it is and mention it to Jorge, or soften the rubric?
2. Whether to send `dbms-check.sql` on Tuesday as is; the no-rights and old-server messages are untested on a real such server.
3. A leftover database `lab_check` (and others: `lab_library`, `quaera_check`, `quaera_fixcheck`, `exam`) is on the local server and not from this audit; drop at will.
