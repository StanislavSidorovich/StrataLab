# Lab: lesson question pack from a file (spec, hub 2026-12-05)

Goal: a lecturer's quiz questions (first case: the DBMS lecturer's Music Festivals quiz, 23 questions) run in Lab's lesson mode
**without being in the public repo or on a server**. The code is open; the questions live in a file the owner keeps.
The teacher opens the file, ticks the questions for today on the existing plan builder, runs the lesson as now.

Honest limit (write it in the UI help and README): "private" means not in the open code and not searchable. Whoever has
the file or the link can read questions and answers. Enough for a class quiz.

## Where it fits in the code (read first)

- Lesson mode: `src/ui/LessonPage.tsx`, `src/core/lesson.ts` (`PlanItem`, `parsePlan`, `PLAN_PRESETS`, `PlanCatalog`,
  `planFromHash`), questions `src/data/lessonVotes/*.ts` (type `WarmQuestion`), fill questions `src/data/lessonFill.ts`.
- `#lesson=sql` with no plan is the teacher's plan builder: the pack's questions appear there as a new group with checkboxes.
- Phones: `src/data/lessonPhone.ts` (`phoneItems()`, the answer key from the bundle) and `src/ui/PhoneResult.tsx`
  (`fallback` for a key it does not know). A pack item is NOT in the phone bundle: the phone shows its own letter and the
  fallback ("See the answer on the board"), never a wrong key. Phones never load the pack.
- Option count (v0.96.0): a question with 2 or 3 options gets as many buttons on the phones. The teacher adds the count
  to the room's label (`q_label`: "Step 6 of 12 · A–C", `labelWithOptions` in `src/core/voting.ts`); the phone reads it
  back and strips it (`splitLabel`). No count, or one the phone cannot read, means A–D. A vote for a letter past the
  count (a stale phone, a crafted request; the server takes A–D for any key) is ignored by the live bars, the results
  slide and the scores: as if never sent. No migration.
- Scores: `src/core/lessonScores.ts` works teacher-side against the plan's `ResultItem` list, so pack items score with
  the right letter from the pack. Supabase keeps keys and letters only, as now. No migration.

## File format (`*.lesson-pack.json`, version 1)

```json
{
  "format": "quaera-lesson-pack", "version": 1,
  "id": "music-festivals", "title": "Music Festivals quiz", "author": "…",
  "schema": "music_festivals",
  "setup": "optional: T-SQL script that creates and fills the tables",
  "questions": [ { "id": "q1", "topic": "…", "level": "easy|medium|hard", "star": true,
                   "length": "short|medium|long", "section": "Joins",
                   "question": "…", "right": 1, "why": "…",
                   "options": [ { "text": "…", "sql": "optional", "mssql": "optional SQL Server message", "why": "…" } ] } ]
}
```

Questions are `WarmQuestion` plus `star` (pre-ticked in the builder). Reuse the type; write a validator, not a second model.
The schema/kinds stay open for a v2 `"tasks"` array (practice tasks with an answer query, for course datasets on the
practice book); v1 refuses a pack that has only `tasks` with a clear message, ignores nothing silently.

## Behaviour

