# StrataLab

**Practise SQL in the browser on your own CSV and Excel files.** Drop a file, write a JOIN. No install, no account, no server: your data never leaves the browser.

Part of [Quaera](https://quaera.app) — together with [model.quaera.app](https://model.quaera.app) (data modeling) and [flow.quaera.app](https://flow.quaera.app) (processes).

## Why

SQL Server Management Studio is a ~2 GB install plus a database server, a licence or a student setup. To practise a `JOIN` on two spreadsheets you need none of that. StrataLab runs [DuckDB](https://duckdb.org) compiled to WebAssembly right in the page.

## What it does

- **Import** CSV, Excel (any sheet, header row below a title is found), Parquet and JSON — by drag-and-drop. Files saved by a Russian or Portuguese Excel just work: Windows-1251, `;` separators, decimal commas, `31.12.2026` dates.
- **Query** in tabs with SQL completion; `Ctrl+Enter` or `F5` runs the selection or the whole tab (in a Python tab: `Ctrl+Enter` the cell at the cursor, `Shift+Enter` it and on to the next, `Ctrl+Shift+Enter` or `F5` every cell).
- **See** results in a fast grid with column types; copy into Excel, export CSV / Excel, export whole tables as CSV / Parquet (for pandas).
- **Fill** an existing table from a file (drop it onto the table): columns are matched by name, and every row is checked against the table's types, NOT NULL, keys, foreign keys and CHECKs before anything is written — "row 47: customer_id = 999 is not in customers". Insert the good rows, fix the rest.
- **Sample datasets** in one click, each in its own schema: Chinook, Northwind, AdventureWorks LT, Sakila and Quaera's Kaiyo Trading. A link like `lab.quaera.app/#ds=northwind` opens one directly.
- **Generate** sample rows for empty tables (a model you just drew, or your own CREATE TABLE): foreign keys point at existing rows, keys don't repeat, CHECKs hold.
- **Show as model**: one click opens your tables (or a dataset) as an entity-relationship model in [model.quaera.app](https://model.quaera.app); its “Open in StrataLab” brings a model back as empty tables with their keys.
- **Keep** your tables between visits (stored in the browser's private file system).
- **Three dialects** per tab: DuckDB; **SQL Server (T-SQL)**, translated to DuckDB by [sqlglot](https://github.com/tobymao/sqlglot) before it runs, with the T-SQL and the DuckDB SQL side by side and what changed highlighted; and **PostgreSQL**, a real PostgreSQL 18 ([PGlite](https://pglite.dev)) in the page. Copy your tables or a dataset into it, keys included, from the tree.
- **Python & Data Mining workflow** in Python tabs (pandas, NumPy, matplotlib, seaborn in Pyodide over the same DuckDB tables): a **Data analysis cycle cheat sheet** (Exploration, Preprocessing, Processing, Analysis) with runnable examples, **New Python notebook for this table** tailored to any table's columns, **Copy context for AI** (copies schema, summary statistics, current cell, and last output/error with no raw rows), and an optional **bring-your-own-key AI helper** (OFF by default; sends context directly from your browser to Gemini, Claude, or an OpenAI-compatible server you name (Ollama and LM Studio on your own computer, or OpenRouter) only when you click Send, with no raw rows unless explicitly ticked for a single request).
- **How the T-SQL engine works**, what it supports and how it was checked against SQL Server 2025: [docs/tsql-engine.md](docs/tsql-engine.md).
- **Learn** the dialect: in a DuckDB tab, SQL Server habits (`TOP`, `[brackets]`, `ISNULL`, `GETDATE()`) get a "use this instead" hint and a button to run the tab as T-SQL.
- A **welcome screen** (the ? button) says where things are; a **demo shop** dataset is loaded on the first visit.

## Your own questions: a pack file

A lecturer's quiz questions can run in Lab's lesson mode without being in this repository or on any server. They live in a `*.lesson-pack.json` file the teacher keeps (format and rules: [docs/lesson-pack-spec.md](docs/lesson-pack-spec.md); an example on the demo shop: [tests/fixtures/lesson-pack-demo.json](tests/fixtures/lesson-pack-demo.json)). Open `lab.quaera.app/#lesson=sql`, press **Open question pack…** (or drop the file on the page), tick the questions for today (the ones marked ★ in the file come ticked) and press **Start**. Lab checks the file first and lists what is wrong, runs every option that has a query and warns when the right one fails or a wrong one gives the same rows, and keeps the pack on this device so a reload mid-lesson keeps it. Phones never see the pack: they get the step and send back a letter, and the scores are worked out in the teacher's browser. "Private" means not in the open code and not searchable: anyone who has the file, or a pack link made with **Copy pack link**, can read the questions and their answers.

Each question can carry a `length` (short, medium or long: about 20, 45 or 90 seconds to read and answer) and a `section` ("Joins", "Aggregation"). The plan builder lists questions by source and section, filters them by level and length, and **Build a quiz** ticks questions for a number of minutes with a mix of quick, medium and long ones (Light, Balanced, Deep or your own shares); untick or tick by hand afterwards.

## Run locally

```bash
npm install
npm run dev
```

`npm test` runs the unit tests, `npm run build` makes the static site in `dist/`.

## Stack

Vite · React · TypeScript · Tailwind CSS · DuckDB-WASM · PGlite · Pyodide + sqlglot · CodeMirror 6 · TanStack Virtual · SheetJS CE · Zustand. MIT / Apache-2.0, Pyodide MPL-2.0 (served unmodified).

## Licence

Code: [Apache-2.0](LICENSE). Learning content (practice pages, exam prep, lesson and homework questions, guides): [CC BY-NC-SA 4.0](LICENSE-CONTENT). Sample datasets keep their own licences (MIT, BSD-2-Clause, CC BY-NC-SA 4.0): see [public/datasets/NOTICE.md](public/datasets/NOTICE.md). `scripts/build-datasets.py` rebuilds them from their sources. The dialect engines: [public/sqlglot/NOTICE.md](public/sqlglot/NOTICE.md).
