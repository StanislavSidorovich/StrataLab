# Trigger project: how to add the texts of a step

`#project=kayaks[&step=<id>]` is one T-SQL file built from six rules, after two steps that are only read (`tables`, `data`: `src/data/triggerProject/reading.ts`). A step has two layers:

| Layer | File | State |
|---|---|---|
| Pack: rule, tables, cases, reference solution, typical wrong answers | `src/data/triggerProject/kayaks.ts` | all six rules, compared with SQL Server 2025 |
| Lesson: the texts a student reads | `src/data/triggerProject/lessons/<step id>.ts` | all six rules, each with all five levels; a step without a lesson shows as "coming soon" |

Adding a lesson is data only: write the file, add one line to `lessons/index.ts`. The page needs no change. Types with comments: `src/data/triggerProject/types.ts`. Model to copy: `lessons/only-in.ts`.

**Never change a case, an expected result or a solution to make something pass.** They were run on SQL Server. If Lab differs, the interpreter is wrong.

## The steps

| id | Trigger | The editor starts with | `mistake.wrong` can be |
|---|---|---|---|
| `only-in` | `trg_rentals_insert` | `start` | `after-rollback`, `one-variable` |
| `voucher` | the same, extended | the student's step 1 | `inner-join`, `keeps-code` |
| `price` | the same, extended | the student's step 2 | `no-open-end`, `time-of-day`, `null-percent` |
| `twice` | the same, extended | the student's step 3 | `not-compared`, `same-customer`, `only-pairs` |
| `closed` | `trg_rentals_update` (new) | `start` | `new-value`, `no-filter`, `copies-more`, `rollback-all` |
| `status` | `trg_rentals_status` (new) | `start` | `any-update`, `repair-lost`, `one-kayak` |

The numbers 1 to 6 below and in the case ids (`1a` …) count the rules, not the two reading steps before them.

`start` is always required. In rules 2 to 4 it is used only when the student has no `trg_rentals_insert` yet: give the solution of the step before with `____` at the new place.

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

## What a public project also owes

`tests/publicProjects.test.ts` names the field that is missing or wrong. In River Kayaks the case words, the short table descriptions and the rentals table are in `src/data/triggerProject/kayaksWords.ts`; lessons carry `brief`, `theory` with an `outline` point, and `story`.

- Every case has `situation`: one entry per row of the statement, or one per command when there are several. `have` is made only of phrases the test can read back from the database ("Otter is In", "Rental 1: Eel, 2 h, from 1 July 09:00, not returned", …); `tries` names what the statement holds.
- Every rule has `brief`, a skeleton of its own trigger with no condition filled in, and `story`. Every line of `about` is at most 160 characters.
- `timeline.tableOnly: true` for rows on different days: the table is shown and no time line is offered.

## Style

Plain English for a student who writes the first trigger. Explain a term at its first use. Straight quotes, no long dashes (a test checks). A rule about a university, a course or a person never goes in.

## Check

```
npx vitest run tests/triggerProject.test.ts tests/triggerProjectRules.test.ts
npx tsc -p .
```

The first file runs every lesson: the example must give `expect`, the guess must save exactly the `yes` rows, `start` must have a blank, `mistake.wrong` must exist. The pack itself is `tests/triggerProjectPack1.test.ts` and `…Pack2.test.ts`. In the browser: `E2E_PORT=4893 npx playwright test e2e/triggerProject.spec.ts --project=chromium` (it walks both reading steps and all six rules, and the five levels of each).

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
| lesson | `simple`, `theory[]`, `quiz[]`, `solutionNotes`, `continues[]`, `where` | the rule in simple words, theory, multiple choice with a reason per option, a note per solution line, where it turns up again |
| lesson | `gaps[]` | blanks for the levels Tiles and Type, below |
| lesson | `defence[]` | `question` and `answer` for an oral defence, shown after the step is passed; the sample answer opens once the student has written one. Optional `short` (2-3 sentences to say aloud): it opens first, the full `answer` under "More" |
| step | `read` | a step without code, below |
| file | `translation` | English texts for a project written in Russian, below |
| project | `exportDatabase` | the database that Export SQL names in `USE`; default `database`. Give it when the real database has another name: the study file makes `database` and its tables from scratch, so it must never be the real one |
| guess | `words` | two words in place of "Saved." / "Left out." |

