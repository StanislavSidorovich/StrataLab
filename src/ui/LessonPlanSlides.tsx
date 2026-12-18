// The two slides a lesson plan can hold besides questions and tasks: `s` the schema (the tables the plan uses, with keys and links)
// and `r` the results (every vote of the plan with its votes and the share who were right). Rules: src/core/lessonSchema.ts, lessonResults.ts.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { LETTERS, arrange, warmOptions, planKey, stemParts, stepLabel, type LessonTable, type PlanItem, type QuestionLength } from '../core/lesson'
import { countedItems, hardestFirst, podiumColumns, scoredOutOf, type QuizRecord } from '../core/lessonQuiz'
import { rightQuery } from '../core/lessonFill'
import { HANDS_KEY, computeResults, readHands, shortText, sourceText, type HandsStore, type ResultItem, type ResultRow } from '../core/lessonResults'
import { linkText, schemaOf, tablesOfQueries, type SchemaTable } from '../core/lessonSchema'
import { QUESTION_TABLES_MAX, questionTables } from '../core/packSchema'
import { ApiError, fillRead, readScores, roomSummary } from '../core/voteApi'
import { ASK_MODE, ASK_WORDS, computeScores, scoresCsv, scoresFileName, topThree, type ScoreRow, type ScoresData } from '../core/lessonScores'
import type { FillRow } from '../core/lessonFill'
import { TEACHER_POLL_MS, type Counts } from '../core/voting'
import { SECTIONS } from '../data/sqlPractice'
import { SHOP_VOTES, VOTES, WARMUP } from '../data/lessonVotes'
import { FILL_ANSWERS } from '../data/lessonFillAnswers'
import { FILL_QUESTIONS } from '../data/lessonFill'
import { FIX_QUESTIONS } from '../data/lessonFix'
import { FIX_ANSWERS } from '../data/lessonFixAnswers'
import { fixedQuery } from '../core/lessonFix'
import { SHOP_KEYS, SHOP_TABLES } from '../data/shopTables'
import { tasksOf } from '../data/practiceBook'
import { averageSeconds, medians, questionTimes, quizTimeText, timingEnd } from '../core/lessonTiming'
import { keepTiming, loadTiming } from './lessonTimingStore'
import { useRoom } from './LessonRoom'
import { currentPack } from './lessonPackStore'

/** The lesson the screen belongs to (its room key): typed hand counts are kept under it for this browser session. */
export const ScopeContext = createContext<string | null>(null)

// ------------------------------------------------------------------ hand counts kept for the lesson

const hands = (): Storage | null => {
  try {
    return sessionStorage
  } catch {
    return null
  }
}
export const loadHands = (scope: string | null): Record<string, string[]> => {
  if (!scope) return {}
  try {
    return readHands(hands()?.getItem(HANDS_KEY) ?? null)[scope] ?? {}
  } catch {
    return {}
  }
}
export function saveHands(scope: string | null, key: string, raw: string[]): void {
  if (!scope) return
  try {
    const all: HandsStore = readHands(hands()?.getItem(HANDS_KEY) ?? null)
    all[scope] = { ...all[scope], [key]: raw }
    hands()?.setItem(HANDS_KEY, JSON.stringify(all))
  } catch {
    /* kept for this screen only */
  }
}
export const useScope = () => useContext(ScopeContext)

// ------------------------------------------------------------------ what a plan's items say

const DATA = SECTIONS.flatMap((s) => s.blocks).find((b) => b.kind === 'tables')
const ALL_TABLES = DATA?.kind === 'tables' ? DATA.tables : []
const ALL_KEYS = DATA?.kind === 'tables' ? (DATA.keys ?? []) : []

/** Every query one plan item shows: the options of warm-ups and votes, the right query of a fill question, the solution of a task. */
export function sqlsOfItem(it: PlanItem): string[] {
  const out: string[] = []
  if (it.kind === 'w' || it.kind === 'd' || it.kind === 'p') {
    const q = it.kind === 'p' ? packQuestion(it) : (it.kind === 'w' ? WARMUP : SHOP_VOTES)[it.n - 1]
    if (q) for (const o of warmOptions(q)) if (o.sql) out.push(o.sql)
  } else if (it.kind === 'v') {
    const q = VOTES[it.set]?.[it.n - 1]
    if (q) out.push(q.right, ...q.wrong.map((w) => w.sql))
  } else if (it.kind === 'f') {
    const q = FILL_QUESTIONS[it.n - 1]
    const accepted = q && FILL_ANSWERS[q.id]
    if (q && accepted) out.push(rightQuery(q.template, accepted))
  } else if (it.kind === 'x') {
    const q = FIX_QUESTIONS[it.n - 1]
    const a = q && FIX_ANSWERS[q.id]
    if (q && a) out.push(fixedQuery(q.start, a.from, a.to))
  } else if (it.kind === 't') {
    const s = SECTIONS.find((x) => x.id === it.set)
    const t = s ? tasksOf(s)[it.n - 1] : undefined
    if (t) out.push(t.solution)
  }
  return out
}

