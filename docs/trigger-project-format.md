# Trigger project: how to add the texts of a step

`#project=kayaks[&step=<id>]` is one T-SQL file built in six steps. A step has two layers:

| Layer | File | State |
|---|---|---|
| Pack: rule, tables, cases, reference solution, typical wrong answers | `src/data/triggerProject/kayaks.ts` | all six steps, compared with SQL Server 2025 |
| Lesson: the texts a student reads | `src/data/triggerProject/lessons/<step id>.ts` | all six steps; a step without a lesson shows as "coming soon" |

Adding a lesson is data only: write the file, add one line to `lessons/index.ts`. The page needs no change. Types with comments: `src/data/triggerProject/types.ts`. Model to copy: `lessons/only-in.ts`.

**Never change a case, an expected result or a solution to make something pass.** They were run on SQL Server. If Lab differs, the interpreter is wrong.

## The steps

| id | Trigger | The editor starts with | `mistake.wrong` can be |
|---|---|---|---|
| `only-in` | `trg_rentals_insert` | `start` | `after-rollback`, `one-variable` |
| `voucher` | the same, extended | the student's step 1 | `inner-join`, `keeps-code` |
| `price` | the same, extended | the student's step 2 | `no-open-end`, `time-of-day`, `null-percent` |
| `twice` | the same, extended | the student's step 3 | `not-compared` |
| `closed` | `trg_rentals_update` (new) | `start` | `new-value`, `no-filter` |
| `status` | `trg_rentals_status` (new) | `start` | `any-update`, `repair-lost` |

`start` is always required. In steps 2 to 4 it is used only when the student has no `trg_rentals_insert` yet: give the solution of the step before with `____` at the new place.

## The fields of a lesson

- `example`: a tiny trigger on **another** table, showing the one new idea of the step. It must not be the step's solution with other names, and none of the project's tables may appear in it.
  - `title`: the situation, no full stop (the page adds it).
  - `setup`: `CREATE TABLE` and starting rows.
  - `code` and `notes`: write them with `annotate([[line, note], [line], …])` and spread the result. One short sentence per note, `code` in backticks. A plain `BEGIN` or `END` needs none.
  - `then`: a command with **several rows**, then a `SELECT … ORDER BY`.
  - `expect`: what that SELECT gives: values joined by `|`, rows by `;`, NULL as `NULL`. Example: `1|Ana|9;2|Mia|12`.
  - `sees`: 2-3 sentences about the result.
- `guess`: predict before writing.
  - `prompt`: the situation and the question. The rows to tick answer "yes" to it.
  - `statement`: one command, run with this step's solution in place. Not a copy of a case.
  - `rows`: `label`, `yes`, `why` (the reason, one sentence) and, when `yes`, `key`: how `look` shows that row (`2|3`). At least one row is `yes` and one is not. The page says "Saved." or "Left out." before `why`.
  - `look`: a SELECT that gives exactly the keys of the `yes` rows, in the same order.
  - `after`: 1-2 sentences, the idea behind the answer.
- `start`: the skeleton with `____` for blanks. It has to create the trigger under the name in the table above.
- `hints`: exactly three: the idea, the skeleton, the line. The solution comes after them, from the pack.
- `why`: 2-3 sentences, shown after the step is passed.
- `mistake`: `wrong` is an id from the table above (the page shows its code), `text` says what goes wrong with it, in terms of rows.

For `closed` and `status` the word "Saved." may not fit the question. Ask so that it does ("which changes are saved?"), or make the two words a field of `guess` first.

## Style

Plain English for a student who writes the first trigger. Explain a term at its first use. Straight quotes, no long dashes (a test checks). A rule about a university, a course or a person never goes in.

## Check

```
npx vitest run tests/triggerProject.test.ts tests/triggerProjectRules.test.ts
npx tsc -p .
```

The first file runs every lesson: the example must give `expect`, the guess must save exactly the `yes` rows, `start` must have a blank, `mistake.wrong` must exist. The pack itself (86 checks) is `tests/triggerProjectPack1.test.ts` and `…Pack2.test.ts`. In the browser: `E2E_PORT=4893 npx playwright test e2e/triggerProject.spec.ts --project=chromium` (it walks all six steps: the example, Guess first, the typical mistake, the solution).

## How it runs

The page has a DuckDB of its own, in memory (`openPrivateDb` in `src/db/engine.ts`), so the user's tables called `rentals` or `customers` are never touched. Every case starts from an empty database: tables, rows, the other triggers of the file, the student's trigger, then the statement of the case (`src/db/projectRun.ts`). After its own cases a step runs the cases of the earlier steps that are passed. Drafts and passed code live in localStorage (`stratalab.project-kayaks.v1`).

## A project from a file (`#project=file`)

"Open project file…" on the project page (or a drop on it) reads one `*.project.json` of the user's own. It is kept in localStorage (`stratalab.project-file.v1`), never uploaded; progress is per project id (`stratalab.project-file.<id>.v1`). Reader and limits: `src/core/projectFile.ts` (2 MB, every problem listed at once).

```
{ "format": "quaera-trigger-project", "version": 1,
  "project": TriggerProject,            // types.ts
  "lessons": { "<step id>": StepLesson } }   // a step without one is "coming soon"
```

Optional fields, on top of the above:

| Where | Field | What |
|---|---|---|
| step | `on` | the table of the trigger (default: first of `tables`) |
| step | `script: true` | the code is a plain script (a table with constraints), no trigger; `trigger` names its file section |
| case | `fails: true` | the statement must be refused with an error, and `look` still gives `expect` |
| lesson | `simple`, `theory[]`, `quiz[]`, `solutionNotes`, `where` | the rule in simple words, theory, multiple choice with a reason per option, a note per solution line, where it turns up again |
| guess | `words` | two words in place of "Saved." / "Left out." |

A tiny invented project: `tests/helpers/tinyProject.ts`. The style test and the line-by-line rules above are for River Kayaks only.