1. **Open**: "Open question pack…" on the plan builder (file picker) and drag-and-drop of the file onto it. Also
   `#lesson=sql&pack=<deflate+base64url>` (same codec as Flow share / Model `#sql=`; reuse Lab's `ddlLink` helpers)
   and "Copy pack link" in the builder. If the link would exceed 30 000 characters (a pack with a big `setup`), say so
   and offer the file instead.
2. **Remember**: the open pack is kept on this device (IndexedDB or localStorage key `stratalab.lessonPack.v1`), so a
   reload in the middle of the lesson keeps it. "Close pack" removes it. Storage unavailable: works in memory, one line
   says it will be gone after a reload.
3. **Plan items**: `p:<packId>:<n>` (n = 1-based position in the file). `parsePlan` accepts it; `planFromHash` keeps it
   only if that pack is open, else lists it under skipped with "open the pack file first". `PLAN_PRESETS` unchanged.
4. **Builder**: group "From <title>" with all questions, ★ ones ticked, topic and level shown, select all / none,
   count of ticked; ticked ones go into the plan in file order, mixable with built-in items. The plan link stays short
   (it carries keys, not text).
5. **Dataset**: if `schema` is given and its tables are not loaded, the start slide says "Load the course script first"
   with the existing course-script guide; if `setup` is present, a "Load tables from the pack" button runs it in a
   T-SQL tab path (same as a course script). Click-to-run options run against that schema; DML options inside
   `BEGIN … ROLLBACK` as the ROADMAP item says.
6. **Check on open** (before saving the pack): every option that has `sql` is run if the tables are there; the `right`
   one must answer, a wrong one must fail or answer differently. Show a list of problems; the teacher may still use the
   pack (a warning, not a refusal), because the tables may load later.

## Edge cases

- Empty: no questions, or zero ticked → builder says so, Start disabled. Empty file → "This file is empty."
- Bad file: not JSON, wrong `format`, `version` > 1 ("made by a newer Lab"), `right` outside options, 1 or more than 4
  options, duplicate ids, missing question text → one readable list of what is wrong, nothing opened.
- Size: refuse a file over 2 MB; more than 200 questions → refuse with a message.
- Duplicates: opening the same pack again replaces it (by `id`), no second group. Another pack replaces the first
  (one pack at a time in v1), with a confirm if a lesson is running.
- Formats: file encoding UTF-8 with or without BOM; questions are text, rendered as text (no HTML) — this is a file from
  someone else: treat it as data (same rule as the AI audit). Keys are lower-cased and checked `^[a-z0-9-]{1,40}$`.
- Failures: link payload broken → "This pack link is damaged", plan builder still opens; a phone with a pack key shows
  the fallback; the teacher's laptop without Supabase still runs the slides.

## Tests and checks

- Unit: validator (every bad case above), codec round trip, `parsePlan`/`planFromHash` with `p:` items, scores with a
  pack item.
- An example pack on the demo shop in `tests/fixtures/lesson-pack-demo.json` (our own questions, public; never the lecturer's).
- e2e on the production build (`lab-preview`): open the fixture file, untick two, start, vote from one phone page,
  results slide, scores CSV includes the pack items; reload keeps the pack; damaged link message.
- `.gitignore`: add `private/` (course packs live in `lab/private/course/`, never committed).
- ROADMAP entry, version bump (minor), README one paragraph "Your own questions: a pack file".

Out of scope v1: practice tasks from a pack on `#practice=…` (v2, course datasets), several packs at once, editing
questions in the browser, encryption.

## As built (v0.93.0, 2026-12-05)

Code: `src/core/lessonPack.ts` (file check, link codec, plan order, DML rollback), `src/ui/lessonPackStore.ts` (the open pack,
localStorage `stratalab.lessonPack.v1`), `src/ui/LessonPage.tsx` (`PackBox`, `PackView`, `checkPack`), `src/ui/LessonPlanSlides.tsx`
(strip, schema slide, `resultItems` for `p:` items). Tests: `tests/lessonPack.test.ts`, `e2e/lessonPack.spec.ts`; example pack
`tests/fixtures/lesson-pack-demo.json` (our demo shop only).

Where it differs from the text above, and why:

- **Pack id: at most 32 characters**, not 40. The room key of a step is `p:<packId>:<n>` and Supabase keeps a key of 40 characters
  at most (`supabase/0001`), so 2 + 32 + 1 + 3 (n ≤ 200) = 38. Question ids keep `^[a-z0-9-]{1,40}$` (they never leave the browser).
- **Optional fields**: `topic`, `level` (default medium), `why`, `star`, an option's `sql` / `mssql` / `why`. `level` takes easy,
  medium or hard; hard is shown as "tricky" (the slide's own word). `mssqlOnly: true` marks an option DuckDB runs but SQL Server
  refuses (the check does not compare it). `dialect: "tsql"` gives SQL Server's integer arithmetic, as for built-in questions.
- **2 to 4 options**; a phone always offers A to D (it does not know the question).
- **Tasks**: a pack with only `tasks` is refused with a message; `tasks` next to `questions` are named under the pack ("not used yet").
- **Schema**: an option's query runs with `search_path = '<schema>,main'` (put back afterwards), so `FROM festival` finds the course
  table; the Kaiyo dataset is not loaded for a course schema. `demo` and `quaera` count as always there (Lab loads them itself).
- **Setup**: "Load tables from the pack" opens the script in a T-SQL tab and runs it there (the course-script path, which may ask
  for a dataset name). Not covered by e2e.
- **Check on open**: runs once the engine is up and the schema's tables are there, each time the plan builder shows the pack
  (after a reload too). A wrong option that gives the same rows as the right one is not reported when the right one changes rows.
- **Phones**: a pack step shows "Closed, look at the screen" and the phone's own letter after Reveal (PhoneResult's fallback), and
  from the first pack step on the phone lists no tables (it cannot know a course schema's).
- **Plan size**: a plan holds at most 20 items (`PLAN_MAX`), as before: a 23-question pack runs in two plans, or with some unticked.
- **Ticks**: the pack's ticked questions go into the plan in file order, in the places the ticks gave them among built-in items.
- **One pack at a time**: opening another asks first in the builder; a pack link while a plan with pack steps is in the address asks too.

## Length and section (v0.97.0, 2026-12-05)

Two optional fields on a question, still format version 1 (a file without them opens as before):

- `length`: `"short"`, `"medium"` or `"long"` (`"quick"` is read as short; any case). The plan builder shows it as a chip:
  Quick ≈20 s (one word or one number, a short query), Medium ≈45 s (what does this return), Long ≈90 s (read whole queries).
  A question without `length` counts as medium; a pack where no question has one says "This pack has no length tags".
- `section`: free text, at most 40 characters ("Filtering", "Joins", "Aggregation"). The builder lists the pack's questions
  under their sections; a question without one is listed under its `topic` (or "Questions").

Any other value is a problem `readPack` lists with the others, and nothing opens. Pack links (`#lesson=sql&pack=`) carry both.

Every built-in vote question (warm-up `w`, demo shop `d`, vote on code `v`) has both; `tests/quizBuild.test.ts` holds that.

**Plan builder contents**: sources in this order: the open pack, Kaiyo Trading (w, v), Demo shop (d, f), Write code (t), Slides;
inside each, its sections; each source and section folds, with its count and how many are ticked; Collapse all / Expand all.
Filters: level and length (rows without a length, tasks, fill the gaps and slides, are hidden while a length is chosen).

**Build a quiz** (`src/core/quizBuild.ts`): minutes (5 to 40, default 15) and a mix of quick / medium / long as a share of
questions: Light 60/30/10, Balanced 40/40/20 (default), Deep 20/40/40, or Custom (three whole numbers adding up to 100, else an
inline error and no build). Source: the open pack, else the dataset chosen there (Kaiyo Trading or Demo shop). Time per question:
20 / 45 / 90 s plus 15 s for Reveal. It takes the most questions whose share-out by the mix fits the minutes, a length the pool
lacks from the nearest length (a note says so), then one more while one still fits; inside a length ★ first, then the section
with fewest picks, then a seed (Shuffle draws a new one). It replaces the ticks of that source's questions, keeps other ticks
(slides, other kinds), keeps the room a plan has (20 items) and file order. Summary line from what is ticked now, so a hand
untick updates it: "12 questions, ≈14 min: 6 quick, 4 medium, 2 long". Notes: a short length, a pool smaller than the minutes
("All 6 questions are ticked, ≈7 min: fewer than 10 minutes."), the plan's limit, minutes too few for one question.

## Fill the blank and line breaks (v0.97.1, 2026-12-06)

No new field; still format version 1, and every file that opened before opens the same.

- **A question with a blank** (three or more underscores, `____`, in `question`): an option that has a `sql` different from its
  `text` shows only its `text` (the words that fill the blank, `HAVING`) on the question slide, so the class reads the words, not
  four whole queries. After Reveal the answer page shows the right option's words with its query (the words marked inside it when
  they are in it as written, else the query under them), and a click on any option runs its query as before (the pack's schema,
  `BEGIN … ROLLBACK` around a change). The phones still show letters only.
- An option with no `sql`, or whose `text` is its whole query, keeps the old behaviour. So does any question without a blank: its
  options show their query under the words, as before. A blank with no queries on its options is plain text, as before.
- `text` is required, so a blank's words are never empty (an empty or all-spaces `text` is refused, as before). In a question with
  a blank, an option with a query whose `text` is longer than 120 characters is refused (`readPack` lists it): shorten it to the
  words, or drop the blank to keep a description with its query under it.
- **Line breaks in `question` are kept** on the slide and on the answer page. Windows line ends (`\r\n`) are read as one break and
  spaces at line ends are dropped. Lines that read as SQL (they start with an upper-case keyword such as `SELECT`, `FROM`, `WHERE`,
  `GROUP BY`, `HAVING`, `JOIN`, `ON`, `AND`, `DELETE`, `UPDATE`, or a `)`, and the lines under them that are indented or start with
  the blank) form one code block;
  the other lines stay running text with `code` in backticks. Text stays text: no HTML. A long line wraps; a code block taller than
  40% of the window scrolls inside itself (the slide first steps its text down), so the slide still fits one screen. A question with no line break is shown as before.

Example (the demo shop's own fixture, `tests/fixtures/lesson-pack-blank.json`):

```json
{ "id": "b1", "question": "Customers with more than three orders. Which word fills the blank?\nSELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\n____ COUNT(*) > 3;",
  "right": 1,
  "options": [ { "text": "WHERE", "sql": "SELECT customer_id, COUNT(*) AS orders FROM orders GROUP BY customer_id WHERE COUNT(*) > 3;", "why": "…" },
               { "text": "HAVING", "sql": "SELECT customer_id, COUNT(*) AS orders FROM orders GROUP BY customer_id HAVING COUNT(*) > 3;", "why": "…" } ] }
```

## The result of a question with number or word options (v0.103.0, 2026-12-08)

When the right option has no `sql` ("3", "Never headlined"), the answer page runs one query and shows its first rows beside the why:

1. the question's optional field `"answerSql"`, if present;
2. else the SQL lines of the question's own text, a blank (`____`) filled with the right option's text.

`answerSql` (optional, text, at most 20000 characters, format version still 1) is **one** SELECT, INSERT, UPDATE or DELETE statement.
Anything that changes rows runs inside `BEGIN … ROLLBACK`; the page then says how many rows it changed. Write `answerSql` when the
query in the text does not put the answer in its first two rows (add a `WHERE` that keeps the row the question asks about), or when
the text has no query. A query derived from the text that fails shows nothing; a failing `answerSql` is said on the slide and by the
check on open.

When the right option has `mssql`, or its text says "error" or "fails", nothing is derived from the text and an `answerSql` that
changes rows is **not run**: DuckDB lacks some of SQL Server's checks (a foreign key added after the table was made), so its result
would contradict the slide. A SELECT as `answerSql` still runs (for example the rows that block a DELETE).

Tables under the question before Reveal: those the question's text names after FROM, JOIN, INTO or UPDATE, then the right option's
`sql`, then the other options'; at most three, each with its column names and two rows.