/** The question of a pack item, when that pack is the one open here. */
export function packQuestion(it: Extract<PlanItem, { kind: 'p' }>) {
  const pack = currentPack()
  return pack && pack.id === it.pack ? pack.questions[it.n - 1] : undefined
}

/** A pack item whose pack runs on the demo shop (`"schema": "demo"`) shows the shop's tables, like `d` and `f`. */
const onShop = (it: PlanItem): boolean => it.kind === 'd' || it.kind === 'f' || it.kind === 'x' || (it.kind === 'p' && currentPack()?.id === it.pack && currentPack()?.schema === 'demo')
/** A pack item on a course schema (not Lab's own tables): no strip of Kaiyo tables for it. */
const onCourseSchema = (it: PlanItem): boolean => it.kind === 'p' && !onShop(it) && !!currentPack()?.schema

/** Every query a plan's items show. */
const sqlsOf = (items: readonly PlanItem[]): string[] => items.flatMap(sqlsOfItem)

/** The queries written in a question's own text (its code lines), '' when none. */
function stemSql(it: PlanItem): string {
  const q = it.kind === 'w' ? WARMUP[it.n - 1] : it.kind === 'd' ? SHOP_VOTES[it.n - 1] : it.kind === 'p' ? packQuestion(it) : it.kind === 'v' ? VOTES[it.set]?.[it.n - 1] : undefined
  return q ? stemParts(q.question).filter((p) => p.kind === 'code').map((p) => p.text).join('\n') : ''
}

/** The tables one question's queries use (the strip under it on the projector): metadata, key = first column; the demo shop's for `d` and `f`. */
export function stripTables(it: PlanItem): { schema: 'quaera' | 'demo'; tables: (LessonTable & { key: string })[] } {
  const shop = onShop(it)
  if (onCourseSchema(it)) return { schema: 'quaera', tables: [] }
  const all: readonly LessonTable[] = shop ? SHOP_TABLES : ALL_TABLES
  // the tables the question's text names come first, then those of its queries; at most three stand on the slide
  const known = all.map((t) => t.name)
  const names = [...questionTables(stemSql(it), undefined, [], known, known.length), ...tablesOfQueries(sqlsOfItem(it), all)]
  const tables = [...new Set(names)].slice(0, QUESTION_TABLES_MAX).map((n) => all.find((t) => t.name === n)!).map((t) => ({ ...t, key: t.columns[0] }))
  return { schema: shop ? 'demo' : 'quaera', tables }
}

/** A plan with demo shop questions describes the demo shop (the phone follows the same rule by the question key: isShopKey). */
export const isShopPlan = (items: readonly PlanItem[]): boolean => items.some(onShop)

/** The tables of the plan, with keys and links; all of the Kaiyo tables when the plan runs no query. */
export function planSchema(items: readonly PlanItem[]) {
  if (isShopPlan(items)) return schemaOf(SHOP_TABLES.map((t) => t.name), SHOP_TABLES, SHOP_KEYS) // all four: the class sees the whole shop once
  const names = tablesOfQueries(sqlsOf(items), ALL_TABLES)
  // a plan of course-schema pack questions only: Lab knows no row meanings or links for those tables (the slide says where they are)
  if (!names.length && items.some(onCourseSchema)) return []
  return schemaOf(names.length ? names : ALL_TABLES.map((t) => t.name), ALL_TABLES, ALL_KEYS)
}

/** How many options a vote item has (2 to 4), for the phones' buttons; undefined for anything else, or a pack that is not open here (A to D). */
export function itemOptions(it: PlanItem): number | undefined {
  if (it.kind === 'p') return packQuestion(it)?.options.length
  if (it.kind === 'w') return WARMUP[it.n - 1]?.options.length
  if (it.kind === 'd') return SHOP_VOTES[it.n - 1]?.options.length
  if (it.kind === 'v') {
    const q = VOTES[it.set]?.[it.n - 1]
    return q ? arrange(q, it.n - 1).length : undefined
  }
  return undefined
}