### The data a step works on: situations, tables or time lines, the panel

All optional; a file without them looks as before.

| Where | Field | What |
|---|---|---|
| case | `situation[]` | one line per row of the statement, all cases of the step in one table (a press opens a case with its statement and expected rows, a failed one opens by itself): `have` (already in the database), `tries`, `rule`, `ok` (saved or not), optional `result` instead of "saved"/"not saved"; `[[…]]` marks the value that breaks the rule. With `ref` (the row's id on the time line) and `time` (`2026-12-10 11:59`) the time line view draws that row with the moment on it |
| guess row | `ref`, `time` | those rows as a table beside the options, or a small line under each option |
| step | `timeline` | the rows of the rule, drawn as a table (the default) or a time line, one switch for the page: `table`, `id`, `name` (the word for a row), `start`, optional `end`, `status`, `plan` (said when `start` is NULL), `open` (the status of a row still going on), `group`, `where`, and `marks[]` (`table`, `ref`, `time`, `label`, `where`) drawn as dots. Read from the database |
| step | `show` | per table: `columns` shown at first ("All columns" opens the rest) and `where`, the rows of this rule ("All rows") |
| step | `about` | per table a description for this step |
| lesson | `brief` | four lines on the Rule tab of the Data panel: `task`, `wrong`, `need`, `how` |
| lesson, read block | `flow` | optional: chains of 2 to 6 boxes joined by arrows, `[["Pending","Accepted"],["Pending","Declined"]]`: in a lesson above the words of the rule, in a block under its picture. An older Lab leaves it out |
| lesson | `theory[]` | an entry may be `{ text, code?, table?, outline? }`: the code or table stands beside the text; a long theory is read in two columns on a wide window |
| lesson | `theory[].outline` | `true`: the point is a part of the skeleton of the trigger (head, take the new rows, the questions, the message). Besides the theory it stands beside the code on Type, Lines and Blank, in a folded block "Outline". Give it `code` with the empty frame, not the answer |
| step, project | `about` with line breaks | every line is one item of a list (`\n` in JSON); without them a paragraph |
| lesson | `story` | `pairs[]` (`["here", "there"]`), `ask`, `answer`: the lesson's `example` leaves stage 4 and becomes "Same rule, another story" after Check (folded, optional) and "Similar solved example" on the Recipes tab of the panel |
| project | `source` | one line on where the rows come from, beside the SQL of the tables |
| project | `valueWords` | optional: `table.column` → what each value of its `CHECK (column IN (…))` means, shown with "Allowed values" beside a blank that takes a text |

The page's own words around these (column titles, "saved") follow the language of the step's title: Russian or English. Every step with code has a "Data" button: a panel with the rows of the rule and the tables, the rule, and the recipes.

### A translation (`translation`)

Beside `project` and `lessons`, a file may carry `{ "lang": "en", "text": { key: English }, "source": { key: fingerprint } }`. The header of the page then offers EN / RU, English at first (`stratalab.project-lang.v1`). A key is the path of a string (`project.steps.<id>.cases.<id>.what`, `lessons.<step>.defence.0.short`: an entry of a list is named by its `id`, else by its number from 0). Only strings with Russian letters are replaced; the fingerprint is the first 10 hex characters of the SHA-256 of the Russian string, so a text without a key, or changed since it was translated, shows in Russian. Code, ids and everything progress is kept by stay as they are: the answers of the defence are kept by the question of the file, in either language. Rules: `src/core/projectTranslation.ts`.

### How much is on you: the levels of a step

Rules: `src/core/projectLevels.ts`; screen: `src/ui/project/Levels.tsx`. Every level ends in one text of code and Check runs it against the same cases, so another right answer passes. Nothing is compared with the reference.

| Level | What the student sees | Needs |
|---|---|---|
| See | the solution with its notes | `solutionNotes` |
| Tiles | blanks and tiles, some of them extra | a gap with `level: "tiles"` |
| Type | more blanks, no tiles | any gap |
| Lines | only the notes; a line without a note is shown as it is | `solutionNotes` |
| Blank | the editor | nothing |

A step with one level (River Kayaks) shows no switch. Without `gaps` a step opens on Blank with `start` in the editor, as before; with `gaps` it opens on See, and Blank starts empty.

```
"gaps": [{ "line": 9, "text": "inserted", "level": "tiles",      // "tiles": on Tiles and Type; "type": only on Type
           "means": "The table with the new rows.",               // the first hint
           "decoys": ["deleted"] }]                               // extra tiles, optional
```

`line` counts from 1 in the step's own solution, and `text` must stand in that line exactly once (the reader checks). Good numbers: 3 to 5 gaps for Tiles with 2 or 3 extra tiles. An extra tile must make a case fail, so run it as a wrong answer. A note on Lines has to say enough to write the line from it: names, columns, brackets.

Hints of a blank: `means`, the first letters, the answer; a line has its note already, so it starts with the first letters. With at most one answer opened the page offers the next level. The file keeps the code of the highest level passed (on one level the latest); after See it is the solution, the page says so, and the step is not finished yet. Answers are kept under `line:text`, so an updated file drops only the blanks that changed.

### Build the condition (`conditions`)

Optional, per lesson, up to four. An exercise before the code, offered from the level Lines on (and on a step without levels) behind a button, so it is never in the way. Each is one `EXISTS` or `NOT EXISTS`, picked line by line as column, sign, column:

- `title`, `intro`: the question and what it asks, in words.
- `looks`: `other` when another row is searched for (the id is `<>`), `same` when it is the same row as before the change (`deleted`, the id is `=`). The page shows both and marks the one in play.
- `from`: the first line inside the brackets (`SELECT 1 FROM rentals o`); `not: true` for `NOT EXISTS`.
- `table`: a few example rows (`columns`, `rows`, `null` is NULL) that the explanations speak of.
- `lines`: `ask` (the question of the line), `left`, `op` (`=`, `<>`, `<`, `<=`, `>`, `>=`, `IS NULL`, `IS NOT NULL`), `right` (left out with the two NULL signs), `lefts` / `rights` (extra columns offered), `why` (said when the line is wrong, with numbers), `ops` (the same for one particular wrong sign, such as `<=` letting touching times count).

A line is right as written or with its sides swapped. Nothing is run: the check is against the sample.

### Run a case, copy it, and the rounds of a loop

Every case can be run alone (before, statement, after, expected, the `look` query) and copied as a script for SQL Server (`src/core/caseScript.ts`). No field is needed for either. A `WHILE` loop in a trigger is shown round by round from the run itself, with the rows each round changed; nothing about it is written by hand.

### Commands over several lines (`continues`)

`continues: [6, 7]`: these lines of the step's own solution go on with the command of the line above (a list of columns in `SET`, `INSERT INTO` or `SELECT`). On Lines they are one field of several rows under one note, the note of the command's first line; give the continuation lines `null` in `solutionNotes`. Conditions (`WHERE`, `AND`, `EXISTS`) are decisions of their own: leave them out of the list. A line in the list cannot be empty, cannot start a part, and the command it goes on with has a note. Without the field every noted line is a field of its own. What a student had typed line by line is joined into the new field.

### The parts of the code (`blocks`)

`blocks: [{ from, to, question, why }]`, lines of the step's own solution, in order, without overlaps (not every line has to be in one). `question` is what this part answers ("Which rows came in?", "What do we save?"), `why` is one sentence. See, Tiles, Type and Lines show it above the first line of the part; Blank has them behind "Show the plan", which is not counted as a hint. So write them without code: the plan must not give the answer.

### The map of stages

"How a database rule is built" (`src/core/projectStages.ts`, `src/ui/project/Stages.tsx`): read the rule, find the place, list the cases, choose the tool, write it, check, export. It is the same on every step of every project, and a file adds nothing to it. The cards belong to stages by `data-stage`; pressing a stage goes to its card, and the current one follows the card the student works in. A step that is only read says its stage in `read.stage` (1 to 7, default 1); on the first step, when it is one of these, the whole map is open.

### What do you need to do now?

A panel under the editor on Blank (on Lines it is there to read and copy; See, Tiles and Type have none). Eleven questions, each with the move in one sentence, a skeleton with a note per line and a frequent mistake. "Insert at the cursor" puts the skeleton on lines of its own without removing anything, selects its first `____` and is one step for Ctrl+Z (`src/core/snippetPlace.ts`). The same for every project, a file adds nothing: `src/data/triggerProject/recipes.ts`.

A skeleton uses general names only (`your_table`, `parent_table`, `key_id`, `your_id`, `your_column`, `start_col`, `end_col`), so it never solves a step. `tests/recipes.test.ts` runs each one in the interpreter with the names of a school schema: a new or changed skeleton needs its run there.

### Export SQL

`src/core/sqlExport.ts`. From any level: `USE`, then every object once (its last version that passed a Check) in the order of the steps, `GO` after each. No tables, no rows, no words of Lab, no comments (`Keep comments` leaves the student's). `CREATE TRIGGER` becomes `CREATE OR ALTER TRIGGER`, so the file runs again and again; a script step has to be repeatable by itself (`DROP TABLE IF EXISTS` first). Ready code of "Start from here" was never checked, so it stays out, and the page lists what is missing. "Download .sql with tables" is the study file, with the levels in its notes.

### A step that is only read

```
{ "id": "map", "title": "…", "rule": "one or two sentences at the top", "tables": [],
  "read": { "blocks": [ { "title": "…", "text": ["…"], "schema": […], "table": { "columns": […], "rows": [[…]] }, "diagram": { … }, "code": "…", "notes": […], "after": ["…"] } ],
            "quiz": [ …as in a lesson, at least one ] } }
```

A block needs only its `title`. `schema` draws tables as boxes: `{ name, about, columns: [{ name, key: "PK" | "FK", note }] }`. On a wide window they stand in two columns, the tallest on the left; `about` with line breaks is a list.

`diagram` draws boxes with arrows (`src/core/diagram.ts`, `src/ui/project/Diagram.tsx`):

```
"diagram": { "boxes":  [{ "id": "loans", "title": "loans", "order": 3, "rows": ["loan_id", "bike_id"], "about": "…" },
                        { "id": "bikes", "title": "bikes", "order": 1 }],
             "arrows": [{ "from": "loans", "to": "bikes", "label": "bike_id" }] }
```

A box needs `id` and `title`; `order` is a number badge (filled 1st, 2nd…) and the boxes are drawn in that order, those without it last. On a wide page the boxes stand in columns by level, left to right: first those that refer to nothing, then those that refer only to these, and so on; the order above holds inside a column. They stand in one column on a narrow page, when the columns would be under 200 px each, and when the references make a ring (a box that refers to itself too). An arrow goes from the table that refers (`from`) to the one it refers to (`to`); `label` stands in the box it starts from. 1 to 20 boxes and 1 to 40 arrows. The reader refuses a repeated box id, an arrow to an unknown id and an empty list. A screen reader gets the same picture as a list of sentences. The step is done when every question has an answer; it has no lesson, no trigger and is not counted as a rule.

Tiny invented projects: `tests/helpers/tinyProject.ts`, and `tinyLevels.ts` with all of the above. The style test and the line-by-line rules above are for River Kayaks only.

