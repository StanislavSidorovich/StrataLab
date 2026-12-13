# WebKit, Firefox and phone pass for v0.119–v0.124 (2026-12-13)

Playwright 1.65, production build (`vite preview`), `E2E_PORT=4818`, one worker. First run: 12 spec groups on WebKit and Firefox
(224 passed, 16 failed, 24 skipped by the specs' own switches: `lessonBlank` projector ×3, `lessonModel` ×3, `lessonZoom` ×6, per browser).
After the fixes: the 14 specs that touch these versions on all three browsers (Chromium 100% green, WebKit and Firefox below).
Screenshots: `docs/phone-pass-2026-12-13/` (375×812 WebKit touch; `audit.json` has the numbers for 375, 390, 768 and dark).

## Results per spec (WebKit / Firefox, after fixes)

| Spec | WebKit | Firefox | Note |
|---|---|---|---|
| stepMode (lesson screen, One by one) | pass | pass | |
| starterSheets | pass | pass | one WebKit failure in the long run (`last card…`), passes alone: load |
| goDeeper | pass | pass | was fail on WebKit (below): fixed |
| practiceMenu | pass | pass | |
| triggerTrace | pass | pass | |
| exam, firstVisit, phoneResult | pass | pass | |
| phoneHeader (new) | pass | pass | |
| topicFilter | pass alone, flaky in a long run | pass | a link followed while the page is still starting is not seen; test now waits for the engine |
| libraryBook | pass | pass | Firefox needed a longer timeout (≈60 examples, one engine) |
| lessonFix | pass (ratio fix) | 1 fail: lost-network step logs a CORS console error in Firefox | presenter/phone room; test-only |
| lessonEndQuiz | 1 fail (timer shows `+6 s`, expects `+5 s`) | 2 fail (same CORS console error) | presenter timer on a fake clock; not changed |
| lessonStart | 1 fail: 416 vs 411 px at 1093×526 | pass | WebKit font metrics, 5 px; presenter laptop screen |
| lessonStemTables | 2 fail | pass | Playwright WebKit has no OPFS: "saved database would not open", the kept tables are gone after the page change; environment |
| practice (section list width drag) | 3 fail: drag moves 48 px, not 60 | pass | desktop handle only (hidden under 900 px); not fixed |
| lesson, lessonNumber, lessonPack, lessonTables, lessonTheme | pass | pass | |

## Phone pass (WebKit, 375×812 and 390×844 touch, 768×1024, dark at 375)

Looked at: All topics, a section One by one (topic card, Go deeper open, task switcher, Check, Prev/Next, Tables), trigger trace, `#sheet=library`, Practice menu (Help > Practice on a phone).

| Finding | Status |
|---|---|
| Page scrolled sideways while DuckDB started (80 px at first, then 17 px; "Tables" and "Aa" cut off at the right edge). The loading badge did not fit beside File / Tables / Help / Aa | fixed: the badge shows from 420 px; the result pane still says the engine is starting. Test `phoneHeader.spec.ts` |
| Task switcher, Prev/Next, Check, Hint, mode switch, Go deeper tabs 24–28 px high | fixed at ≤767 px: 40 px (`practiceSteps.css`). The sticky practice header grew by about 13 px (108 → 121). Chips now take 2–3 rows |
| Go deeper step with a long example: the topic column height flipped between 3150 and 4000 px every 200 ms (WebKit), links moved under the finger, Playwright could not click | fixed: the lazy editor (`CellEditor`) no longer goes back to its placeholder once made. Test in `goDeeper.spec.ts` (fails on WebKit without the fix: heights `[4045, 3163, 3826]`) |
| The Tables pane scrolled the topic column to itself when the pane was made again as the engine became ready (a learner reading Go deeper was dragged down) | fixed: scroll into view only when it opens later, not on the first render |
| 1.5× practice text at 375: no sideways scroll, no cut text (`iphone375-zoom15-*.png`) | pass |
| localStorage unavailable at 375, first visit of Go deeper: no errors, hard section opens (`iphone375-no-storage-*.png`; the spec `goDeeper` "without localStorage" passes on WebKit and Firefox) | pass |
| Dark theme at 375 | no new problems (`iphone375dark-go-deeper-open.png`) |
| Trigger trace under results: lines wrap, nothing cut, level indent kept | pass |
| Practice menu on a phone: opens inside the window, all rows readable; rows are 32 px high | left (below 40 px) |
| Rest of the workbench (File, Tables, Run, Explain, editor toolbar, result tabs, tab strip) is 17–34 px | left: an app-wide change, not for this week |
| Sticky practice header: 121 px (All topics: 156 px) of 812 = 15–19 % of the screen | left: a layout redesign (collapse it on scroll), written down |
| Each Go deeper step with an example is about 3000 px tall in the narrow column at 1366×768 (the example editor is 1500 px) | left: a content/layout question for the hub |

## Not fixed, for the hub

- `topicFilter` and `starterSheets` fail now and then in a long WebKit run (the engine takes seconds); both pass alone. A hash link followed within the first second of a page start is dropped (the app listens for `hashchange` only after it boots): rare for a person, but possible.
- Playwright's WebKit shows the "saved database would not open, so this tab works in memory" banner (150 px at 375). Whether real iPhone Safari does is unknown: see the list below.

## For a real iPhone check

1. Does the yellow "works in memory" banner show on iPhone Safari (normal and private tab)? It takes 150 px at the top.
2. DuckDB start time on a mobile network; the header must not jump (badge hidden under 420 px).
3. Go deeper long example: scroll the topic column through it by finger; no jumping.
4. The 40 px chips and buttons: thumb reach, three rows of chips in sections with 17 tasks.
5. Keyboard: tapping a task editor raises the keyboard; the sticky Check bar must stay visible above it.
6. Toasts over actions after Check; Practice menu inside Help; Tables sheet (fixed, 85 % height) closing by tap outside.
7. Landscape orientation (not tested).