/** A vote question's length tag, for the presenter timer; undefined (counted as medium) for a fill question or an untagged one. */
export function itemLength(it: PlanItem): QuestionLength | undefined {
  if (it.kind === 'p') return packQuestion(it)?.length
  if (it.kind === 'w') return WARMUP[it.n - 1]?.length
  if (it.kind === 'd') return SHOP_VOTES[it.n - 1]?.length
  if (it.kind === 'v') return VOTES[it.set]?.[it.n - 1]?.length
  return undefined
}

/** The votes of a plan as the results slide lists them: step, key, short question, the right letter. */
export function resultItems(items: readonly PlanItem[]): ResultItem[] {
  const out: ResultItem[] = []
  items.forEach((it, i) => {
    if (it.kind === 'w' || it.kind === 'd' || it.kind === 'p') {
      // a pack question is scored here, by the teacher's browser, from the pack: the server and the phones never hold its answer
      const q = it.kind === 'p' ? packQuestion(it) : (it.kind === 'w' ? WARMUP : SHOP_VOTES)[it.n - 1]
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), right: LETTERS[q.right], options: q.options.length })
    } else if (it.kind === 'v') {
      const q = VOTES[it.set]?.[it.n - 1]
      const a = q ? arrange(q, it.n - 1) : []
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), right: a.find((o) => o.right)!.letter, options: a.length })
    } else if (it.kind === 'f') {
      const q = FILL_QUESTIONS[it.n - 1]
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), fill: FILL_ANSWERS[q.id] })
    }
  })
  return out
}

// ------------------------------------------------------------------ s: the schema slide

interface SlideNav {
  n: number
  count: number
  go: (m: number) => void
}

function SlideBar({ crumb, nav }: { crumb: string; nav: SlideNav }) {
  return (
    <div className="lesson-bar">
      <span className="lesson-crumb">
        <b>{crumb}</b>
      </span>
      <span className="lesson-nav">
        <button className="btn" disabled={nav.n <= 1} onClick={() => nav.go(nav.n - 1)} aria-label="Previous">
          <ArrowLeft size={16} />
        </button>
        <b data-testid="lesson-position">{stepLabel(nav.n, nav.count)}</b>
        <button className="btn" disabled={nav.n >= nav.count} onClick={() => nav.go(nav.n + 1)} aria-label="Next">
          <ArrowRight size={16} />
        </button>
      </span>
    </div>
  )
}

/** `course`: what the slide shows when the plan's tables are a course schema (a question pack), drawn by LessonPage from the database. */
export function SchemaSlide({ items, nav, course, model }: { items: readonly PlanItem[]; nav: SlideNav; course?: ReactNode; /** draws the plan's own tables as a data model (LessonPage); the plain cards without it */ model?: (tables: SchemaTable[]) => ReactNode }) {
  const tables = useMemo(() => planSchema(items), [items])
  const shown = new Set(tables.map((t) => t.name))
  return (
    <>
      <SlideBar crumb="The tables" nav={nav} />
      <div className="lesson-body" data-testid="schema-slide">
        {tables.length === 0 && course}
        {model && tables.length > 0 ? model(tables) : null}
        <div className="lesson-schema">
          {(model ? [] : tables).map((t) => (
            <section key={t.name} className="lesson-fold lesson-schema-card" data-testid={`schema-${t.name}`}>
              <h3 className="mono">{t.name}</h3>
              <div className="lesson-muted">one row: {t.row}</div>
              <div className="lesson-cols">
                {t.columns.map((c) => (
                  <span key={c} className={`mono lesson-col${c === t.key ? ' key' : ''}`}>
                    {c}
                    {c === t.key ? ' · key' : ''}
                  </span>
                ))}
              </div>
              {t.links.filter((l) => shown.has(l.to)).map((l) => (
                <div key={l.from} className="mono lesson-schema-link" data-testid="schema-link">
                  {linkText(t.name, l)}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ r: the results slide

/** Median seconds to answer, by step: the running room's; after "End voting", the last room's. */
function timesOf(code: string | null, items: readonly { key: string }[]): Record<string, number> {
  const t = loadTiming()
  return code && t.code !== code ? {} : medians(t, items.map((it) => it.key))
}

function onScreenOf(code: string | null, items: readonly { key: string }[]): Record<string, number> {
  const t = loadTiming()
  return code && t.code !== code ? {} : questionTimes(t, items.map((it) => it.key))
}

/** When each step first opened on the teacher's laptop (the start of every response time in the top 3); empty for another room. */
function openedOf(code: string | null, items: readonly { key: string }[]): Record<string, number> {
  const t = loadTiming()
  if (code && t.code !== code) return {}
  return Object.fromEntries(items.flatMap((it) => (t.steps[it.key] ? [[it.key, t.steps[it.key].opened] as const] : [])))
}

function quizTimeOf(code: string | null, items: readonly { key: string }[]): string | null {
  const t = loadTiming()
  return code && t.code !== code ? null : quizTimeText(t, items.map((it) => it.key))
}

export function ResultsSlide({ items, nav, goStep, quiz }: { items: readonly PlanItem[]; nav: SlideNav; goStep: (step: number) => void; quiz: QuizRecord }) {
  const room = useRoom()
  const scope = useScope()
  const code = room?.state.phase === 'live' ? room.state.code : null
  const [phones, setPhones] = useState<Record<string, Counts> | null>(null)
  const [missing, setMissing] = useState(false)
  const [fills, setFills] = useState<Record<string, FillRow[]> | null>(null)
  const [fillMissing, setFillMissing] = useState(false)
  const hasFill = items.some((it) => it.kind === 'f')
  const secret = room?.state.secret ?? null
  const [typed, setTyped] = useState(() => loadHands(scope))

  useEffect(() => {
    if (!code) {
      setPhones(null)
      setMissing(false)
      setFills(null)
      setFillMissing(false)
      return
    }
    let off = false
    const tick = async () => {
      try {
        const s = await roomSummary(code)
        if (off) return
        setMissing(s === null)
        setPhones(s)
      } catch {
        /* a failed poll keeps the last counts */
      }
      if (hasFill && secret) {
        try {
          const rows = await fillRead(code, secret, null)
          if (off) return
          const by: Record<string, FillRow[]> = {}
          for (const r of rows) (by[r.q_key] ??= []).push(r)
          setFills(by)
          setFillMissing(false)
        } catch (e) {
          if (!off && e instanceof ApiError && e.kind === 'not-set-up') setFillMissing(true) // 0003 has not been run
        }
      }
      if (!off) setTyped(loadHands(scope))
    }
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, scope, hasFill, secret])

  const scores = useScores()
  const allItems = useMemo(() => resultItems(items), [items])
  const closed = scores.data?.closed
  const scoreItems = useMemo(() => countedItems(allItems, quiz, closed), [allItems, quiz, closed])
  const rows = useMemo(() => computeResults(scoreItems, phones, typed, fills), [scoreItems, phones, typed, fills])
  const seconds = timesOf(code, scoreItems)
  if (code) keepTiming((t) => timingEnd(t, code, Date.now()))
  const onScreen = onScreenOf(code, scoreItems)
  const meanOnScreen = averageSeconds(onScreen)
  const quizTime = quizTimeOf(code, scoreItems)
  const ranked = useMemo(() => hardestFirst(rows), [rows])
  const [podium, setPodium] = useState(false)
  const voted = rows.some((r) => r.total > 0)
  const endedNoRoom = !code && !!room?.ended
  return (
    <>
      <SlideBar crumb="Results" nav={nav} />
      <div className="lesson-body lesson-dash" data-testid="results-slide">
        <ScoresBlock allItems={allItems} quiz={quiz} scores={scores} podium={podium} setPodium={setPodium} />
        {endedNoRoom && (
          <p className="lesson-plannote" role="status" data-testid="results-ended">
            Phone voting was ended, so the phones' votes are no longer here.{rows.length > 0 ? ' Only hands typed on the slides are counted below.' : ''} Start phone voting again for the next class.
          </p>
        )}
        {quiz.ended && (
          <p className="lesson-muted" role="status" data-testid="results-early">
            Quiz ended early: {scoreItems.length} of {allItems.length} question{allItems.length === 1 ? '' : 's'} count{scoreItems.length === 1 ? 's' : ''} (the revealed ones).
          </p>
        )}
        {quizTime && (
          <p className="lesson-muted" data-testid="results-time" title="From the first question opening to Results; answer times are good to about 2 s">
            {quizTime}
            {meanOnScreen !== null && ` · average ${meanOnScreen} s per question on screen`}
          </p>
        )}
        <div className={`lesson-dash-cols${podium ? ' two' : ''}`}>
          {podium && <Podium rows={scores.data ? computeScores(scoreItems, scores.data, undefined, openedOf(code, scoreItems)) : null} />}
          {rows.length === 0 ? (
            !endedNoRoom && <p className="lesson-q">{quiz.ended && allItems.length > 0 ? 'No question was revealed, so there is nothing to count.' : 'Nothing was voted on in this lesson.'}</p>
          ) : (
            <Hardest rows={ranked} voted={voted} goStep={goStep} seconds={seconds} onScreen={onScreen} />
          )}
        </div>
        {hasFill && fillMissing && (
          <p className="lesson-muted" role="status" data-testid="results-fill-note">
            Run supabase/0003 to collect fill answers.
          </p>
        )}
        {missing && (
          <p className="lesson-muted" role="status" data-testid="results-note">
            Phone results need the summary update.
          </p>
        )}
      </div>
    </>
  )
}

/** Every counted question, the hardest first; a row opens that question's answer page. The list scrolls inside itself, never the page. */
function Hardest({ rows, voted, goStep, seconds, onScreen }: { /** seconds each revealed question was on the screen, by step key */ onScreen: Readonly<Record<string, number>>; rows: readonly ResultRow[]; voted: boolean; goStep: (step: number) => void; /** median seconds to answer, by step key */ seconds: Readonly<Record<string, number>> }) {
  return (
    <section className="lesson-hardest" data-testid="hardest">
      <h3>
        Hardest questions
        {!voted && (
          <span className="lesson-muted" role="status" data-testid="hardest-none">
            {' '}
            No votes yet.
          </span>
        )}
      </h3>
      <ol>
        {rows.map((r) => (
          <li key={r.key}>
            <button className="lesson-hard-row" data-testid={`result-${r.key}`} onClick={() => goStep(r.step)} title={`Open step ${r.step}: ${r.text}`}>
              <span className="mono lesson-muted">{r.step}</span>
              <span className="lesson-hard-text">{r.text}</span>
              <span className="lesson-hard-bar" aria-hidden>
                {r.rightPct !== null && <span style={{ width: `${r.rightPct}%` }} />}
              </span>
              <b className="lesson-hard-pct">{r.rightPct === null ? '–' : `${r.rightPct}% right`}</b>
              <span className="lesson-muted lesson-hard-votes" data-testid={`result-votes-${r.key}`}>
                {r.total > 0 ? `${r.total.toLocaleString('en-US')} ${sourceText(r.total, r.source)}` : 'no votes'}
                {r.key in seconds && (
                  <span title="Median time from the question opening to an answer, to about 2 s" data-testid={`result-time-${r.key}`}>
                    {' '}
                    · {seconds[r.key]} s
                  </span>
                )}
                {r.key in onScreen && (
                  <span title="Time from the question opening to Reveal, on this laptop's clock" data-testid={`result-qtime-${r.key}`}>
                    {' '}
                    · {onScreen[r.key]} s on screen
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ------------------------------------------------------------------ scores and the top 3 (supabase/0007, 0008)

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The scores of the room, read while the results slide is open: only when the room asked who the phones are. */
function useScores() {
  const room = useRoom()
  const live = room?.state.phase === 'live' && !!room.state.code && !!room.state.secret
  const code = live ? room!.state.code! : null
  const secret = live ? room!.state.secret! : null
  const asking = !!room?.state.askNumber
  const [data, setData] = useState<ScoresData | null>(null)
  const [problem, setProblem] = useState<null | 'missing' | 'network'>(null)

  useEffect(() => {
    if (!code || !secret || !asking) {
      setData(null)
      return
    }
    let off = false
    const tick = () =>
      readScores(code, secret).then(
        (d) => {
          if (off) return
          setData(d)
          setProblem(null)
        },
        (e) => !off && setProblem(e instanceof ApiError && e.kind === 'not-set-up' ? 'missing' : 'network'),
      )
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS * 3)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, secret, asking])
  return { live, code, secret, data, setData, problem, setProblem }
}

/**
 * Above the dashboard, only when the teacher asked who the phones are: how many answered that, "Download scores" and, for
 * nicknames, "Show top 3" (names go on the projector only when the teacher presses it).
 * The read needs the room's secret (this browser made the room). Without a live room (hands, no connection) there are no scores, and
 * the block says so instead of offering a file.
 */
function ScoresBlock({ allItems, quiz, scores, podium, setPodium }: { allItems: readonly ResultItem[]; quiz: QuizRecord; scores: ReturnType<typeof useScores>; podium: boolean; setPodium: (on: boolean) => void }) {
  const room = useRoom()
  const asked = !!room && (room.askNumber || room.state.askNumber)
  const { live, code, secret, data, setData, problem, setProblem } = scores
  const [busy, setBusy] = useState(false)

  if (!room || !asked) return null
  if (!live || room.state.lost) {
    return (
      <p className="lesson-muted" role="status" data-testid="scores-none">
        No scores: phone voting is not running{room.state.lost ? ' (no connection)' : ''}. Hand counts carry no {ASK_WORDS.many}.
      </p>
    )
  }
  if (!room.state.askNumber) {
    return (
      <p className="lesson-muted" role="status" data-testid="scores-none">
        No scores: this room did not ask for {ASK_WORDS.many}
        {room.numbersNote === 'missing' ? ` (run supabase/${ASK_WORDS.sql} in Supabase first)` : ''}.
      </p>
    )
  }
  // a student number on two phones is one student; two phones with one nickname are two people
  const numbers = !data ? 0 : ASK_MODE === 'number' ? new Set(data.devices.map((d) => d.number)).size : data.devices.length
  const download = async () => {
    setBusy(true)
    try {
      const d = (await readScores(code!, secret!)) ?? data
      if (!d) return
      setData(d)
      const counted = countedItems(allItems, quiz, d.closed)
      downloadText(scoresFileName(code!), scoresCsv(counted, computeScores(counted, d, undefined, openedOf(code, counted)), undefined, timesOf(code, counted), quizTimeOf(code, counted), onScreenOf(code, counted)))
    } catch (e) {
      setProblem(e instanceof ApiError && e.kind === 'not-set-up' ? 'missing' : 'network')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="lesson-scores" data-testid="scores-block">
      <span data-testid="scores-count">
        {numbers.toLocaleString('en-US')} {numbers === 1 ? ASK_WORDS.one : ASK_WORDS.many}
      </span>
      <button className="btn" onClick={() => void download()} disabled={busy || numbers === 0} data-testid="scores-download" title={ASK_WORDS.csvTitle}>
        Download scores
      </button>
      {ASK_MODE === 'nickname' && (
        <button className="btn btn-primary" onClick={() => setPodium(!podium)} aria-expanded={podium} data-testid="top-toggle">
          {podium ? 'Hide top 3' : 'Show top 3'}
        </button>
      )}
      {problem && (
        <span className="lesson-muted" role="status" data-testid="scores-problem">
          {problem === 'missing' ? 'Scores need supabase/0007 in Supabase.' : 'Could not read the scores (no connection?). Try again.'}
        </span>
      )}
    </div>
  )
}

const PLACE = ['1st', '2nd', '3rd']
/** names shown for one place before "and N more": a big tie must not push the slide off the screen */
const PODIUM_NAMES = 4

function Podium({ rows }: { rows: ScoreRow[] | null }) {
  const places = rows ? topThree(rows) : []
  if (!rows || places.length === 0) {
    return (
      <p className="lesson-podium-none" role="status" data-testid="top-none">
        {!rows ? 'Reading the scores…' : rows.length === 0 ? 'Nobody has picked a nickname yet.' : 'No correct answers yet, so no top 3.'}
      </p>
    )
  }
  const outOf = scoredOutOf(rows)
  // equal on correct but on different places: only the time of the answers set them apart
  const byTime = places.some((p, i) => i > 0 && places[i - 1].correct === p.correct)
  return (
    <div className="lesson-podium" data-testid="top-three">
      <ol>
        {/* in the order of the places (as read aloud); the style puts 2nd on the left and 1st in the middle */}
        {podiumColumns(places)
          .sort((a, b) => a.place - b.place)
          .map(({ place, at }) =>
            at ? (
              <li key={place} className={`place-${place}`} data-testid="top-place">
                <span className="lesson-podium-names">
                  {at.names.slice(0, PODIUM_NAMES).map((n, k) => (
                    <bdi key={k}>{n}</bdi>
                  ))}
                  {at.names.length > PODIUM_NAMES && <span>and {at.names.length - PODIUM_NAMES} more</span>}
                </span>
                <span className="lesson-podium-score">
                  <b>
                    {at.correct}/{outOf}
                  </b>
                  {at.names.length > 1 ? ' · tied' : ''}
                </span>
                <b className="lesson-podium-step">{PLACE[place - 1]}</b>
              </li>
            ) : null,
          )}
      </ol>
      {byTime && <p className="lesson-muted">Equal on correct answers: the faster answers come first.</p>}
    </div>
  )
}
