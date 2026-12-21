// Lesson mode for a teacher (src/core/lesson.ts): `#lesson=sql&set=<section>&task=N` is one task per screen, `…&mode=vote&q=N`
// is a question with four queries to vote on, reveal and run, `set=warmup&q=N` a short "which one do you use" question,
// and `#lesson=sql` alone is the page where a teacher builds a plan (`&plan=w3,v2,t:inner-join:4`) that runs the chosen
// items in order. Hidden: no menu, button or page links here. It reuses the practice page's editor, runner and check;
// it records no progress and counts nothing in Quaera.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Table } from 'apache-arrow'
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, Eye, FolderOpen, ListChecks, Loader2, Moon, Play, RefreshCw, Square, Sun, X, XCircle } from 'lucide-react'
import { compareResults, describeVerdict, type ResultData, type Verdict } from '../core/check'
import {
  ANSWER_FIT_STEPS, LETTERS, LEVELS, PICK_ROWS, PLAN_MAX, WARMUP_SET, clampIndex, stepLabel, describeRun, errorLine, handShares, hashWithoutLesson, isRoomItem, lastTask, lessonFromHash, lessonHash, lessonSections, lessonTables, moreRowsText, planFromHash, queryDiff, planHash, planKey, sqlAround, stemParts, voteOptions, warmOptions,
  type HandShare, type LessonTable, type Letter, type LessonKind, type Level, type PlanCatalog, type PlanItem, type QuestionLength, type QuizOption,
} from '../core/lesson'
import { cancelQuery, inTransaction, query } from '../db/engine'
import { resultRows } from '../db/export'
import { SECTIONS } from '../data/sqlPractice'
import { SHOP_VOTES, VOTES, WARMUP } from '../data/lessonVotes'
import { FILL_ANSWERS, FILL_WHY } from '../data/lessonFillAnswers'
import { FILL_QUESTIONS } from '../data/lessonFill'
import { FIX_QUESTIONS } from '../data/lessonFix'
import { SHOP_TABLES } from '../data/shopTables'
import { fixTables } from '../core/lessonSchema'
import { FIX_ANSWERS } from '../data/lessonFixAnswers'
import { FixBoard, FixCounter, useFixSolved } from './LessonFix'
import { fillStats, rightQuery } from '../core/lessonFill'
import { answerIsError, answerQuery, type AnswerQuery } from '../core/lessonAnswer'
import { FillCode, FillPhones, FillStatsPanel, FilledQuery, useFillRead } from './LessonFill'
import { taskNumber, tasksOf, type PracticeSection, type PracticeTaskCell } from '../data/practiceBook'
import { CellEditor, Grid, Prose, RunButton, RunResult, SQL_ENGINE, useCellRun } from './PracticeBook'
import { ResultCompare } from './ResultCompare'
import { RoomChip, RoomProvider, RoomSide, useRoom, useTeacherRoom } from './LessonRoom'
import { EndQuiz, TimerChip, loadQuizStore, saveQuizStore } from './LessonQuiz'
import { quizForRoom, quizRevealed, type QuizRecord } from '../core/lessonQuiz'
import { ResultsSlide, SchemaSlide, ScopeContext, isShopPlan, itemLength, itemOptions, loadHands, resultItems, saveHands, stripTables, useScope } from './LessonPlanSlides'
import { RESULTS_KEY, TEACHER_POLL_MS, closedHere, isRevealed, labelWithOptions, roomKeyForPlan, roomKeyForSet, teacherView, votedText, votesText, withRevealed, withoutLesson, type Revealed, type RoomQuestion } from '../core/voting'
import { openAndRun, runPracticeQuery, useLab } from './store'
import { readScores } from '../core/voteApi'
import { PACK_LINK_MAX, decodePack, encodePack, fileTooLarge, hashWithoutPack, isWriteSql, packCourseLabel, packDataFromHash, packInFileOrder, addBeforeResults, withPackSlides, packItemKey, packLinkText, rolledBack, type LessonPack } from '../core/lessonPack'
import { closePack, openPack, usePack } from './lessonPackStore'
import { openCourseScript } from './CourseScriptDialog'
import { PHONE_MAX_WIDTH, boardZoom } from '../core/boardZoom'
import { takeLessonOrigin } from './lessonOrigin'
import { quizReturnFor } from './quizReturn'
import { clauseLines, optionSql, stemSql } from '../core/sqlSlide'
import { SqlCode } from './SqlCode'
import { packTablesLoaded, packTablesNeeded, questionTables } from '../core/packSchema'
import { LabModel, PackSchema, usePackCards } from './PackSchema'
import { currentPack } from './lessonPackStore'
import { sourceOf } from '../core/planBuild'
import { buildWhole, foreignSources, lessonsText, planLine } from '../core/planBuild'
import { LENGTHS, LENGTH_LABEL, LENGTH_SECONDS, MIX_PRESETS, QUIZ_DEFAULT_MINUTES, QUIZ_MAX_MINUTES, QUIZ_MIN_MINUTES, REVEAL_SECONDS, buildQuiz, lengthOf, minutesProblem, mixProblem, newSeed, quizSummary, type Mix, type MixPreset, type QuizCandidate } from '../core/quizBuild'
import './lesson.css'

const LAST_KEY = 'stratalab.lesson.last.v1'
const WRITE_HINT = 'Type your query here, then press Ctrl+Enter'

type Go = (r: { set?: string | null; mode?: 'task' | 'vote'; n?: number | null }) => void

/** The "n of N" control of a screen: its own set (Task 3 of 7) or the lesson plan (Step 2 of 5). */
interface NavSpec {
  label: string
  n: number
  count: number
  go: (m: number) => void
}

const CATALOG: PlanCatalog = {
  warm: WARMUP.length,
  shop: SHOP_VOTES.length,
  fill: FILL_QUESTIONS.length,
  fix: FIX_QUESTIONS.length,
  votes: Object.fromEntries(Object.entries(VOTES).map(([k, v]) => [k, v.length])),
  tasks: Object.fromEntries(SECTIONS.map((s) => [s.id, tasksOf(s).length])),
}

/** Board mode's zoom for this window (src/core/boardZoom.ts): smaller under Windows scaling, so the slide fits the projector the same way. */
function useBoardZoom(on: boolean): number {
  const [z, setZ] = useState(() => boardZoom(window.innerWidth, window.innerHeight))
  useEffect(() => {
    if (!on) return
    const f = () => setZ(boardZoom(window.innerWidth, window.innerHeight))
    f()
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [on])
  return z
}

/**
 * The lesson screen's own light or dark (class of 2026-12-09: a dark slide reads better on a projector). Kept in this browser apart from
 * Lab's theme, so the workbench keeps its own; none saved = the lesson follows Lab's theme. Without localStorage it lasts for this page load.
 */
const LESSON_THEME_KEY = 'stratalab.lesson.theme'
type LessonTheme = 'light' | 'dark'
let lessonThemeMemory: LessonTheme | null = null
function loadLessonTheme(): LessonTheme | null {
  try {
    const v = localStorage.getItem(LESSON_THEME_KEY)
    return v === 'dark' || v === 'light' ? v : lessonThemeMemory
  } catch {
    return lessonThemeMemory
  }
}
function saveLessonTheme(t: LessonTheme) {
  lessonThemeMemory = t
  try {
    localStorage.setItem(LESSON_THEME_KEY, t)
  } catch {
    /* private mode, storage full: kept in memory */
  }
}

/** While a lesson is on the screen its own theme is on <html> (Lab's dark theme is `.dark` there); leaving the lesson gives Lab's back. */
function useLessonTheme(inLesson: boolean) {
  const appTheme = useLab((s) => s.theme)
  const [own, setOwn] = useState<LessonTheme | null>(loadLessonTheme)
  const theme: LessonTheme = own ?? appTheme
  useEffect(() => {
    if (!inLesson) return
    // after this commit's other effects: App's own (a parent's effects run after a child's) sets Lab's theme on load and on a change
    let off = false
    queueMicrotask(() => !off && document.documentElement.classList.toggle('dark', theme === 'dark'))
    return () => {
      off = true
      document.documentElement.classList.toggle('dark', useLab.getState().theme === 'dark')
    }
  }, [inLesson, theme, appTheme])
  const toggle = useCallback(() => {
    const next: LessonTheme = theme === 'dark' ? 'light' : 'dark'
    saveLessonTheme(next)
    setOwn(next)
  }, [theme])
  return { theme, toggle }
}

export function LessonPage() {
  const [hash, setHash] = useState(location.hash)
  const [board, setBoard] = useState(false)
  const zoom = useBoardZoom(board)
  const [checkOn, setCheckOn] = useState(true)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = lessonFromHash(hash)
  // A lesson link never shows the first-visit welcome (the store skips it on load); when the link is followed inside a tab that
  // already opened it, the dialog is hidden here. It is not marked as seen: a later ordinary visit still gets it.
  const inLesson = !!route
  useEffect(() => {
    if (inLesson) useLab.setState({ welcomeOpen: false })
  }, [inLesson])
  const lessonTheme = useLessonTheme(inLesson)
  const kind: LessonKind = route?.kind ?? 'sql'
  // the question pack open on this device joins the catalog: its items `p:<id>:<n>` exist only while it is open
  const pack = usePack((s) => s.pack)
  const catalog = useMemo<PlanCatalog>(() => (pack ? { ...CATALOG, pack: { id: pack.id, count: pack.questions.length } } : CATALOG), [pack])
  // `#lesson=sql&pack=<data>`: the pack is opened (and kept), then the link loses its `pack=` part, so the plan link stays short
  const packData = route && kind === 'sql' ? packDataFromHash(hash) : null
  useEffect(() => {
    if (!packData) return
    let off = false
    void decodePack(packData).then(
      (text) => {
        if (off) return
        const running = /(?:^#|&)plan=[^&]*\bp:/i.test(location.hash)
        openPack(text, (old, next) => !running || confirm(`A lesson with "${old.title}" is running. Open "${next.title}" instead? One pack at a time.`))
      },
      (e) => !off && usePack.setState({ errors: null, note: e instanceof Error ? e.message : String(e) }),
    ).finally(() => {
      if (off) return
      history.replaceState(null, '', location.pathname + location.search + hashWithoutPack(location.hash))
      setHash(location.hash)
    })
    return () => {
      off = true
    }
  }, [packData])
  const plan = route && kind === 'sql' && !packData ? planFromHash(hash, catalog) : null
  const running = !!plan && plan.items.length > 0
  const go: Go = useCallback(
    (r) => {
      history.replaceState(null, '', location.pathname + location.search + lessonHash(location.hash, { kind, ...r }))
      setHash(location.hash)
    },
    [kind],
  )
  const goPlan = useCallback((items: readonly PlanItem[], at: number) => {
    history.replaceState(null, '', location.pathname + location.search + planHash(location.hash, items, at))
    setHash(location.hash)
  }, [])
  // a section test's class quiz goes back to its section (or the class), not to the lesson plan page
  const quizBack = running && plan ? quizReturnFor(plan.items) : null
  const leaveFor = (target: string) => {
    const before = location.href
    history.replaceState(null, '', location.pathname + location.search + target)
    // replaceState fires no hashchange: tell the workbench (its root zoom and pages follow the hash)
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: before, newURL: location.href }))
    setHash(location.hash)
    setBoard(false)
  }
  const exit = () => {
    if (quizBack) {
      takeLessonOrigin()
      useLab.setState({ practiceBook: 'exam', examClass: /[#&]class=1(&|$)/.test(quizBack) })
      return leaveFor(quizBack)
    }
    // a running plan goes back to its builder (pack open, the plan's items ticked; the origin stays remembered for the builder's Exit)
    if (running && plan) {
      planBackToBuilder = [...plan.items]
      history.replaceState(null, '', location.pathname + location.search + lessonHash(location.hash, { kind: 'sql' }))
      setHash(location.hash)
      setBoard(false)
      return
    }
    // back to where the lesson was opened from (the exam page, a practice page), else the workbench
    leaveFor(takeLessonOrigin() || hashWithoutLesson(location.hash))
  }
  // A plan runs on the projector: larger text, Lab's own frame hidden (the switch stays, the teacher may turn it off).
  useEffect(() => {
    if (running) setBoard(true)
  }, [running])

  const warm = route?.set === WARMUP_SET
  const section = route?.set && !warm ? SECTIONS.find((s) => s.id === route.set) : undefined
  const tasks = section ? tasksOf(section) : []
  const questions = route?.set && !warm ? VOTES[route.set] : undefined
  const mode = route?.mode ?? 'task'
  const count = plan ? 0 : warm ? WARMUP.length : mode === 'vote' ? (questions?.length ?? 0) : tasks.length
  let n = 1
  if (route && count > 0) {
    let saved: string | null = null
    if (route.n === null && mode === 'task') {
      try {
        saved = localStorage.getItem(LAST_KEY)
      } catch {
        /* start at 1 */
      }
    }
    n = route.n === null && mode === 'task' ? (lastTask(saved, route.set!, count) ?? 1) : clampIndex(route.n, count)
  }

  // Bad or missing numbers are corrected in the address, so a copied link is a good link.
  const fix = !!route && count > 0 && route.n !== n
  useEffect(() => {
    if (fix) go({ set: route!.set, mode, n })
  }, [fix, go, route, mode, n])
  useEffect(() => {
    if (!running || !plan) return
    const raw = /(?:^#|&)i=([^&]*)/i.exec(hash)?.[1]
    if (raw !== undefined && Number(raw) !== plan.at) goPlan(plan.items, plan.at)
  }, [running, plan, hash, goPlan])

  useEffect(() => {
    if (!route || plan || mode !== 'task' || count === 0) return
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify({ set: route.set, task: n }))
    } catch {
      /* nothing is remembered */
    }
  }, [route, plan, mode, count, n])

  // Phone voting (hidden, optional): one room per plan or per single vote link; it follows the question on the screen.
  const planItem = running && plan ? plan.items[plan.at - 1] : null
  let roomKey: string | null = null
  let asked: RoomQuestion | null = null
  if (route && kind === 'sql') {
    if (running && plan) {
      roomKey = roomKeyForPlan(plan.items.map(planKey))
      // the phone shows the projector's own "Step 3 of 8"; a slide or a task has no vote (the results slide is told apart by its key)
      const label = stepLabel(plan.at, plan.items.length)
      // a vote with 2 or 3 options tells the phones in the label (labelWithOptions): they never load a pack
      if (planItem && isRoomItem(planItem)) {
        const options = itemOptions(planItem)
        asked = { key: planKey(planItem), label: labelWithOptions(label, options), ...(options ? { options } : {}) }
      }
      else if (planItem?.kind === 'r') asked = { key: RESULTS_KEY, label }
      // the demo shop's schema slide tells the phones which tables to list (the key is no question: the phone shows "no vote right now")
      else if (planItem?.kind === 's' && isShopPlan(plan.items)) asked = { key: 's:shop', label }
    } else if (!plan && warm && count > 0) {
      roomKey = roomKeyForSet(WARMUP_SET)
      asked = { key: `w${n}`, label: `Warm-up ${n}` }
    } else if (!plan && !warm && mode === 'vote' && section && questions && count > 0) {
      roomKey = roomKeyForSet(section.id)
      asked = { key: planKey({ kind: 'v', set: section.id, n }), label: `Question ${n}` }
    }
  }
  const room = useTeacherRoom(roomKey, asked)
  // the questions revealed in this lesson, so a step the teacher goes back to (from Results, or with ←) opens on its answer page;
  // "End voting" clears them, so the next class on the same plan starts closed
  const [reveals, setReveals] = useState<Revealed>({})
  // what was revealed and whether the quiz was ended early, kept for the tab so a reload on Results keeps the result
  const [quizzes, setQuizzes] = useState(loadQuizStore)
  const roomCode = room?.state.phase === 'live' ? room.state.code : null
  const quiz = quizForRoom(quizzes[roomKey ?? ''], roomCode)
  const keepQuiz = useCallback(
    (change: (q: QuizRecord) => QuizRecord) => setQuizzes((all) => saveQuizStore({ ...all, [roomKey ?? '']: change(quizForRoom(all[roomKey ?? ''], roomCode)) })),
    [roomKey, roomCode],
  )
  const revealApi = useMemo<RevealApi>(
    () => ({
      // after an early end the revealed questions open on their answer page even after a reload (the results rows lead there)
      revealed: quiz.ended ? quiz.revealed.reduce((r, k) => withRevealed(r, roomKey, k), reveals) : reveals,
      add: (k) => {
        setReveals((r) => withRevealed(r, roomKey, k))
        keepQuiz((q) => quizRevealed(q, k))
      },
    }),
    [reveals, roomKey, quiz.ended, quiz.revealed, keepQuiz],
  )
  // a plan with a Results slide: End voting on another step asks first (Results reads the votes from the open room); a room ended
  // here is remembered for this tab, so Results says so instead of showing an empty table
  const resultsAt = running && plan ? plan.items.findIndex((x) => x.kind === 'r') + 1 : 0
  const [endedRooms, setEndedRooms] = useState<string[]>(loadEndedRooms)
  const live = room?.state.phase === 'live'
  useEffect(() => {
    if (live && roomKey && endedRooms.includes(roomKey)) setEndedRooms(saveEndedRooms(endedRooms.filter((k) => k !== roomKey)))
  }, [live, roomKey, endedRooms])
  const pageRoom = room && {
    ...room,
    end: () => {
      room.end()
      setReveals((r) => withoutLesson(r, roomKey))
      setQuizzes((all) => {
        const { [roomKey ?? '']: _gone, ...rest } = all
        return saveQuizStore(rest)
      })
      if (roomKey && !endedRooms.includes(roomKey)) setEndedRooms(saveEndedRooms([...endedRooms, roomKey]))
    },
    ended: !!roomKey && (endedRooms.includes(roomKey) || room.state.notice === 'ended'),
    results: resultsAt > 0 && plan && plan.at !== resultsAt ? () => goPlan(plan.items, resultsAt) : null,
  }

  // the quiz's questions, for the timer and "End quiz" in the top bar of a question step
  const quizQuestions = running && plan ? resultItems(plan.items) : []
  const questionAt = running && plan ? quizQuestions.findIndex((q) => q.step === plan.at) : -1
  const stepKey = questionAt >= 0 ? quizQuestions[questionAt].key : null

  if (!route) return null

  const setNav = (label: string, m: number, total: number, set: string): NavSpec => ({ label, n: m, count: total, go: (x) => go({ set, mode: set === WARMUP_SET ? 'vote' : mode, n: x }) })
  let body
  if (route.kind === 'python')
    body = (
      <div className="lesson-note">
        <h2>Python lessons are coming</h2>
        <p>
          Lesson mode has SQL for now. Python has a practice page: <a href="#practice=python">open the Python practice</a>.
        </p>
      </div>
    )
  else if (packData) body = <p className="lesson-muted" data-testid="pack-opening">Opening the question pack…</p>
  else if (plan && plan.items.length > 0) body = <PlanRun key={plan.items.map(planKey).join()} items={plan.items} at={plan.at} skipped={plan.skipped} needPack={plan.needPack} capped={plan.capped} checkOn={checkOn} goPlan={goPlan} quiz={quiz} />
  else if (plan || (!route.set && route.n === null && mode === 'task'))
    body = (
      <PlanBuilder
        note={plan ? (plan.needPack.length ? needPackText(plan.needPack, pack) : plan.skipped.length ? `Nothing in that plan could be used (${plan.skipped.join(', ')}).` : 'That plan is empty.') : null}
        onOpen={(items) => goPlan(items, 1)}
      />
    )
  else if (warm) body = <WarmView key={n} q={n} count={count} nav={setNav('Question', n, count, WARMUP_SET)} />
  else if (!section || count === 0) body = <SetList mode={mode} unknown={route.set} />
  else if (mode === 'vote') body = <VoteView key={`${section.id}-${n}`} section={section} q={n} nav={setNav('Question', n, count, section.id)} />
  else body = <TaskView key={tasks[n - 1].id} section={section} task={tasks[n - 1]} check={checkOn} nav={setNav('Task', n, count, section.id)} />

  return (
    <div className={`lesson-root${board ? ' lesson-board' : ''}${running && plan?.items[plan.at - 1]?.kind === 'r' ? ' lesson-onresults' : ''}`} data-testid="lesson">
      <div
        className="lesson-inner"
        style={board ? { zoom: `calc(${zoom} * var(--lesson-aa, 1))` } : undefined}
        data-zoom={board ? zoom : undefined}
      >
        <div className="lesson-switches">
          <label title="Compare each run with the answer">
            <input type="checkbox" checked={checkOn} onChange={(e) => setCheckOn(e.target.checked)} /> Check answers
          </label>
          <label title="Larger text, Lab's own frame hidden">
            <input type="checkbox" checked={board} onChange={(e) => setBoard(e.target.checked)} /> Board mode
          </label>
          <button
            type="button"
            className="btn btn-ghost lesson-theme"
            onClick={lessonTheme.toggle}
            aria-pressed={lessonTheme.theme === 'dark'}
            title={lessonTheme.theme === 'dark' ? 'Light lesson screen' : 'Dark lesson screen (easier to read on a projector)'}
            data-testid="lesson-theme"
          >
            {lessonTheme.theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />} {lessonTheme.theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <RoomProvider value={pageRoom}>
            <RoomChip />
          </RoomProvider>
          {running && plan && stepKey && <TimerChip key={`timer-${plan.at}`} length={itemLength(plan.items[plan.at - 1])} />}
          {running && plan && stepKey && resultsAt > 0 && (
            <EndQuiz
              key={`end-${plan.at}`}
              question={questionAt + 1}
              revealed={isRevealed(revealApi.revealed, roomKey, stepKey) || (!!room && closedHere(room.state, room.current))}
              room={room && roomCode && room.state.secret ? { code: roomCode, secret: room.state.secret, label: stepLabel(resultsAt, plan.items.length) } : null}
              onEnd={() => {
                const closedNow = !!room && closedHere(room.state, room.current)
                keepQuiz((q) => ({ ...(closedNow ? quizRevealed(q, stepKey) : q), ended: true }))
                goPlan(plan.items, resultsAt)
              }}
            />
          )}
          <button className="btn btn-ghost" onClick={exit} title={quizBack ? 'Back to the topics' : running ? 'Back to the lesson plan (the pack stays open, the plan stays ticked)' : 'Back to the page the lesson was opened from (the workbench when none)'}>
            Exit lesson
          </button>
        </div>
        <ScopeContext.Provider value={roomKey}>
          <RevealContext.Provider value={revealApi}>
            <RoomProvider value={pageRoom}>{body}</RoomProvider>
          </RevealContext.Provider>
        </ScopeContext.Provider>
      </div>
    </div>
  )
}

const ENDED_KEY = 'stratalab.lesson.ended'
let endedMemory: string[] = [] // where sessionStorage is not available

function loadEndedRooms(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(ENDED_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return endedMemory
  }
}

function saveEndedRooms(keys: string[]): string[] {
  endedMemory = keys
  try {
    sessionStorage.setItem(ENDED_KEY, JSON.stringify(keys))
  } catch {
    /* kept in memory */
  }
  return keys
}

function SetList({ mode, unknown }: { mode: 'task' | 'vote'; unknown: string | null }) {
  const sections = lessonSections(SECTIONS).filter((s) => mode === 'task' || VOTES[s.id])
  return (
    <div className="lesson-note">
      <h2>{unknown ? `There is no lesson set “${unknown}”` : 'Choose a set'}</h2>
      <p>{mode === 'vote' ? 'Sets with a vote:' : 'Sets with tasks:'}</p>
      <ul>
        {mode === 'vote' && (
          <li>
            <a href={lessonHash('', { kind: 'sql', set: WARMUP_SET, mode: 'vote', n: 1 })}>Warm-up questions ({WARMUP.length})</a>
          </li>
        )}
        {sections.map((s) => (
          <li key={s.id}>
            <a href={lessonHash('', { kind: 'sql', set: s.id, mode, n: 1 })}>
              {s.n}. {s.title}
            </a>
          </li>
        ))}
      </ul>
      <p>
        <a href="#lesson=sql">Build a lesson plan</a>
      </p>
    </div>
  )
}

/** ← and → move between tasks, unless the focus is where arrows mean something else. */
function useArrows(prev: (() => void) | null, next: (() => void) | null) {
  const f = useRef({ prev, next })
  f.current = { prev, next }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      if ((e.target as HTMLElement | null)?.closest?.('.cm-editor, input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'ArrowLeft') f.current.prev?.()
      else if (e.key === 'ArrowRight') f.current.next?.()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
}

function Nav({ nav }: { nav: NavSpec }) {
  const { label, n, count, go } = nav
  return (
    <span className="lesson-nav">
      <button className="btn" disabled={n <= 1} onClick={() => go(n - 1)} aria-label="Previous">
        <ArrowLeft size={16} />
      </button>
      <b data-testid="lesson-position">
        {label} {n} of {count}
      </b>
      <button className="btn" disabled={n >= count} onClick={() => go(n + 1)} aria-label="Next">
        <ArrowRight size={16} />
      </button>
    </span>
  )
}

const useNavArrows = (nav: NavSpec) => useArrows(nav.n > 1 ? () => nav.go(nav.n - 1) : null, nav.n < nav.count ? () => nav.go(nav.n + 1) : null)

// ------------------------------------------------------------------ A: one task a screen

type CheckState = { verdict: Verdict; trap: string | null; got: ResultData; expected: ResultData } | null

function TaskView({ section, task, check, nav }: { section: PracticeSection; task: PracticeTaskCell; check: boolean; nav: NavSpec }) {
  const text = useRef('')
  const { run, exec, stop } = useCellRun(`lesson-${task.id}`)
  const [result, setResult] = useState<CheckState>(null)
  const [solution, setSolution] = useState(false)
  const busy = useRef(false)
  useNavArrows(nav)

  // The same comparison as the practice page: its runner and compareResults, traps included.
  const go_ = async () => {
    if (busy.current) return
    busy.current = true
    setResult(null)
    try {
      const ran = await exec(text.current)
      if (!check || !ran || ran.failed || !ran.table || ran.table.numCols === 0) return
      const got = resultRows(ran.table)
      const expected = await SQL_ENGINE.rows(task.solution, `lesson-${task.id}-answer`)
      const verdict = compareResults(got, expected, task.ordered)
      let trap: string | null = null
      if (!verdict.ok)
        for (const t of task.traps ?? []) {
          if (compareResults(got, await SQL_ENGINE.rows(t.code, `lesson-${task.id}-trap`), task.ordered).ok) {
            trap = t.says
            break
          }
        }
      setResult({ verdict, trap, got, expected })
    } catch {
      setResult(null)
    } finally {
      busy.current = false
    }
  }
  const said = result ? describeVerdict(result.verdict, 'sql') : null
  const index = section.blocks.indexOf(task)
  const before = section.blocks.slice(0, index)
  const note = [...before].reverse().find((b) => b.kind === 'note') ?? section.blocks.find((b) => b.kind === 'note')
  const example = [...before].reverse().find((b) => b.kind === 'example') ?? section.blocks.find((b) => b.kind === 'example')

  return (
    <>
      <div className="lesson-bar">
        <span className="lesson-crumb">
          SQL · <b>{section.n}. {section.title}</b>
        </span>
        <Nav nav={nav} />
      </div>
      <div className="lesson-body">
        <p className="lesson-q">
          <span className="lesson-no">{taskNumber(section, task)}</span> <Prose text={task.question} />
        </p>
        <TablesPanel task={task} />
        {(note || example) && (
          <details className="lesson-fold">
            <summary>Theory</summary>
            {note?.kind === 'note' && (
              <p>
                <Prose text={note.text} />
              </p>
            )}
            {note?.kind === 'note' && note.syntax && <pre className="mono">{note.syntax}</pre>}
            {example?.kind === 'example' && (
              <>
                <div className="lesson-sub">Example: {example.title}</div>
                <pre className="mono">{example.code}</pre>
              </>
            )}
          </details>
        )}
        <CellEditor value="" onChange={(v) => (text.current = v)} onRun={() => void go_()} onCheck={() => void go_()} minLines={6} hint={WRITE_HINT} label="Your query" />
        <div className="lesson-run">
          <RunButton run={run} exec={() => void go_()} stop={stop} />
          <button className="btn" onClick={() => setSolution(!solution)} aria-expanded={solution}>
            <Eye size={14} /> {solution ? 'Hide solution' : 'Show solution'}
          </button>
        </div>
        {solution && (
          <pre className="mono lesson-solution" data-testid="lesson-solution">
            {task.solution}
          </pre>
        )}
        <RunResult run={run} />
        {result && said && (
          <div role="status" data-testid="lesson-verdict" className={`lesson-verdict ${result.verdict.ok ? 'ok' : 'bad'}`}>
            {result.verdict.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            <span>
              <b>{result.verdict.ok ? 'Matches the expected result.' : said.title}</b> <Prose text={result.verdict.ok ? said.detail : (result.trap ?? said.detail)} />
            </span>
          </div>
        )}
        {result && !result.verdict.ok && <ResultCompare got={result.got} expected={result.expected} trap={result.trap != null} />}
      </div>
    </>
  )
}

/** The tables a task names: columns, key and two rows of the dataset, open and foldable. */
function TablesPanel({ task }: { task: PracticeTaskCell }) {
  const all = SECTIONS.flatMap((s) => s.blocks).find((b) => b.kind === 'tables')
  return <TablesList tables={all?.kind === 'tables' ? lessonTables(task, all.tables) : []} schema="quaera" />
}

type ListedTable = LessonTable & { key: string }

/**
 * The table list of the task screen, for any tables of the dataset (`schema` quaera) or the demo shop (`demo`): name, what a row is,
 * columns with the key marked, and the first `rowsShown` rows read live. `quiet` (the strip under a question): a table that cannot be
 * read is left out instead of showing an error, and the rest still load.
 */
function TablesList({ tables, schema, rowsShown = 2, quiet = false }: { tables: ListedTable[]; /** quaera, demo, or a question pack's course schema */ schema: string; rowsShown?: number; quiet?: boolean }) {
  const names = tables.map((t) => t.name).join(',')
  const ready = useLab((s) => s.engine.status)
  const [rows, setRows] = useState<Record<string, { table: Table } | { error: string }>>({})
  const [attempt, setAttempt] = useState(0)
  // Two tables share a row; one whose sample rows do not fit half the width takes a row of its own. Measured, not guessed from the
  // number of columns: after the rows are drawn, a table whose grid scrolls sideways is widened (and stays so until the width changes).
  const box = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState<string[]>([])
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const over = [...el.querySelectorAll<HTMLElement>('details[data-table]')]
      .filter((d) => !wide.includes(d.dataset.table!) && [...d.querySelectorAll<HTMLElement>('.overflow-auto')].some((g) => g.scrollWidth > g.clientWidth + 1))
      .map((d) => d.dataset.table!)
    if (over.length) setWide([...wide, ...over])
  })
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let last = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - last) > 8) {
        last = el.clientWidth
        setWide([])
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (ready !== 'ready' || !names) return
    let off = false
    setRows({})
    void (async () => {
      for (const name of names.split(',')) {
        try {
          const { table } = await runPracticeQuery(`SELECT TOP (${rowsShown}) * FROM ${schema}.${name};`, `lesson-peek-${name}`, () => off, undefined, {}, false, schema === 'quaera' || schema === 'demo' ? undefined : schema)
          if (!off) setRows((r) => ({ ...r, [name]: { table } }))
        } catch (e) {
          if (!off) setRows((r) => ({ ...r, [name]: { error: errorLine(e instanceof Error ? e.message : String(e)) } }))
          if (!quiet) return
        }
      }
    })()
    return () => {
      off = true
    }
  }, [names, ready, attempt, schema, rowsShown, quiet])

  if (tables.length === 0) return null
  const skipped = (n: string) => quiet && 'error' in (rows[n] ?? {})
  if (quiet && tables.every((t) => skipped(t.name)))
    return (
      <div className="lesson-muted lesson-err" data-testid="lesson-tables-none">
        The rows cannot be read right now.{' '}
        <button className="btn" onClick={() => setAttempt(attempt + 1)} data-testid="lesson-tables-retry">
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    )
  return (
    <div ref={box} className="lesson-tables" data-testid="lesson-tables">
      {tables.map((t) => {
        const got = rows[t.name]
        if (skipped(t.name)) return null
        return (
          <details key={t.name} open data-table={t.name} className={`lesson-fold lesson-table${wide.includes(t.name) ? ' wide' : ''}`}>
            <summary>
              <b className="mono">{t.name}</b>{t.row && <span className="lesson-muted"> · {t.row}</span>}
              {/* on the projector the grid's head already names the columns: only the key is said, on the same line */}
              {quiet && t.key && <span className="mono lesson-col key lesson-col-inline">{t.key} · key</span>}
            </summary>
            {!quiet && <div className="lesson-cols">
              {t.columns.map((c) => (
                <span key={c} className={`mono lesson-col${c === t.key ? ' key' : ''}`}>
                  {c}
                  {c === t.key ? ' · key' : ''}
                </span>
              ))}
            </div>}
            {got && 'table' in got ? (
              got.table.numRows === 0 ? <div className="lesson-muted">no rows</div> : <Grid table={got.table} tight />
            ) : got ? (
              <div className="lesson-err">
                {got.error} <button className="btn" onClick={() => setAttempt(attempt + 1)}><RefreshCw size={13} /> Retry</button>
              </div>
            ) : (
              <div className="lesson-muted">
                <Loader2 size={13} className="animate-spin inline" /> {ready === 'ready' ? 'Loading the rows…' : 'Starting the engine…'}
              </div>
            )}
          </details>
        )
      })}
    </div>
  )
}

const TABLES_OPEN_KEY = 'stratalab.lesson.tables-used.open'
let tablesOpenMemory = true // where sessionStorage is not available: kept for this page load

/** The first rows of one of Lab's own tables (the demo shop or Kaiyo Trading), loaded on first use. */
const peekLab = (schema: 'demo' | 'quaera', rows = 2) => async (name: string): Promise<Table> => (await runPracticeQuery(`SELECT TOP (${rows}) * FROM ${schema}.${name};`, `lesson-peek-${name}`, () => false, undefined, {}, false, undefined)).table
const PEEK = { demo: peekLab('demo'), quaera: peekLab('quaera') }
const FIX_ROWS = 3
const FIX_PEEK = peekLab('demo', FIX_ROWS)
const FIX_TABLES_OPEN_HEIGHT = 700

/**
 * The tables under a "Fix the query" step: those its broken query names, in the order it names them, each with its key marked as under a
 * quiz question and its first 3 rows. Open by default, folded in a short window (a laptop at 125% or 150% scaling), where the query and
 * the wanted rows take the screen. A query that names no table of the demo shop shows nothing.
 */
function FixTables({ sql }: { sql: string }) {
  const tables = useMemo(() => fixTables(sql, SHOP_TABLES), [sql])
  const ready = useLab((s) => s.engine.status === 'ready')
  const [open, setOpen] = useState(() => window.innerHeight >= FIX_TABLES_OPEN_HEIGHT)
  if (tables.length === 0) return null
  return (
    <details className="lesson-fold lesson-used lesson-used-pack fix-tables" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-testid="fix-tables">
      <summary>
        Tables used: <span className="mono">{tables.map((t) => t.name).join(', ')}</span>
      </summary>
      {open && (ready ? <PackSamples tables={tables} schema="demo" load={FIX_PEEK} rowsShown={FIX_ROWS} /> : <div className="lesson-muted">Loading tables…</div>)}
    </details>
  )
}

/**
 * "Tables used: customers, orders" under a built-in question, as under a pack's: only the tables the question's queries name, each with
 * its key and its first 2 rows (PackSamples). Open by default, the choice is kept for the session; the slide's fit (useFitScreen) folds it
 * when the question and the options would not fit one screen with it. A question that names no table shows nothing.
 */
function TablesUsed({ item }: { item: PlanItem }) {
  const { schema, tables } = useMemo(() => stripTables(item), [item])
  const fit = useContext(FitContext)
  const [open, setOpen] = useState(() => {
    try {
      const v = sessionStorage.getItem(TABLES_OPEN_KEY)
      return v === null ? tablesOpenMemory : v === '1'
    } catch {
      return tablesOpenMemory
    }
  })
  const ready = useLab((s) => s.engine.status === 'ready')
  if (tables.length === 0) return null
  const shown = open && !fit.foldTables
  return (
    <details
      className="lesson-fold lesson-used lesson-used-pack"
      open={shown}
      data-testid="tables-used"
      onToggle={(e) => {
        const now = e.currentTarget.open
        if (now === shown) return
        setOpen(now)
        if (now) fit.keepTables() // opened by hand: the teacher wants them, the fit shrinks the text instead
        tablesOpenMemory = now
        try {
          sessionStorage.setItem(TABLES_OPEN_KEY, now ? '1' : '0')
        } catch {
          /* kept in memory */
        }
      }}
    >
      <summary>
        Tables used: <span className="mono">{tables.map((t) => t.name).join(', ')}</span>
      </summary>
      {shown && (ready ? <PackSamples tables={tables} schema={schema} load={PEEK[schema]} /> : <div className="lesson-muted" data-testid="tables-used-loading">Loading tables…</div>)}
    </details>
  )
}

// ------------------------------------------------------------------ B: a question with four options (a vote on code, a warm-up)

type Option = { status: 'idle' } | { status: 'running' } | { status: 'none' } | { status: 'done'; text: string } | { status: 'error'; text: string; dataset: boolean }
type Pick = { letter: Letter } & ({ status: 'running' } | { status: 'none' } | { status: 'error'; text: string; dataset: boolean } | { status: 'rows'; table: Table; total: number; more: boolean })

interface QuizProps {
  /** the question as a plan item (w3, v2): the typed hand counts are kept under it */
  qkey: string
  crumb: string
  question: string
  options: QuizOption[]
  /** one or two sentences after Reveal */
  why: string
  /** the plan item, to find the tables its queries use */
  item: PlanItem
  nav: NavSpec
  /** the tables under the question, in place of the Kaiyo / demo strip (a pack question's own) */
  tables?: ReactNode
  /** for a right option without a query: what the answer page runs to show the result (`schema`: a pack's) */
  answer?: AnswerQuery & { dialect?: 'tsql'; schema?: string }
}

/**
 * One screen before Reveal: when the question, its tables and the options run past the bottom of the window, the slide steps down
 * (text to 92%, 85%, 78% with the tables, which are what the question is read against; only then they fold to their one line and the
 * text starts again from 85%, down to 72%). Measured, not guessed from the text length: the
 * end of the options against the bottom of the lesson's scroll box, again when the window or the slide's size changes (rows of the
 * tables arriving). A teacher who opens the tables by hand keeps them; the text shrinks instead. Phones (≤ 760 px) are left alone.
 */
// Larger than 1 first (class of 2026-12-09: the text was small on the wall): a short question keeps the large text, a long one steps
// down to where it fits, as before.
const FIT_STEPS = [1.3, 1.2, 1.1, 1, 0.92, 0.85, 0.78, 0.85, 0.78, 0.72]
const FIT_STEPS_KEPT = [1.3, 1.2, 1.1, 1, 0.92, 0.85, 0.78, 0.72]
const FIT_FOLD_AT = 7
/** the padding under the options (the body's and the page's): without room for it the page scrolls by a few pixels */
const FIT_BOTTOM_PX = 20
interface FitApi {
  foldTables: boolean
  keepTables: () => void
}
const FitContext = createContext<FitApi>({ foldTables: false, keepTables: () => undefined })

function useFitScreen(active: boolean) {
  const box = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [kept, setKept] = useState(false)
  const steps = kept ? FIT_STEPS_KEPT : FIT_STEPS
  const check = useCallback(() => {
    const el = end.current
    if (!active || !el || window.innerWidth <= PHONE_MAX_WIDTH) return
    const root = el.closest<HTMLElement>('.lesson-root')
    // where the options would end with the page at its top: a scroll left over from the answer page before must not hide an overflow
    const bottom = root ? root.getBoundingClientRect().bottom : window.innerHeight
    if (el.getBoundingClientRect().bottom + (root?.scrollTop ?? 0) > bottom - FIT_BOTTOM_PX) setStep((i) => Math.min(i + 1, steps.length - 1))
  }, [active, steps.length])
  useLayoutEffect(check, [check, step])
  useEffect(() => {
    const el = box.current
    if (!active || !el) return
    const again = () => setStep(0)
    window.addEventListener('resize', again)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => check())
    ro?.observe(el)
    return () => {
      window.removeEventListener('resize', again)
      ro?.disconnect()
    }
  }, [active, check])
  const api = useMemo<FitApi>(
    () => ({
      foldTables: !kept && step >= FIT_FOLD_AT,
      keepTables: () => {
        setKept(true)
        setStep(0)
      },
    }),
    [kept, step],
  )
  return { box, end, scale: steps[step], step, last: step === steps.length - 1, api }
}

/**
 * One screen after Reveal: while the answer page (question line, the right option and its rows, why, the other options, the hands)
 * is taller than the lesson's scroll box, it steps down (ANSWER_FIT_STEPS: fewer result rows, then smaller text). Measured again when
 * its size changes, and from the top when the window changes, another option is clicked, its rows arrive or the room starts (a
 * step taken while the rows were still running would stay too small). Phones are left alone.
 */
function useFitAnswer(active: boolean, again: unknown) {
  const box = useRef<HTMLDivElement | null>(null)
  const [step, setStep] = useState(0)
  const check = useCallback(() => {
    const el = box.current
    if (!active || !el || window.innerWidth <= PHONE_MAX_WIDTH) return
    const root = el.closest<HTMLElement>('.lesson-root')
    if (!root) return
    // the page is scrolled to the answer (scroll-margin-top 8 px), and the lesson keeps 8 px under it
    if (el.getBoundingClientRect().height > root.clientHeight - 18) setStep((i) => Math.min(i + 1, ANSWER_FIT_STEPS.length - 1))
  }, [active])
  useLayoutEffect(() => setStep(0), [again])
  useLayoutEffect(check, [check, step])
  useEffect(() => {
    const el = box.current
    if (!active || !el) return
    const fresh = () => setStep(0)
    window.addEventListener('resize', fresh)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => check())
    ro?.observe(el)
    return () => {
      window.removeEventListener('resize', fresh)
      ro?.disconnect()
    }
  }, [active, check])
  return { box, step, ...ANSWER_FIT_STEPS[step] }
}

/** Whether the vote slide has the QR column on the right (VoteBody's rule). */
function useSideColumn(): boolean {
  const room = useRoom()
  return !!room && !(room.qrHidden && room.state.phase === 'live')
}

interface RevealApi {
  revealed: Revealed
  add: (key: string) => void
}
const RevealContext = createContext<RevealApi | null>(null)

/**
 * Whether the question `qkey` is revealed, and Reveal. Revealed: pressed on this screen, pressed earlier in this lesson (kept by the
 * page), or the phone room says the question is closed (after a reload). A question revealed earlier that the room has open again
 * (voting started after the Reveal) is closed there too, once.
 */
function useRevealed(qkey: string): [boolean, () => void] {
  const api = useContext(RevealContext)
  const scope = useScope()
  const room = useRoom()
  const [mine, setMine] = useState(false)
  const kept = !!api && isRevealed(api.revealed, scope, qkey)
  const fromRoom = !!room && room.current?.key === qkey && closedHere(room.state, room.current)
  const revealed = mine || kept || fromRoom
  const openThere = !!room && room.state.phase === 'live' && !room.state.lost && room.current?.key === qkey && room.state.q_key === qkey && room.state.open
  const told = useRef(false)
  useEffect(() => {
    if (!revealed || !openThere || told.current || !room) return
    told.current = true
    room.reveal(qkey)
  }, [revealed, openThere, room, qkey])
  const reveal = () => {
    setMine(true)
    api?.add(qkey)
    if (room?.current) {
      told.current = true
      room.reveal(room.current.key)
    }
  }
  return [revealed, reveal]
}

/**
 * Runs an option's query: with SQL Server's arithmetic when the question asks, in the pack's schema, and a query that changes rows
 * (a pack's INSERT / UPDATE / DELETE) inside BEGIN … ROLLBACK, so the class's tables survive the lesson.
 */
async function runOption(o: { sql?: string; dialect?: 'tsql'; schema?: string; write?: boolean }, tag: string, stopped: () => boolean) {
  const write = o.write || isWriteSql(o.sql!)
  try {
    return await runPracticeQuery(write ? rolledBack(o.sql!) : o.sql!, tag, stopped, undefined, { sqlServerInts: o.dialect === 'tsql' }, false, o.schema)
  } catch (e) {
    if (write && (await inTransaction().catch(() => false))) await query('ROLLBACK').catch(() => undefined) // the failed statement left it open
    throw e
  }
}

/** The rows the answer page may show. An empty streamed result can come without its columns, and slicing that one throws. */
const firstRows = (table: Table): Table => (table.numRows > 0 ? table.slice(0, PICK_ROWS) : table)

const failedLoad = (msg: string) => /could not be loaded|was not loaded/.test(msg)

function QuizView({ qkey, crumb, question, options, why, item, nav, tables, answer }: QuizProps) {
  const [revealed, reveal] = useRevealed(qkey)
  const [runs, setRuns] = useState<Partial<Record<Letter, Option>>>({})
  const [running, setRunning] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const busy = useRef(false)
  const stopped = useRef(false)
  const pickSeq = useRef(0)
  const ready = useLab((s) => s.engine.status === 'ready')
  const room = useRoom()
  useNavArrows(nav)
  const queries = options.filter((o) => o.sql).length
  const fit = useFitScreen(!revealed)
  const fitEnd = fit.end
  // a question opens at the top of the page, not where the answer page before it was scrolled to
  useLayoutEffect(() => {
    const root = fitEnd.current?.closest<HTMLElement>('.lesson-root')
    if (!revealed && root) root.scrollTop = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qkey, revealed])

  const runAll = async () => {
    if (busy.current) return
    busy.current = true
    stopped.current = false
    setRunning(true)
    setRuns({})
    try {
      for (const o of options) {
        if (!o.sql) {
          setRuns((r) => ({ ...r, [o.letter]: { status: 'none' } }))
          continue
        }
        if (stopped.current) {
          setRuns((r) => ({ ...r, [o.letter]: { status: 'error', text: 'Stopped.', dataset: false } }))
          continue
        }
        setRuns((r) => ({ ...r, [o.letter]: { status: 'running' } }))
        try {
          const { table, more } = await runOption(o, `lesson-vote-${o.letter}`, () => stopped.current)
          setRuns((r) => ({ ...r, [o.letter]: { status: 'done', text: describeRun(resultRows(table), 3, more) } }))
        } catch (e) {
          const msg = errorLine(e instanceof Error ? e.message : String(e))
          setRuns((r) => ({ ...r, [o.letter]: { status: 'error', text: stopped.current ? 'Stopped.' : msg, dataset: failedLoad(msg) } }))
        }
      }
    } finally {
      busy.current = false
      setRunning(false)
    }
  }
  const stop = () => {
    stopped.current = true
    for (const l of LETTERS) void cancelQuery(`lesson-vote-${l}`)
  }

  /** A click on an option, after Reveal: run its query and show the first rows or the error under the options. */
  const choose = async (o: QuizOption) => {
    if (!revealed) return
    const seq = ++pickSeq.current
    if (!o.sql) {
      setPick({ letter: o.letter, status: 'none' })
      return
    }
    if (!ready) {
      setPick({ letter: o.letter, status: 'error', text: 'The engine is still loading: click again in a moment.', dataset: false })
      return
    }
    setPick({ letter: o.letter, status: 'running' })
    try {
      const { table, more } = await runOption(o, 'lesson-pick', () => seq !== pickSeq.current)
      if (seq === pickSeq.current) setPick({ letter: o.letter, status: 'rows', table: firstRows(table), total: table.numRows, more })
    } catch (e) {
      if (seq !== pickSeq.current) return
      const msg = errorLine(e instanceof Error ? e.message : String(e))
      setPick({ letter: o.letter, status: 'error', text: msg, dataset: failedLoad(msg) })
    }
  }
  const failedToLoad = LETTERS.some((l) => {
    const r = runs[l]
    return r?.status === 'error' && r.dataset
  })
  const rightOpt = options.find((o) => o.right)!
  const picked = pick ? options.find((o) => o.letter === pick.letter)! : null

  // After Reveal the projector shows what the right query gives, without a click. A click on another option later replaces it.
  useEffect(() => {
    if (revealed && ready && rightOpt.sql && pickSeq.current === 0) void choose(rightOpt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, ready])
  // A right option that is only a number or a word: the question's own query runs once, and its result stands where a click's would.
  const [result, setResult] = useState<AnswerResult | null>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (!revealed || !ready || !answer || asked.current) return
    asked.current = true
    void (async () => {
      try {
        const { table, more } = await runOption(answer, 'lesson-answer', () => false)
        setResult({ status: 'rows', table: firstRows(table), total: table.numRows, more })
      } catch (e) {
        // a query read out of the question's text that does not run shows nothing; the author's own says why
        if (answer.from === 'pack') setResult({ status: 'error', text: errorLine(e instanceof Error ? e.message : String(e)) })
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, ready])
  // a click on an option with a query shows that query's rows; any other click leaves the answer's result where it is
  const showResult = !!result && (!picked || !picked.sql)
  // ...and scrolls to the answer, so the right query and its rows are on screen (the question is above, a scroll away, and on the phones).
  // Again once the rows are in (they change the height), without smooth scrolling, which a layout change mid-way stops short.
  const answerFit = useFitAnswer(revealed, `${qkey}|${pick?.letter ?? ''}|${pick?.status ?? ''}|${result?.status ?? ''}|${room?.state.phase ?? ''}`)
  const answerRef = answerFit.box
  const side = useSideColumn()
  const rightRows = pick?.letter === rightOpt.letter && pick.status !== 'running'
  useEffect(() => {
    if (revealed) answerRef.current?.scrollIntoView({ block: 'start' })
  }, [revealed, rightRows, result, answerRef, answerFit.step])

  // The votes shown on the options after Reveal: the phones' when they voted on this question, else the hands typed in.
  const [handShares, setHandShares] = useState<HandShare[] | null>(null)
  const phone = room ? teacherView(room.state, room.current) : null
  const fromPhones = !!phone?.here && !!phone.shares && !room?.state.lost
  const shares = fromPhones ? phone!.shares : handShares
  const counted = shares?.reduce((a, s) => a + s.count, 0) ?? 0
  const votes = {
    total: counted,
    label: fromPhones ? `${votesText(counted)} from phones` : `${counted.toLocaleString('en-US')} hand${counted === 1 ? '' : 's'}`,
    right: shares?.find((s) => s.letter === rightOpt.letter)?.pct ?? 0,
    of: (l: Letter) => shares?.find((s) => s.letter === l),
  }

  const hands =
    room?.state.phase === 'live' ? (
      <details className="lesson-fold lesson-hands-fold" open={room.state.lost || undefined} data-testid="hands-fold">
        <summary>Count hands instead</summary>
        <HandCounts right={rightOpt.letter} qkey={qkey} onShares={setHandShares} />
      </details>
    ) : (
      <HandCounts right={rightOpt.letter} qkey={qkey} onShares={setHandShares} />
    )

  return (
    <>
      <div className="lesson-bar">
        <span className="lesson-crumb" title={crumb}>{crumb}</span>
        <Nav nav={nav} />
        <span className="lesson-nav lesson-act">
          {!revealed ? (
            <button
              className="btn btn-primary"
              onClick={reveal}
            >
              Reveal
            </button>
          ) : running ? (
            <button className="btn" onClick={stop}>
              <Square size={14} /> Stop
            </button>
          ) : (
            <button className="btn btn-primary" disabled={!ready || queries === 0} onClick={() => void runAll()} title={ready ? undefined : 'The engine is still loading'}>
              {failedToLoad ? <RefreshCw size={14} /> : <Play size={14} />} {failedToLoad ? 'Retry' : queries === options.length ? 'Run all four' : 'Run all'}
            </button>
          )}
        </span>
      </div>
      <VoteBody
        status={
          !revealed ? (
            <>
              {room && <PhoneVoted />}
              <p className="lesson-muted lesson-hands">{room?.state.phase === 'live' && !room.state.lost ? 'Vote on your phone, or hands up.' : 'Vote: A, B, C or D (hands up)'}</p>
            </>
          ) : (
            // after Reveal the hand counts sit under the QR, where the column has room, so the answer page keeps its height
            side && hands
          )
        }
      >
        {!revealed ? (
          <FitContext.Provider value={fit.api}>
          <div ref={fit.box} className={`lesson-fit${item.kind === 'p' ? (question.length > 140 ? ' lesson-fit-pack lesson-fit-long' : ' lesson-fit-pack') : ''}`} style={{ '--fit': fit.scale } as CSSProperties} data-fit={fit.scale} data-fit-last={fit.last || undefined} data-testid="lesson-fit">
            <div className="lesson-q">
              <Stem text={question} />
            </div>
            {tables ?? <TablesUsed item={item} />}
            <div className="lesson-vote" ref={fitEnd}>
              <div className="lesson-opts">
                {options.map((o) => (
                  <div key={o.letter} className="lesson-opt" data-testid={`opt-${o.letter}`}>
                    <b className="lesson-letter">{o.letter}</b>
                    <OptionBody option={o} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          </FitContext.Provider>
        ) : (
          // Reveal turns the slide into the answer page, one screen: the question as one small line, the right option big with its
          // result beside it, why, the other three as one line each (a click runs that one into the same place), and the votes on
          // each option itself (phones, or the hands typed below), so no separate chart takes height.
          <div className="lesson-revealed" ref={answerRef} style={{ '--fit': answerFit.scale } as CSSProperties} data-fit={answerFit.scale} data-rows={answerFit.rows} data-testid="lesson-answer-page">
            <div className="lesson-q-small">
              <Stem text={question} />
            </div>
            <h3 className="lesson-answer">
              {rightOpt.letter} is right.
              {votes.total > 0 && <span className="lesson-answer-votes"> {votes.right}% of {votes.label} chose it.</span>}
            </h3>
            {room?.state.lost && (
              <div className="lesson-lost" role="status" data-testid="room-lost">
                Connection lost: count hands.
              </div>
            )}
            <div className={`lesson-answer-row${(showResult ? result.status === 'rows' : pick?.status === 'rows') ? '' : ' note'}`}>
              {/* why under the right option, beside the rows: the rows are usually taller than the query, so why takes no height of its own */}
              <div className="lesson-answer-left">
                <OptionCard option={rightOpt} picked={pick?.letter === rightOpt.letter} onChoose={choose} share={votes.of(rightOpt.letter)} />
                <p className="lesson-why">
                  <b>Why:</b> <Prose text={why} />
                </p>
              </div>
              <div className="lesson-answer-result">
                {showResult ? (
                  <AnswerPanel result={result} write={!!answer?.write} rows={answerFit.rows} />
                ) : picked && pick ? (
                  <PickPanel option={picked} pick={pick} showSql={!picked.right} rows={answerFit.rows} />
                ) : (
                  queries > 0 && <div className="lesson-muted">Click an option to run its query.</div>
                )}
              </div>
            </div>
            <div className="lesson-wrongs">
              {options
                .filter((o) => !o.right)
                .map((o) => (
                  <OptionCard key={o.letter} option={o} picked={pick?.letter === o.letter} onChoose={choose} share={votes.of(o.letter)} line rightSql={rightOpt.sql} />
                ))}
            </div>
            {!side && hands}
            <div className="lesson-results" data-testid="lesson-results">
              {options.map((o) => {
                const r = runs[o.letter]
                if (!r) return null
                return (
                  <div key={o.letter} className="lesson-result" data-testid={`res-${o.letter}`}>
                    <b className="lesson-letter">{o.letter}</b>
                    {r.status === 'idle' ? (
                      <span className="lesson-muted">Not run yet.</span>
                    ) : r.status === 'none' ? (
                      <span className="lesson-muted">Not a query: see the line under the option.</span>
                    ) : r.status === 'running' ? (
                      <span className="lesson-muted">
                        <Loader2 size={14} className="animate-spin inline" /> Running…
                      </span>
                    ) : r.status === 'error' ? (
                      <span>
                        <b>Error:</b> {r.text}
                        {o.mssql && (
                          <>
                            {' '}
                            <b>In SQL Server:</b> {o.mssql}
                          </>
                        )}
                      </span>
                    ) : (
                      <span>
                        <b>{o.right ? 'Right.' : o.mssqlOnly ? 'Runs here, but SQL Server refuses it:' : 'Runs, but not the answer:'}</b> {r.text}
                        {o.mssqlOnly && o.mssql && (
                          <>
                            {' '}
                            <b>In SQL Server:</b> {o.mssql}
                          </>
                        )}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </VoteBody>
    </>
  )
}

/**
 * The body of a slide people vote on. With a room, the QR is a column of its own on the right, as tall as it needs and stuck to the
 * top while the slide scrolls, so it never pushes the question, the tables or the options down. Hidden (Hide QR), the slide takes the
 * full width and the code stays in the top bar's chip, which brings the QR back.
 */
function VoteBody({ children, status }: { children: ReactNode; /** the vote count and "vote on your phone" before Reveal: under the QR when it is shown, so the slide fits one screen; else under the options */ status?: ReactNode }) {
  const room = useRoom()
  const side = !!room && !(room.qrHidden && room.state.phase === 'live')
  return (
    <div className={`lesson-body${side ? ' with-side' : ''}`}>
      <div className="lesson-main">
        {children}
        {!side && status}
      </div>
      {side && (
        <aside className="lesson-side">
          <div className="lesson-qr lesson-qr-live" data-testid="lesson-qr">
            <RoomSide />
          </div>
          {status && <div className="lesson-side-status">{status}</div>}
        </aside>
      )}
    </div>
  )
}

/** A query as its own block on the slide: one clause per line, coloured like the editor. */
function QueryBlock({ sql, className, testid }: { sql: string; className: string; testid?: string }) {
  return (
    <pre className={`mono ${className}`} data-testid={testid}>
      <SqlCode code={clauseLines(sql)} />
    </pre>
  )
}

/**
 * A question's text: its line breaks kept, the lines that read as SQL in one code block (a short query in a pack question keeps the
 * shape it was written in), a long query inside a sentence taken out into a block of its own, the rest as running text with
 * `code` in backticks.
 */
function Stem({ text }: { text: string }) {
  const parts = stemParts(text).flatMap((p) => (p.kind === 'code' ? [p] : stemSql(p.text).map((s) => ({ kind: s.kind === 'sql' ? ('code' as const) : ('text' as const), text: s.text }))))
  if (parts.length === 1 && parts[0].kind === 'text') return <Prose text={parts[0].text} />
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'code' ? (
          <QueryBlock key={i} sql={p.text} className="lesson-q-code" testid="stem-code" />
        ) : (
          <span key={i} className="lesson-q-line">
            <Prose text={p.text} />
          </span>
        ),
      )}
    </>
  )
}

/**
 * One option's text. A piece of a query (`GROUP BY status`) is set inside the whole query with the piece marked, so the class sees where the
 * query starts and what else it holds (SELECT, COUNT(*)). A description (`TOP (5) alone`) keeps its words and gets the query under them.
 */
function OptionBody({ option: o, answer = false }: { option: QuizOption; /** on the answer page (after Reveal) */ answer?: boolean }) {
  // a blank's words (`HAVING`): only the words until Reveal, so the slide reads fast; the query comes with the answer
  if (o.words && !answer) return o.code ? <pre className="mono">{o.text}</pre> : <div className="lesson-opt-text"><Prose text={o.text} /></div>
  const parts = sqlAround(o.sql, o.text)
  if (parts) {
    return (
      <pre className="mono lesson-opt-whole" data-testid="opt-whole">
        {parts.before}
        <mark className="lesson-opt-hit">{parts.hit}</mark>
        {parts.after}
      </pre>
    )
  }
  const query = !o.sql ? optionSql(o.text) : null
  if (query) return <QueryBlock sql={query} className="lesson-opt-query" testid="opt-query" />
  return (
    <>
      {o.code ? (
        <pre className="mono">{o.text}</pre>
      ) : (
        <div className="lesson-opt-text">
          <Prose text={o.text} />
        </div>
      )}
      {o.sql && o.sql !== o.text && <pre className="mono lesson-opt-sql">{o.sql}</pre>}
    </>
  )
}

/**
 * An option after Reveal, clickable to run its query: the right one as a full card (its whole query), a wrong one as one line
 * (`line`: the letter, its words or the start of its query, and why it is wrong).
 */
function OptionCard({ option: o, picked, onChoose, line = false, share, rightSql }: { option: QuizOption; picked: boolean; onChoose: (o: QuizOption) => void; line?: boolean; /** this option's votes, when anyone voted */ share?: HandShare; /** a wrong line that is a whole query shows only how it differs from this one */ rightSql?: string }) {
  const label = o.text === o.sql ? o.text.replace(/\s+/g, ' ') : o.text
  const query = !o.sql ? optionSql(o.text) : null
  const mono = o.code || o.text === o.sql || !!sqlAround(o.sql, o.text)
  const diff = line && rightSql && o.sql && o.text === o.sql ? queryDiff(rightSql, o.sql) : null
  return (
    <div
      className={`lesson-opt clickable${o.right ? ' right' : ''}${line ? ' lesson-opt-line' : ''}${picked ? ' picked' : ''}`}
      data-testid={`opt-${o.letter}`}
      data-right={o.right}
      role="button"
      tabIndex={0}
      aria-pressed={picked}
      title={o.sql ? 'Run this option' : 'This option is not a query'}
      onClick={() => onChoose(o)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onChoose(o)
        }
      }}
    >
      <b className="lesson-letter">{o.letter}</b>
      {line ? (
        <>
          {diff ? (
            <span className="lesson-line-label lesson-line-diff mono" title={o.sql} data-testid="line-diff">
              {diff.removed.map((l, i) => (
                <span key={`r${i}`} className="del">
                  <b aria-label="without">−</b> {l}
                </span>
              ))}
              {diff.added.map((l, i) => (
                <span key={`a${i}`} className="add">
                  <b aria-label="with">+</b> {l}
                </span>
              ))}
            </span>
          ) : query ? (
            <span className="lesson-line-label mono">
              <SqlCode code={query} />
            </span>
          ) : (
            <span className={`lesson-line-label${mono ? ' mono' : ''}`} title={o.sql && o.sql !== label ? o.sql : undefined}>
              {label}
            </span>
          )}
          <span className="lesson-line-why">{o.why && <Prose text={o.why} />}</span>
          <ShareBadge share={share} right={o.right} />
        </>
      ) : (
        <>
          <OptionBody option={o} answer />
          <ShareBadge share={share} right={o.right} />
        </>
      )}
    </div>
  )
}

/** An option's votes on the answer page: a short bar and "70% · 16"; nothing when nobody voted. */
function ShareBadge({ share, right }: { share?: HandShare; right: boolean }) {
  if (!share) return <span className="lesson-share empty" />
  return (
    <span className={`lesson-share${right ? ' right' : ''}`} data-testid="option-share">
      <span className="lesson-share-track">
        <span className="lesson-share-fill" style={{ width: `${share.pct}%` }} />
      </span>
      <b>{share.pct}%</b> <span className="lesson-muted">· {share.count.toLocaleString('en-US')}</span>
    </span>
  )
}

/** What a click on an option showed: its query (for a warm-up), then the error with SQL Server's wording, or the first rows. */
function PickPanel({ option, pick, showSql = true, rows = PICK_ROWS }: { option: QuizOption; pick: Pick; /** false when the query is already on screen beside it (the right option's card) */ showSql?: boolean; /** how many rows the answer page has room for */ rows?: number }) {
  return (
    <div className="lesson-pick" data-testid="lesson-pick">
      {showSql && (
        <div className="lesson-pick-head">
          <b className="lesson-letter">{option.letter}</b>
          {option.sql && option.text !== option.sql && <pre className="mono">{option.sql}</pre>}
        </div>
      )}
      {pick.status === 'running' && (
        <div className="lesson-muted">
          <Loader2 size={14} className="animate-spin inline" /> Running…
        </div>
      )}
      {pick.status === 'none' && <div className="lesson-muted">This option is not a query. The line under it says why it is right or wrong.</div>}
      {pick.status === 'error' && (
        <div data-testid="pick-error">
          <div className="lesson-pick-err">
            <b>Error:</b> {pick.text}
          </div>
          {option.mssql && (
            <div className="lesson-pick-mssql" data-testid="pick-mssql">
              <b>In SQL Server:</b> {option.mssql}
            </div>
          )}
        </div>
      )}
      {pick.status === 'rows' && (
        <div data-testid="pick-rows">
          <div className={option.right ? 'lesson-pick-ok' : 'lesson-pick-diff'}>
            <b>{option.right ? 'Right.' : option.mssqlOnly ? 'Runs here, but SQL Server refuses it.' : 'Runs, but not the answer.'}</b>{' '}
            {pick.total === 0 ? '0 rows.' : `${pick.total.toLocaleString('en-US')}${pick.more ? '+' : ''} row${pick.total === 1 && !pick.more ? '' : 's'}.`}
          </div>
          {option.mssqlOnly && option.mssql && (
            <div className="lesson-pick-mssql" data-testid="pick-mssql">
              <b>In SQL Server:</b> {option.mssql}
            </div>
          )}
          {pick.table.numRows > 0 && <AnswerRows table={pick.table} rows={rows} total={pick.total} more={pick.more} />}
        </div>
      )}
    </div>
  )
}

type AnswerResult = { status: 'rows'; table: Table; total: number; more: boolean } | { status: 'error'; text: string }

/** What the question's own query gives, for a right option without one. A query that changes rows says how many, and that they are back. */
function AnswerPanel({ result, write, rows }: { result: AnswerResult; write: boolean; rows: number }) {
  if (result.status === 'error')
    return (
      <div className="lesson-pick" data-testid="answer-result">
        <div className="lesson-pick-err">
          <b>The question's query did not run:</b> {result.text}
        </div>
      </div>
    )
  const changed = write && result.table.numCols === 1 && result.table.schema.fields[0].name === 'Count' && result.table.numRows === 1 ? Number(result.table.getChildAt(0)?.get(0)) : null
  return (
    <div className="lesson-pick" data-testid="answer-result">
      <div className="lesson-pick-ok">
        <b>{changed !== null ? `${changed.toLocaleString('en-US')} row${changed === 1 ? '' : 's'} changed.` : 'The query gives:'}</b>{' '}
        {changed !== null ? <span className="lesson-muted">Rolled back: the tables are as before.</span> : result.total === 0 ? '0 rows.' : `${result.total.toLocaleString('en-US')}${result.more ? '+' : ''} row${result.total === 1 && !result.more ? '' : 's'}.`}
      </div>
      {changed === null && result.table.numRows > 0 && <AnswerRows table={result.table} rows={rows} total={result.total} more={result.more} />}
    </div>
  )
}

/**
 * The first rows of a clicked option's result on the answer page: a plain table (column names, no types, no row numbers), as many rows
 * as the page has room for, the rest as one "+N more rows" line. A long value is cut with … (its whole text in the tooltip), so many
 * columns stay readable; the panel scrolls sideways only when even that is too wide.
 */
function AnswerRows({ table, rows, total, more }: { table: Table; rows: number; total: number; more: boolean }) {
  const got = resultRows(table, rows)
  const rest = moreRowsText(total, got.rows.length, more)
  return (
    <div className="lesson-answer-rows" data-testid="answer-rows">
      <table className="mono">
        <thead>
          <tr>
            {got.header.map((h, i) => (
              <th key={i} title={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={v === null ? 'null' : typeof v === 'number' ? 'num' : undefined} title={v === null ? undefined : String(v)}>
                  {v === null ? 'NULL' : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rest && (
        <div className="lesson-muted lesson-answer-more" data-testid="answer-more">
          {rest}
        </div>
      )}
    </div>
  )
}

/**
 * The teacher types how many hands each letter got. With `onShares` (the answer page) the shares go onto the options themselves and
 * only the inputs and the count stay here; without it, bars and percentages appear here. Nothing is sent; kept for the session.
 */
function HandCounts({ right, qkey, onShares }: { right: Letter; qkey: string; onShares?: (s: HandShare[] | null) => void }) {
  const scope = useScope()
  const [raw, setRaw] = useState(() => {
    const kept = loadHands(scope)[qkey]
    return kept ?? ['', '', '', '']
  })
  const shares = handShares(raw)
  const counted = shares?.reduce((a, s) => a + s.count, 0) ?? 0
  const key = raw.join('|')
  useEffect(() => {
    onShares?.(handShares(raw))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return (
    <div className="lesson-handcounts" data-testid="lesson-handcounts">
      <div className="lesson-hand-inputs">
        <b>Hands:</b>
        {LETTERS.map((l, i) => {
          const t = raw[i].trim()
          const bad = t !== '' && !/^\d{1,9}$/.test(t)
          return (
            <label key={l} title={bad ? 'Not a whole number: counted as 0' : undefined}>
              <b className="lesson-letter">{l}</b>
              <input
                inputMode="numeric"
                aria-label={`Hands for ${l}`}
                aria-invalid={bad || undefined}
                data-testid={`hands-${l}`}
                value={raw[i]}
                placeholder="0"
                onChange={(e) => {
                  const next = raw.map((v, j) => (j === i ? e.target.value : v))
                  setRaw(next)
                  saveHands(scope, qkey, next)
                }}
              />
            </label>
          )
        })}
      </div>
      {onShares ? (
        <div className="lesson-muted">{shares ? `${counted.toLocaleString('en-US')} counted: the shares are on the options.` : 'Type how many hands each letter got; the shares appear on the options.'}</div>
      ) : shares ? (
        <Bars shares={shares} right={right} note={`${counted.toLocaleString('en-US')} counted`} />
      ) : (
        <div className="lesson-muted">Type how many hands each letter got; the bars appear here.</div>
      )}
    </div>
  )
}

/** Bars for four counts, from hands or from phones. */
function Bars({ shares, right, note, id = '' }: { shares: NonNullable<ReturnType<typeof handShares>>; right: Letter | null; note: string; id?: string }) {
  return (
    <div className="lesson-bars" data-testid={`${id}lesson-bars`}>
      {shares.map((s) => (
        <div key={s.letter} className="lesson-barrow" data-testid={`${id}bar-${s.letter}`}>
          <b className="lesson-letter">{s.letter}</b>
          <div className="lesson-bartrack">
            <div className={`lesson-barfill${s.letter === right ? ' right' : ''}`} style={{ width: `${s.pct}%` }} />
          </div>
          <span className="lesson-barnum">
            {s.count.toLocaleString('en-US')} · {s.pct}%
          </span>
        </div>
      ))}
      <div className="lesson-muted">{note}</div>
    </div>
  )
}

/**
 * Before Reveal: how many phones have voted, and of how many when they gave nicknames. Never the split by option, which would tell the
 * room what the others picked; the shares come with the answer page.
 */
function PhoneVoted() {
  const room = useRoom()
  const live = room?.state.phase === 'live'
  const joined = useJoined(live && room.state.askNumber ? room.state.code : null, room?.state.secret ?? null)
  if (!room || !live) return null
  const v = teacherView(room.state, room.current)
  const lost = room.state.lost
  return (
    <div className="lesson-phonebars" data-testid="phone-bars">
      {lost && (
        <div className="lesson-lost" role="status" data-testid="room-lost">
          Connection lost: count hands.
        </div>
      )}
      {v.here && !lost && (
        <div className="lesson-phonehead">
          <b data-testid="phone-total">{votedText(v.total, joined)}</b>
          {!v.open && <span className="lesson-muted"> · closed</span>}
        </div>
      )}
    </div>
  )
}

/** How many phones gave a nickname, read while a question waits for its votes; null when the room asks for none (or the read fails). */
function useJoined(code: string | null, secret: string | null): number | null {
  const [joined, setJoined] = useState<number | null>(null)
  useEffect(() => {
    setJoined(null)
    if (!code || !secret) return
    let off = false
    const tick = () =>
      readScores(code, secret).then(
        (d) => !off && d && setJoined(d.devices.length),
        () => undefined, // the last number stays
      )
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS * 2)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, secret])
  return joined
}

/** The result query of a warm-up or demo shop question whose right option is not a query (see answerQuery). */
const builtInAnswer = (q: (typeof WARMUP)[number], schema?: 'demo') => {
  const a = answerQuery(q)
  return a ? { ...a, ...(q.dialect ? { dialect: q.dialect } : {}), ...(schema ? { schema } : {}) } : undefined
}

function VoteView({ section, q, nav }: { section: PracticeSection; q: number; nav: NavSpec }) {
  const item = VOTES[section.id][q - 1]
  return <QuizView qkey={planKey({ kind: 'v', set: section.id, n: q })} crumb={`SQL · ${section.n}. ${section.title} · vote`} question={item.question} options={voteOptions(item, q - 1)} why={item.why} item={{ kind: 'v', set: section.id, n: q }} nav={nav} />
}

function WarmView({ q, nav }: { q: number; count: number; nav: NavSpec }) {
  const item = WARMUP[q - 1]
  return <QuizView answer={builtInAnswer(item)} qkey={`w${q}`} crumb={`SQL · Warm-up · ${item.topic} · ${item.level}`} question={item.question} options={warmOptions(item)} why={item.why} item={{ kind: 'w', n: q }} nav={nav} />
}

/** A question on the demo shop (plan item `d<n>`): the same slide as a warm-up, over demo.customers, orders and the rest. */
function ShopView({ q, nav }: { q: number; nav: NavSpec }) {
  const item = SHOP_VOTES[q - 1]
  return <QuizView answer={builtInAnswer(item, 'demo')} qkey={`d${q}`} crumb={`SQL · Demo shop · ${item.topic}`} question={item.question} options={warmOptions(item)} why={item.why} item={{ kind: 'd', n: q }} nav={nav} />
}

/**
 * A question from the pack open on this device (plan item `p:<pack>:<n>`): the same slide as a warm-up. Its queries run in the pack's
 * schema; when that schema's tables are not loaded, the slide says so first (the course script, or the pack's own setup script).
 */
function PackView({ pack, q, nav }: { pack: LessonPack; q: number; nav: NavSpec }) {
  const item = pack.questions[q - 1]
  const options = useMemo(() => warmOptions(item).map((o) => (pack.schema ? { ...o, schema: pack.schema } : o)), [item, pack.schema])
  const answer = useMemo(() => {
    const a = answerQuery(item)
    return a ? { ...a, ...(item.dialect ? { dialect: item.dialect } : {}), ...(pack.schema ? { schema: pack.schema } : {}) } : undefined
  }, [item, pack.schema])
  return (
    <>
      <PackTablesNote pack={pack} />
      <QuizView
        qkey={planKey({ kind: 'p', pack: pack.id, n: q })}
        crumb={`${packCourseLabel(pack.id)} · ${pack.title}${item.topic ? ` · ${item.topic}` : ''} · ${item.level}`}
        question={item.question}
        options={options}
        why={item.why}
        item={{ kind: 'p', pack: pack.id, n: q }}
        nav={nav}
        tables={<PackTablesUsed pack={pack} question={item} />}
        answer={answer}
      />
    </>
  )
}

const PACK_TABLES_KEY = 'stratalab.lesson.pack-tables.open'
let packTablesMemory = true // where sessionStorage is not available: kept for this page load

/**
 * "Tables used: LOANS, BOOKS" under a pack question: only the tables its text and its options name (at most 3),r each with its key and 2 rows of the
 * pack's schema (TablesList, as the Kaiyo and demo questions). Open by default, the teacher's choice is kept for the session; the
 * slide's fit (useFitScreen) folds it when the question and the options would not fit one screen with it. A question that names no
 * table shows nothing.
 */
function PackTablesUsed({ pack, question }: { pack: LessonPack; question: LessonPack['questions'][number] }) {
  const schema = pack.schema ?? 'main'
  const { cards, loaded } = usePackCards(schema, pack.setup)
  const used = useMemo(
    () => questionTables(question.question, question.options[question.right]?.sql, question.options.filter((_, i) => i !== question.right).map((o) => o.sql), cards.map((c) => c.name)),
    [question, cards],
  )
  const fit = useContext(FitContext)
  const [open, setOpen] = useState(() => {
    try {
      const v = sessionStorage.getItem(PACK_TABLES_KEY)
      return v === null ? packTablesMemory : v === '1'
    } catch {
      return packTablesMemory
    }
  })
  const ready = useLab((s) => s.engine.status === 'ready')
  const tables = useMemo<ListedTable[]>(
    () => used.map((n) => cards.find((c) => c.name === n)!).map((c) => ({ name: c.name, row: '', columns: c.columns.map((x) => x.name), key: c.key[0] ?? '' })),
    [used, cards],
  )
  if (!loaded || tables.length === 0) return null
  const shown = open && !fit.foldTables
  return (
    <details
      className="lesson-fold lesson-used lesson-used-pack"
      open={shown}
      data-testid="pack-tables-used"
      onToggle={(e) => {
        const now = e.currentTarget.open
        if (now === shown) return
        setOpen(now)
        if (now) fit.keepTables() // opened by hand: the teacher wants them, the fit shrinks the text instead
        packTablesMemory = now
        try {
          sessionStorage.setItem(PACK_TABLES_KEY, now ? '1' : '0')
        } catch {
          /* kept in memory */
        }
      }}
    >
      <summary>
        Tables used: <span className="mono">{tables.map((t) => t.name).join(', ')}</span>
      </summary>
      {shown && (ready ? <PackSamples tables={tables} schema={schema} /> : <div className="lesson-muted" data-testid="tables-used-loading">Loading tables…</div>)}
    </details>
  )
}

/**
 * The first 2 rows of each table a pack question uses, as small plain tables side by side: column names (the key underlined) and two
 * rows, no type line, so the strip costs three short lines of height. A table that cannot be read says so in one line.
 */
function PackSamples({ tables, schema, load, rowsShown = 2 }: { tables: ListedTable[]; schema: string; /** how to read a table's first rows when not straight from DuckDB (Lab's own tables load on first use) */ load?: (name: string) => Promise<Table>; rowsShown?: number }) {
  const names = tables.map((t) => t.name).join(',')
  const [rows, setRows] = useState<Record<string, ResultData | { error: string }>>({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let off = false
    setRows({})
    void (async () => {
      for (const name of names.split(',')) {
        try {
          // straight to DuckDB (the names come from its catalog): no T-SQL translation, so the rows show before the translator loads
          const table = load ? await load(name) : await query(`SELECT * FROM "${schema.replace(/"/g, '""')}"."${name.replace(/"/g, '""')}" LIMIT ${rowsShown}`)
          if (!off) setRows((r) => ({ ...r, [name]: resultRows(table, rowsShown) }))
        } catch (e) {
          if (!off) setRows((r) => ({ ...r, [name]: { error: errorLine(e instanceof Error ? e.message : String(e)) } }))
        }
      }
    })()
    return () => {
      off = true
    }
  }, [names, schema, attempt, load, rowsShown])
  return (
    <div className="pack-samples" data-testid="lesson-tables">
      {tables.map((t) => {
        const got = rows[t.name]
        return (
          <div key={t.name} className="pack-sample" data-table={t.name}>
            <b className="mono">{t.name}</b>
            {!got ? (
              <div className="lesson-muted">
                <Loader2 size={12} className="animate-spin inline" /> Loading…
              </div>
            ) : 'error' in got ? (
              <div className="lesson-err">
                {got.error}{' '}
                <button className="btn btn-ghost" onClick={() => setAttempt(attempt + 1)}>
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            ) : (
              <table className="mono">
                <thead>
                  <tr>
                    {got.header.map((h) => (
                      <th key={h} className={h.toLowerCase() === t.key.toLowerCase() ? 'key' : undefined} title={h.toLowerCase() === t.key.toLowerCase() ? 'primary key' : undefined}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {got.rows.length === 0 ? (
                    <tr>
                      <td colSpan={got.header.length} className="lesson-muted">
                        no rows
                      </td>
                    </tr>
                  ) : (
                    got.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((v, j) => (
                          <td key={j} className={v === null ? 'null' : typeof v === 'number' ? 'num' : undefined}>
                            {v === null ? 'NULL' : String(v)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The pack's tables are loaded: no schema named (Lab's own tables), the demo shop (loaded on the first run), or every table the pack
 * waits for (`packTablesNeeded`: what its setup creates, else what its right options name) in its schema. Leftover tables of the same
 * schema do not count (a `main` pack with other tables in My tables).
 */
function usePackTables(pack: LessonPack | null): boolean {
  const schema = pack?.schema
  const needed = useMemo(
    () => (pack ? packTablesNeeded(pack.questions.map((q) => q.options[q.right]?.sql ?? ''), pack.setup, pack.schema ?? 'main') : []),
    [pack],
  )
  return useLab((s) => !schema || schema === 'demo' || schema === 'quaera' || packTablesLoaded(needed, s.tables.filter((t) => t.schema === schema).map((t) => t.name)))
}

/** "Load the course script first", with the guide and, when the pack has one, its own setup script (run in a T-SQL tab, as a course script). */
function PackTablesNote({ pack }: { pack: LessonPack }) {
  const loaded = usePackTables(pack)
  const [started, setStarted] = useState(false)
  if (loaded) return null
  return (
    <div className="lesson-plannote" role="status" data-testid="pack-tables">
      The tables of <b className="mono">{pack.schema}</b> are not loaded: load the course script first, or the options will not run.{' '}
      <button className="btn btn-ghost" onClick={() => openCourseScript()}>
        How to load a course script
      </button>
      {pack.setup && (
        <button
          className="btn"
          disabled={started}
          data-testid="pack-setup"
          onClick={() => {
            setStarted(true)
            openAndRun(pack.setup!, `${pack.title} (setup)`, 'tsql')
          }}
        >
          {started ? 'Loading in a T-SQL tab…' : 'Load tables from the pack'}
        </button>
      )}
    </div>
  )
}

/** A fill-the-gaps question (plan item `f<n>`): the code with gaps, phones answer by choosing words or typing; Reveal shows who got what right. */
function FillView({ q, nav }: { q: number; nav: NavSpec }) {
  const item = FILL_QUESTIONS[q - 1]
  const accepted = FILL_ANSWERS[item.id]
  const [revealed, reveal] = useRevealed(planKey({ kind: 'f', n: q }))
  const room = useRoom()
  const { rows, missing, failed } = useFillRead(item.id)
  useNavArrows(nav)
  const live = room?.state.phase === 'live' && !room.state.lost
  const stats = useMemo(() => fillStats(accepted, rows), [accepted, rows])
  const right = accepted.map((a) => a[0])
  const open = !!room && room.state.q_key === item.id && room.state.open
  return (
    <>
      <div className="lesson-bar">
        <span className="lesson-crumb">SQL · Demo shop · Fill the gaps · {item.mode === 'choose' ? 'choose words' : 'type words'}</span>
        <Nav nav={nav} />
        <span className="lesson-nav">
          {!revealed && (
            <button
              className="btn btn-primary"
              data-testid="fill-reveal"
              onClick={reveal}
            >
              Reveal
            </button>
          )}
        </span>
      </div>
      <VoteBody status={!revealed && <FillPhones total={stats.total} live={!!live} missing={missing} failed={failed} open={open} />}>
        {/* after Reveal the answer page: the question as one small line, no tables strip (the filled query and its rows are below) */}
        <p className={revealed ? 'lesson-q-small' : 'lesson-q'}>
          <Prose text={item.question} />
        </p>
        {!revealed && <TablesUsed item={{ kind: 'f', n: q }} />}
        <div className="lesson-vote">
          {/* without a word bank the code has the whole width (a 70% column left it cut off at 125% Windows scaling) */}
          <div className={`lesson-opts fill-opts${item.mode === 'choose' && !revealed ? '' : ' fill-solo'}`}>
            <FillCode template={item.template} words={revealed ? right : null} />
            {item.mode === 'choose' && !revealed && (
              <div className="fill-bank fill-bank-board" aria-label="Words to choose from">
                {item.bank!.map((w) => (
                  <span key={w} className="fill-chip mono">
                    {w}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        {revealed && <FillPhones total={stats.total} live={!!live} missing={missing} failed={failed} open={open} />}
        {revealed && (
          <>
            <h3 className="lesson-answer">The answer</h3>
            <FillStatsPanel stats={stats} live={!!live && !missing} />
            <p className="lesson-why">
              <b>Why:</b> {FILL_WHY[item.id]}
            </p>
            <FilledQuery sql={rightQuery(item.template, accepted)} />
          </>
        )}
      </VoteBody>
    </>
  )
}

/** "Fix the query" (plan item `x<n>`): the broken query and the rows wanted; phones repair it, the board counts who did. */
function FixView({ q, nav }: { q: number; nav: NavSpec }) {
  const item = FIX_QUESTIONS[q - 1]
  const answer = FIX_ANSWERS[item.id]
  const [revealed, reveal] = useRevealed(item.id)
  const counter = useFixSolved(item.id)
  useNavArrows(nav)
  return (
    <>
      <div className="lesson-bar">
        <span className="lesson-crumb">SQL · Demo shop · Fix the query</span>
        <Nav nav={nav} />
        <span className="lesson-nav">
          {!revealed && (
            <button className="btn btn-primary" data-testid="fix-reveal" onClick={reveal}>
              Reveal
            </button>
          )}
        </span>
      </div>
      <VoteBody>
        {/* the count beside the question, not under it: the tables below need the height */}
        <div className="fix-head">
          <p className={revealed ? 'lesson-q-small' : 'lesson-q fix-q'}>
            <Prose text={item.question} />
          </p>
          <FixCounter {...counter} />
        </div>
        <FixBoard item={item} answer={revealed ? answer : null} />
        {revealed && (
          <p className="lesson-why" data-testid="fix-why">
            <b>Why:</b> {answer.why}
          </p>
        )}
        <FixTables sql={item.start} />
      </VoteBody>
    </>
  )
}

// ------------------------------------------------------------------ C: a lesson plan, run in order

/** What the page says when a plan names pack questions and their pack is not open here. */
function needPackText(keys: readonly string[], open: LessonPack | null): string {
  const ids = [...new Set(keys.map((k) => k.split(':')[1]))]
  return `${keys.length} step${keys.length === 1 ? '' : 's'} (${keys.join(', ')}) come${keys.length === 1 ? 's' : ''} from the question pack "${ids.join('", "')}": open the pack file first${open ? ` (the pack open here is "${open.id}")` : ''}.`
}

function PlanRun({ items, at, skipped, needPack, capped, checkOn, goPlan, quiz }: { items: PlanItem[]; at: number; skipped: string[]; needPack: string[]; capped: boolean; checkOn: boolean; goPlan: (items: readonly PlanItem[], at: number) => void; quiz: QuizRecord }) {
  const nav: NavSpec = { label: 'Step', n: at, count: items.length, go: (m) => goPlan(items, m) }
  const it = items[at - 1]
  const pack = usePack((s) => s.pack)
  const section = it.kind === 'w' || it.kind === 'd' || it.kind === 'f' || it.kind === 'x' || it.kind === 's' || it.kind === 'r' || it.kind === 'p' ? undefined : SECTIONS.find((s) => s.id === it.set)
  let body = null
  if (it.kind === 's')
    body = <SchemaSlide key="s" items={items} nav={nav} course={<PackSchema schema={currentPack()?.schema ?? 'main'} setup={currentPack()?.setup} />} model={(tables) => <LabModel tables={tables} schema={isShopPlan(items) ? 'demo' : 'quaera'} />} />
  else if (it.kind === 'r') body = <ResultsSlide key="r" items={items} nav={nav} goStep={(m) => goPlan(items, m)} quiz={quiz} />
  else if (it.kind === 'w') body = <WarmView key={`w${it.n}`} q={it.n} count={WARMUP.length} nav={nav} />
  else if (it.kind === 'd') body = <ShopView key={`d${it.n}`} q={it.n} nav={nav} />
  else if (it.kind === 'f') body = <FillView key={`f${it.n}`} q={it.n} nav={nav} />
  else if (it.kind === 'x') body = <FixView key={`x${it.n}`} q={it.n} nav={nav} />
  else if (it.kind === 'p' && pack?.id === it.pack) body = <PackView key={planKey(it)} pack={pack} q={it.n} nav={nav} />
  else if (section && it.kind === 'v') body = <VoteView key={`v-${section.id}-${it.n}`} section={section} q={it.n} nav={nav} />
  else if (section && it.kind === 't') {
    const task = tasksOf(section)[it.n - 1]
    body = <TaskView key={task.id} section={section} task={task} check={checkOn} nav={nav} />
  }
  return (
    <>
      {(skipped.length > 0 || capped || needPack.length > 0) && (
        <div className="lesson-plannote" data-testid="plan-note">
          {skipped.length > 0 && <>Skipped, not found: {skipped.join(', ')}. </>}
          {needPack.length > 0 && <>Skipped: {needPackText(needPack, pack)} </>}
          {capped && <>Only the first {PLAN_MAX} items are used.</>}
        </div>
      )}
      {body}
    </>
  )
}

type SourceId = 'p' | 'kaiyo' | 'shop' | 'tasks' | 'x'

interface PlanRow {
  source: SourceId
  item: PlanItem
  key: string
  /** what the row is about, at its right (topic, kind, level) */
  tag: string
  level?: Level
  /** vote questions only; a pack question without one counts as medium (`untagged`) */
  length?: QuestionLength
  untagged?: boolean
  /** the heading it is listed under inside its source; none: listed straight under the source (slides) */
  section?: string
  star?: boolean
  text: string
  /** what the id column shows when the key is too long for it (a pack question: its own id) */
  label?: string
}

const plain = (s: string, max = 120) => {
  const t = s.replace(/`/g, '').replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}

/** The contents of the plan builder: the sources (datasets, the open pack, tasks, slides), each with its sections. */
const SOURCES: { id: Exclude<SourceId, 'p'>; title: string; note: string }[] = [
  { id: 'kaiyo', title: 'Kaiyo Trading', note: 'warm-up questions (w: four options, click one to run it) and votes on code (v: four whole queries, all run after Reveal)' },
  { id: 'shop', title: 'Demo shop', note: 'questions on the small demo shop (customers, orders): no business terms needed; fill the gaps (f): phones choose or type the missing words; fix the query (x): phones repair a broken query' },
  { id: 'tasks', title: 'Write code', note: 'practice tasks on Kaiyo Trading: the room writes the query, Check compares it' },
  { id: 'x', title: 'Slides', note: 'the schema and the results of the votes: put them where you want them' },
]
/** the datasets "Build a quiz" can use when no pack is open */
const QUIZ_DATASETS = [
  { id: 'kaiyo', title: 'Kaiyo Trading' },
  { id: 'shop', title: 'Demo shop' },
] as const

const ROWS: PlanRow[] = [
  ...WARMUP.map((q, i): PlanRow => ({ item: { kind: 'w', n: i + 1 }, source: 'kaiyo', key: `w${i + 1}`, tag: `Warm-up · ${q.topic}`, level: q.level, length: lengthOf(q), section: q.section ?? 'Other', text: plain(q.question) })),
  ...Object.entries(VOTES).flatMap(([setId, qs]) => {
    const s = SECTIONS.find((x) => x.id === setId)!
    return qs.map((q, i): PlanRow => ({ item: { kind: 'v', set: setId, n: i + 1 }, source: 'kaiyo', key: planKey({ kind: 'v', set: setId, n: i + 1 }), tag: `Vote on code · ${s.n}. ${s.title}`, length: lengthOf(q), section: q.section ?? 'Other', text: plain(q.question) }))
  }),
  ...SHOP_VOTES.map((q, i): PlanRow => ({ item: { kind: 'd', n: i + 1 }, source: 'shop', key: `d${i + 1}`, tag: q.topic, level: q.level, length: lengthOf(q), section: q.section ?? 'Other', text: plain(q.question) })),
  ...FILL_QUESTIONS.map((q, i): PlanRow => ({ item: { kind: 'f', n: i + 1 }, source: 'shop', key: `f${i + 1}`, tag: `Fill the gaps · ${q.topic}`, level: q.level, section: 'Fill the gaps', text: plain(q.question) })),
  ...FIX_QUESTIONS.map((q, i): PlanRow => ({ item: { kind: 'x', n: i + 1 }, source: 'shop', key: q.id, tag: `Fix the query · ${q.topic}`, section: 'Fix the query', text: plain(q.question) })),
  ...lessonSections(SECTIONS).flatMap((s) =>
    tasksOf(s).map((t, i): PlanRow => ({ item: { kind: 't', set: s.id, n: i + 1 }, source: 'tasks', key: planKey({ kind: 't', set: s.id, n: i + 1 }), tag: 'Write code', section: `${s.n}. ${s.title}`, text: plain(t.question) })),
  ),
  { item: { kind: 's' }, source: 'x', key: 's', tag: 'Slide', text: 'The tables the plan uses, with keys and links' },
  { item: { kind: 'r' }, source: 'x', key: 'r', tag: 'Slide', text: 'Results of every vote in the plan: votes and share right' },
]

/** A row "Build a quiz" may tick: a vote question (it has a length). */
const isQuizRow = (r: PlanRow): boolean => r.length !== undefined
const quizCandidate = (r: PlanRow): QuizCandidate => ({ key: r.key, length: r.untagged ? undefined : r.length, section: r.section ?? '', star: r.star })

/** The ready lessons on Lab's own data (names in PLAN_PRESETS): what each covers and what the phones do. */
const READY_LESSONS = [
  { id: 'shop', title: 'Demo shop', covers: 'SELECT, JOIN and GROUP BY on a small shop (customers, orders, products), for a class that knows no business terms.', phones: 'Phones vote A–D, fill in the gaps and drag the pieces.' },
  { id: 'basics', title: 'Basics', covers: 'The first SQL Server lesson: SELECT, WHERE, ORDER BY, TOP and GROUP BY.', phones: 'Phones vote A–D and fill in the gaps.' },
  { id: 'basics-join', title: 'Basics + join', covers: 'The basics lesson, then the join (INNER and LEFT).', phones: 'Phones vote A–D and fill in the gaps.' },
  { id: 'intro', title: 'Kaiyo Trading', covers: 'A first lesson on the Kaiyo tables: WHERE or HAVING, joins, ON or WHERE in a LEFT JOIN, one query to write.', phones: 'Phones vote A–D; the query to write is on the projector.' },
] as const

/** About how long a plan runs, in minutes: each vote by its length plus Reveal, a fill about 105 s, a task about 2 min, a slide 30 s. */
export function planMinutes(items: readonly PlanItem[]): number {
  let sec = 0
  for (const it of items) {
    if (it.kind === 'w') sec += LENGTH_SECONDS[lengthOf(WARMUP[it.n - 1] ?? {})] + REVEAL_SECONDS
    else if (it.kind === 'v') sec += LENGTH_SECONDS[lengthOf(VOTES[it.set]?.[it.n - 1] ?? {})] + REVEAL_SECONDS
    else if (it.kind === 'd') sec += LENGTH_SECONDS[lengthOf(SHOP_VOTES[it.n - 1] ?? {})] + REVEAL_SECONDS
    else if (it.kind === 'f') sec += 90 + REVEAL_SECONDS
    else if (it.kind === 'x') sec += 180 + REVEAL_SECONDS
    else if (it.kind === 't') sec += 120
    else if (it.kind === 'p') sec += LENGTH_SECONDS[lengthOf(currentPack()?.id === it.pack ? (currentPack()?.questions[it.n - 1] ?? {}) : {})] + REVEAL_SECONDS
    else sec += 30
  }
  return Math.max(1, Math.round(sec / 60))
}

/** Path 1 of the start page: a card per ready lesson; one click opens its plan. */
function ReadyLessons({ onOpen }: { onOpen: (items: PlanItem[]) => void }) {
  return (
    <section className="lesson-path" data-testid="path-ready">
      <h3>Ready lessons on Lab's own data</h3>
      <p className="lesson-muted">Nothing to load. One click opens the plan; Exit lesson comes back here to change it.</p>
      <div className="lesson-ready">
        {READY_LESSONS.map((l) => {
          const items = planFromHash(`#lesson=sql&plan=${l.id}`, CATALOG)?.items ?? []
          return (
            <button key={l.id} className="lesson-readycard" onClick={() => onOpen(items)} data-testid={`ready-${l.id}`}>
              <b>{l.title}</b>
              <span>{l.covers}</span>
              <span className="lesson-muted">{l.phones}</span>
              <span className="lesson-muted">
                {items.length} steps · about {planMinutes(items)} min
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** The items of the plan Exit lesson just left, for the builder it goes back to (read once, then forgotten). */
let planBackToBuilder: PlanItem[] | null = null

/** `#lesson=sql`: the teacher ticks warm-up questions, votes and tasks, and gets a link that runs them in order. */
function PlanBuilder({ note, onOpen }: { note: string | null; onOpen: (items: PlanItem[]) => void }) {
  const pack = usePack((s) => s.pack)
  const [sel, setSel] = useState<PlanItem[]>(() => {
    // back from a running plan (Exit lesson): its items stay ticked, as the teacher left them (pack steps of another pack dropped)
    const back = planBackToBuilder
    planBackToBuilder = null
    if (back) return back.filter((x) => x.kind !== 'p' || (x.pack === pack?.id && x.n <= pack.questions.length))
    return pack ? starred(pack, []) : []
  })
  const [level, setLevel] = useState<'' | Level>('')
  const [length, setLength] = useState<'' | QuestionLength>('')
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set())
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  // the plan a Build replaced, for Undo (this visit only)
  const [replaced, setReplaced] = useState<{ prev: PlanItem[]; text: string } | null>(null)
  const linkRef = useRef<HTMLInputElement>(null)
  // the pack's ★ questions are ticked when it opens; a pack that is closed or replaced takes its ticks with it
  const packSeen = useRef(pack)
  useEffect(() => {
    if (packSeen.current === pack) return
    packSeen.current = pack
    setCopied('')
    setReplaced(null)
    // a pack opened over a plan of another source does not mix into it: the page says so (see `foreign`), Build or Clear decides
    setSel((s) => (pack ? (foreignSources(s, new Set([`p:${pack.id}`])).length ? s.filter((x) => x.kind !== 'p' || (x.pack === pack.id && x.n <= pack.questions.length)) : starred(pack, s)) : s.filter((x) => x.kind !== 'p')))
  }, [pack])
  const ordered = useMemo(() => packInFileOrder(sel, (x) => (x.kind === 'p' ? x.n : null)), [sel])
  const keys = ordered.map(planKey)
  const link = sel.length ? location.origin + location.pathname + location.search + planHash('', ordered) : ''
  const full = sel.length >= PLAN_MAX

  const packRows = useMemo(
    () =>
      pack
        ? pack.questions.map((q, i): PlanRow => ({
            item: { kind: 'p', pack: pack.id, n: i + 1 },
            source: 'p',
            key: packItemKey(pack.id, i + 1),
            label: q.id,
            tag: q.topic,
            level: q.level,
            length: lengthOf(q),
            untagged: !q.length,
            section: q.section || q.topic || 'Questions',
            star: q.star,
            text: `${q.star ? '★ ' : ''}${plain(q.question)}`,
          }))
        : [],
    [pack],
  )
  const packUntagged = !!pack && pack.questions.every((q) => !q.length)
  const sources = useMemo(() => [...(pack ? [{ id: 'p' as const, title: pack.title, note: 'the questions of the pack file open on this device: ★ ones are ticked when it opens' }] : []), ...SOURCES], [pack])
  const all = useMemo(() => [...packRows, ...ROWS], [packRows])
  const shown = useMemo(() => all.filter((r) => (!level || r.level === level) && (!length || r.length === length)), [all, level, length])
  const toggle = (row: PlanRow) => {
    setCopied('')
    setReplaced(null)
    setSel((s) => (s.some((x) => planKey(x) === row.key) ? s.filter((x) => planKey(x) !== row.key) : s.length >= PLAN_MAX ? s : row.item.kind === 'r' ? [...s, row.item] : addBeforeResults(s, [row.item])))
  }
  const setAllPack = (on: boolean) => {
    setCopied('')
    setReplaced(null)
    setSel((s) => {
      const rest = s.filter((x) => x.kind !== 'p')
      if (!on) return rest
      const kept = s.filter((x) => x.kind === 'p')
      const add = packRows.map((r) => r.item).filter((it) => !kept.some((x) => planKey(x) === planKey(it)))
      return addBeforeResults(s, add.slice(0, Math.max(0, PLAN_MAX - s.length)))
    })
  }
  const foreign = pack ? foreignSources(sel, new Set([`p:${pack.id}`])) : []
  const quizBox = (
    <QuizBox
      pack={pack}
      rows={all}
      sel={sel}
      untagged={packUntagged}
      replaced={replaced}
      onUndo={() => {
        if (!replaced) return
        setCopied('')
        setSel(replaced.prev)
        setReplaced(null)
      }}
      onBuild={(picked) => {
        setCopied('')
        const built = all.filter((r) => picked.includes(r.key)).map((r) => r.item)
        const others = foreignSources(sel, new Set(built.map((x) => sourceOf(x) ?? '')))
        setSel(buildWhole(sel, built, PLAN_MAX))
        setReplaced(others.length ? { prev: sel, text: `Replaced ${lessonsText(others, pack).replace(/ lessons?$/, '')} plan (${sel.length} item${sel.length === 1 ? '' : 's'}).` } : null)
      }}
    />
  )
  const packHelp = (
    <p className="lesson-muted" data-testid="path-pack-help">
      For a lecturer's dataset (for example a course case study): load the <span className="mono">*.lesson-pack.json</span> file, then build a quiz for the minutes you have. With a pack, phones answer A–D only (no fill or drag).
    </p>
  )
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied('ok')
    } catch {
      linkRef.current?.select() // no clipboard here (an insecure page, a locked-down browser): the link is selected to copy by hand
      setCopied('fail')
    }
  }
  const packTicked = sel.filter((x) => x.kind === 'p').length
  const flip = (id: string) =>
    setClosed((c) => {
      const n = new Set(c)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const everyFold = sources.flatMap((s) => [s.id, ...new Set(all.filter((r) => r.source === s.id && r.section).map((r) => `${s.id}/${r.section}`))])

  return (
    <div className="lesson-plan" data-testid="plan-builder" data-pack-drop="">
      <div className="lesson-planhead">
        <h2>Lesson plan</h2>
        <p className="lesson-muted">Two ways to start: your own questions from a pack file, or a ready lesson on Lab's own data.</p>
      </div>
      {note && <p className="lesson-plannote" data-testid="plan-builder-note">{note}</p>}
      {/* the pack path first and wide, the ready lessons beside it (below it on a narrow screen): lesson.css */}
      <div className={`lesson-start${pack ? '' : ' lesson-start-empty'}`}>
      <div className="lesson-startmain">
      <section className="lesson-path lesson-packpath" data-testid="path-pack">
        <h3>Your own questions from a pack file</h3>
        {!pack && packHelp}
        <PackBox />
        {pack && foreign.length > 0 && (
          <div className="lesson-plannote" role="status" data-testid="pack-foreign">
            Your plan still has {lessonsText(foreign, pack)}. Build a quiz from this pack, or{' '}
            <button className="btn btn-ghost" onClick={() => { setReplaced(null); setSel([]) }} data-testid="pack-foreign-clear">
              Clear the plan
            </button>
            .
          </div>
        )}
        {pack && quizBox}
        {/* with a pack open the two notes go under the controls, so Load tables, Build and Start fit a laptop screen */}
        {pack && packHelp}
        <p className="lesson-muted lesson-packpriv">
          A pack's questions stay out of Lab's open code and off any server: phones get only the step and send back a letter. Anyone who has the file or the pack link can read the questions and their answers.
        </p>
      </section>
      <div className="lesson-planbox" data-testid="plan-box">
        <div className="lesson-planline">
          <h3>Your plan</h3>
          {sel.length > 0 && <div data-testid="plan-source"><b>{planLine(ordered, pack, planMinutes)}</b></div>}
          <b data-testid="plan-count">
            {sel.length} of {PLAN_MAX} items
          </b>
        </div>
        <div className="mono lesson-plankeys">{keys.join(', ') || 'nothing yet'}</div>
        <div className="lesson-planlink">
          <input ref={linkRef} readOnly value={link} placeholder="The link appears when you tick an item" aria-label="Plan link" data-testid="plan-link" onFocus={(e) => e.target.select()} />
          <button className="btn" disabled={!sel.length} onClick={() => void copy()} data-testid="plan-copy">
            <Copy size={14} /> {copied === 'ok' ? 'Copied' : 'Copy link'}
          </button>
          <button className="btn btn-primary" disabled={!sel.length} onClick={() => onOpen(ordered)} data-testid="plan-open">
            <ListChecks size={14} /> Start
          </button>
          <button className="btn btn-ghost" disabled={!sel.length} onClick={() => { setReplaced(null); setSel([]) }}>
            Clear
          </button>
        </div>
        {copied === 'fail' && <div className="lesson-muted">Could not copy automatically: the link is selected, press Ctrl+C.</div>}
        {full && <div className="lesson-muted">That is the most a plan holds ({PLAN_MAX}). Untick an item to add another.</div>}
        {packTicked > 0 && <div className="lesson-muted">The pack's questions are not in the link: open the same pack file on the computer that runs the lesson.</div>}
      </div>
      </div>
      <ReadyLessons onOpen={onOpen} />
      </div>
      <section className="lesson-pickself" data-testid="path-pick">
      <h3>Pick questions yourself</h3>
      <p className="lesson-muted">Tick what to use, in the order you want it, or build a quiz from Lab's questions. The link opens the items one after another, with Back and Next.</p>
      {!pack && quizBox}
      {/* the plan box stays at the top of the page; this line keeps the count and Start in view while ticking further down */}
      {sel.length > 0 && (
        <div className="lesson-planmini" data-testid="plan-mini">
          <b>
            Your plan: {sel.length} of {PLAN_MAX} items
          </b>
          <button className="btn btn-primary" onClick={() => onOpen(ordered)} data-testid="plan-mini-open">
            <ListChecks size={14} /> Start
          </button>
        </div>
      )}
      <div className="lesson-filters">
        <label>
          Level{' '}
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} data-testid="plan-level">
            <option value="">Any</option>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Length{' '}
          <select value={length} onChange={(e) => setLength(e.target.value as typeof length)} data-testid="plan-length">
            <option value="">Any</option>
            {LENGTHS.map((l) => (
              <option key={l} value={l}>
                {LENGTH_LABEL[l]} ≈{LENGTH_SECONDS[l]} s
              </option>
            ))}
          </select>
        </label>
        <span className="lesson-filterbtns">
          <button className="btn btn-ghost" onClick={() => setClosed(new Set(everyFold))} data-testid="toc-collapse-all">
            Collapse all
          </button>
          <button className="btn btn-ghost" onClick={() => setClosed(new Set())} data-testid="toc-expand-all">
            Expand all
          </button>
        </span>
      </div>
      {sources.map((src) => {
        const rows = shown.filter((r) => r.source === src.id)
        if (rows.length === 0) return null
        const open = !closed.has(src.id)
        const ticked = rows.filter((r) => keys.includes(r.key)).length
        const sections = [...new Set(rows.map((r) => r.section))]
        return (
          <section key={src.id} className="lesson-planlist" data-testid={`plan-source-${src.id}`}>
            <h3>
              <button className="lesson-toc" aria-expanded={open} onClick={() => flip(src.id)} data-testid={`toc-${src.id}`}>
                <span className="lesson-tocarrow">{open ? '▾' : '▸'}</span> {src.id === 'p' ? `From ${src.title}` : src.title}{' '}
                <span className="lesson-muted" data-testid={`toc-count-${src.id}`}>
                  ({rows.length}
                  {ticked ? `, ${ticked} ticked` : ''})
                </span>
              </button>{' '}
              <span className="lesson-muted lesson-tocnote">{src.note}</span>
            </h3>
            {open && src.id === 'p' && (
              <div className="lesson-packpick">
                <span data-testid="pack-ticked">
                  {packTicked} of {packRows.length} ticked
                </span>
                <button className="btn btn-ghost" onClick={() => setAllPack(true)} disabled={full} data-testid="pack-all">
                  Select all
                </button>
                <button className="btn btn-ghost" onClick={() => setAllPack(false)} disabled={!packTicked} data-testid="pack-none">
                  None
                </button>
                {packTicked === 0 && <span className="lesson-muted">No question of the pack is ticked.</span>}
                {packUntagged && (
                  <span className="lesson-muted" data-testid="pack-untagged">
                    This pack has no length tags: every question counts as medium (≈45 s).
                  </span>
                )}
              </div>
            )}
            {open &&
              sections.map((sec) => {
                const secRows = rows.filter((r) => r.section === sec)
                if (sec === undefined) return <PlanRows key="-" rows={secRows} keys={keys} full={full} toggle={toggle} />
                const id = `${src.id}/${sec}`
                const secOpen = !closed.has(id)
                const secTicked = secRows.filter((r) => keys.includes(r.key)).length
                return (
                  <div key={id} className="lesson-plansec" data-testid={`toc-section-${src.id}-${slug(sec)}`}>
                    <button className="lesson-toc lesson-tocsec" aria-expanded={secOpen} onClick={() => flip(id)}>
                      <span className="lesson-tocarrow">{secOpen ? '▾' : '▸'}</span> {sec}{' '}
                      <span className="lesson-muted">
                        ({secRows.length}
                        {secTicked ? `, ${secTicked} ticked` : ''})
                      </span>
                    </button>
                    {secOpen && <PlanRows rows={secRows} keys={keys} full={full} toggle={toggle} />}
                  </div>
                )
              })}
          </section>
        )
      })}
      {shown.length === 0 && <p className="lesson-muted">Nothing matches these filters.</p>}
      </section>
    </div>
  )
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function PlanRows({ rows, keys, full, toggle }: { rows: PlanRow[]; keys: string[]; full: boolean; toggle: (r: PlanRow) => void }) {
  return (
    <>
      {rows.map((r) => {
        const at = keys.indexOf(r.key)
        return (
          <label key={r.key} className={`lesson-planrow${at >= 0 ? ' on' : ''}`}>
            <input type="checkbox" checked={at >= 0} disabled={at < 0 && full} onChange={() => toggle(r)} data-testid={`plan-pick-${r.key}`} />
            <span className="mono lesson-planid" title={r.key}>
              {r.label ?? r.key}
            </span>
            <span className="lesson-plantext">{r.text}</span>
            <span className="lesson-muted lesson-plantag">{[r.tag, r.level].filter(Boolean).join(' · ')}</span>
            {r.length ? (
              <span className={`lesson-lenchip len-${r.length}${r.untagged ? ' untagged' : ''}`} title={r.untagged ? 'No length tag: counted as medium' : `About ${LENGTH_SECONDS[r.length]} s to read and answer, plus Reveal`} data-testid={`plan-len-${r.key}`}>
                {LENGTH_LABEL[r.length]}
              </span>
            ) : (
              <span />
            )}
            {at >= 0 ? <span className="lesson-planat">{at + 1}</span> : <span />}
          </label>
        )
      })}
    </>
  )
}

/**
 * "Build a quiz": minutes and a mix of quick, medium and long questions tick questions of one source (the open pack, else the
 * dataset chosen here) in place of that source's ticked questions; Shuffle picks another set. The teacher can untick or tick after.
 */
function QuizBox({ pack, rows, sel, untagged, replaced, onUndo, onBuild }: { pack: LessonPack | null; rows: PlanRow[]; sel: PlanItem[]; untagged: boolean; replaced: { text: string } | null; onUndo: () => void; onBuild: (picked: string[]) => void }) {
  const [dataset, setDataset] = useState<'kaiyo' | 'shop'>('kaiyo')
  const [minutesText_, setMinutesText] = useState(String(QUIZ_DEFAULT_MINUTES))
  const [preset, setPreset] = useState<MixPreset | 'custom'>('balanced')
  const [custom, setCustom] = useState(['40', '40', '20'])
  const [seed, setSeed] = useState(1)
  const [notes, setNotes] = useState<string[] | null>(null)
  const source: SourceId = pack ? 'p' : dataset
  useEffect(() => setNotes(null), [source, pack])
  const pool = useMemo(() => rows.filter((r) => r.source === source && isQuizRow(r)), [rows, source])
  const minutes = minutesText_.trim() === '' ? NaN : Number(minutesText_)
  const minutesErr = minutesProblem(minutes)
  const mix: Mix = preset === 'custom' ? (custom.map((c) => (c.trim() === '' ? NaN : Number(c))) as unknown as Mix) : MIX_PRESETS[preset].mix
  const mixErr = preset === 'custom' ? mixProblem(mix) : null
  const sourceTitle = pack ? pack.title : QUIZ_DATASETS.find((d) => d.id === dataset)!.title
  const blocked = pool.length === 0 ? `${sourceTitle} has no questions to build a quiz from.` : null
  const selKeys = sel.map(planKey)
  const tickedHere = pool.filter((r) => selKeys.includes(r.key))
  const build = (s: number) => {
    if (blocked || minutesErr || mixErr) return
    // the plan is rebuilt whole: the schema slide and Results take two of the places
    const r = buildQuiz(pool.map(quizCandidate), { minutes, mix, seed: s, max: PLAN_MAX - 2 })
    if (r.keys.length === 0) return void setNotes([...r.notes, 'No question fits that time and mix, so the plan is unchanged.'])
    onBuild(r.keys)
    setNotes(r.notes)
  }

  return (
    <div className="lesson-quiz" data-testid="quiz-box">
      <div className="lesson-quizrow">
        <b>Build a quiz</b>
        {pack ? (
          <span className="lesson-muted" data-testid="quiz-source">
            from the pack {pack.title}
          </span>
        ) : (
          <label>
            from{' '}
            <select value={dataset} onChange={(e) => setDataset(e.target.value as typeof dataset)} data-testid="quiz-dataset">
              {QUIZ_DATASETS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          for{' '}
          <input className="lesson-quiznum" type="number" min={QUIZ_MIN_MINUTES} max={QUIZ_MAX_MINUTES} step={1} value={minutesText_} onChange={(e) => setMinutesText(e.target.value)} aria-invalid={!!minutesErr} data-testid="quiz-minutes" /> minutes
        </label>
        <label>
          Mix{' '}
          <select value={preset} onChange={(e) => setPreset(e.target.value as typeof preset)} data-testid="quiz-mix">
            {(Object.keys(MIX_PRESETS) as MixPreset[]).map((k) => (
              <option key={k} value={k}>
                {MIX_PRESETS[k].label} ({MIX_PRESETS[k].mix.join(' / ')})
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
        </label>
        {preset === 'custom' && (
          <span className="lesson-quizcustom">
            {LENGTHS.map((l, i) => (
              <label key={l}>
                {LENGTH_LABEL[l]}{' '}
                <input
                  className="lesson-quiznum"
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={custom[i]}
                  onChange={(e) => setCustom((c) => c.map((x, j) => (j === i ? e.target.value : x)))}
                  aria-invalid={!!mixErr}
                  data-testid={`quiz-custom-${l}`}
                />
                %
              </label>
            ))}
          </span>
        )}
        <button className="btn btn-primary" disabled={!!(blocked || minutesErr || mixErr)} title={blocked ?? minutesErr ?? mixErr ?? undefined} onClick={() => build(seed)} data-testid="quiz-build">
          Build
        </button>
        <button
          className="btn btn-ghost"
          disabled={!!(blocked || minutesErr || mixErr) || notes === null}
          onClick={() => {
            const s = newSeed()
            setSeed(s)
            build(s)
          }}
          data-testid="quiz-shuffle"
        >
          <RefreshCw size={14} /> Shuffle
        </button>
      </div>
      {(blocked || minutesErr || mixErr) && (
        <div className="lesson-quizerr" role="alert" data-testid="quiz-error">
          {blocked ?? minutesErr ?? mixErr}
        </div>
      )}
      {replaced && (
        <div className="lesson-plannote" role="status" data-testid="quiz-replaced">
          {replaced.text}{' '}
          <button className="btn btn-ghost" onClick={onUndo} data-testid="quiz-undo">
            Undo
          </button>
        </div>
      )}
      {(notes !== null || tickedHere.length > 0) && (
        <div data-testid="quiz-summary">
          {quizSummary(tickedHere.map((r) => (r.untagged ? undefined : r.length)))}
          <span className="lesson-muted"> ticked from {sourceTitle}</span>
        </div>
      )}
      {notes && notes.length > 0 && (
        <ul className="lesson-quiznotes" data-testid="quiz-notes">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {untagged && <div className="lesson-muted">This pack has no length tags: every question counts as medium (≈45 s).</div>}
      <div className="lesson-muted lesson-quizhelp">
        Quick ≈{LENGTH_SECONDS.short} s, medium ≈{LENGTH_SECONDS.medium} s, long ≈{LENGTH_SECONDS.long} s, each plus {REVEAL_SECONDS} s for Reveal. Build makes the whole plan from {sourceTitle}: the tables, the questions, Results; ★ first, sections spread. Questions from another source are replaced.
      </div>
    </div>
  )
}

/**
 * The plan with the pack's ★ questions added (in file order, within PLAN_MAX), and no question of another pack. A pack opens with the
 * model slide ("The tables") first and Results last ticked, so a class starts on the tables and ends on its votes; untick to leave out.
 */
function starred(pack: LessonPack, sel: readonly PlanItem[]): PlanItem[] {
  const rest = withPackSlides(
    sel.filter((x) => x.kind !== 'p' || (x.pack === pack.id && x.n <= pack.questions.length)),
    { kind: 's' } as PlanItem,
    { kind: 'r' } as PlanItem,
    PLAN_MAX,
  )
  const add = pack.questions.flatMap((q, i): PlanItem[] => (q.star && !rest.some((x) => x.kind === 'p' && x.n === i + 1) ? [{ kind: 'p', pack: pack.id, n: i + 1 }] : []))
  return addBeforeResults(rest, add.slice(0, Math.max(0, PLAN_MAX - rest.length)))
}

// ------------------------------------------------------------------ the question pack box of the plan builder

/** Reads a dropped or picked file as a pack (size first, then the text). */
async function openPackFile(file: File) {
  const big = fileTooLarge(file.size)
  if (big) return void usePack.setState({ errors: [big], note: null })
  let text: string
  try {
    text = await file.text()
  } catch {
    return void usePack.setState({ errors: ['This file could not be read.'], note: null })
  }
  openPack(text, (old, next) => confirm(`Close "${old.title}" and open "${next.title}"? One pack at a time.`))
}

/**
 * "Open question pack…" (and a file dropped anywhere on the builder), what is open, Copy pack link and Close pack, the errors of a file
 * that did not open, and the check of every option that has a query (a warning: the teacher may still use the pack).
 */
function PackBox() {
  const { pack, errors, note, memoryOnly, problems, checking } = usePack()
  const fileRef = useRef<HTMLInputElement>(null)
  const [linkState, setLinkState] = useState<null | { text: string } | { tooLong: number } | 'copied' | 'fail'>(null)
  const ready = useLab((s) => s.engine.status === 'ready')
  const tablesThere = usePackTables(pack)
  const [over, setOver] = useState(false)

  // check on open: every option that has a query runs once the engine is up and the tables are there; tables that go and come back
  // (dropped, then the setup or a course script run again) drop the old result and check once more
  const hadTables = useRef(tablesThere)
  useEffect(() => {
    const came = tablesThere && !hadTables.current
    hadTables.current = tablesThere
    if (came && pack && problems !== null) usePack.setState({ problems: null })
  }, [tablesThere, pack, problems])
  useEffect(() => {
    if (!pack || !ready || !tablesThere || problems !== null || checking !== null) return
    void checkPack(pack)
  }, [pack, ready, tablesThere, problems, checking])
  useEffect(() => setLinkState(null), [pack])

  const copyLink = async () => {
    if (!pack) return
    const url = location.origin + location.pathname + location.search + '#lesson=sql&pack=' + (await encodePack(packLinkText(pack)))
    if (url.length > PACK_LINK_MAX) return setLinkState({ tooLong: url.length })
    try {
      await navigator.clipboard.writeText(url)
      setLinkState('copied')
    } catch {
      setLinkState({ text: url })
    }
  }
  const pick = (files: FileList | null) => {
    const f = files?.[0]
    if (f) void openPackFile(f)
  }

  return (
    <div
      className={`lesson-pack${over ? ' over' : ''}${pack ? '' : ' empty'}`}
      data-testid="pack-box"
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes('Files')) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        pick(e.dataTransfer.files)
      }}
    >
      <input ref={fileRef} type="file" accept=".json,application/json" hidden data-testid="pack-file" onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      {!pack ? (
        <div className="lesson-packrow">
          <b>Your own questions</b>
          <button className="btn btn-primary" onClick={() => fileRef.current?.click()} data-testid="pack-open">
            <FolderOpen size={14} /> Open question pack…
          </button>
          <span className="lesson-muted">or drop a .lesson-pack.json file here.</span>
        </div>
      ) : (
        <div className="lesson-packrow" data-testid="pack-open-now">
          <b>
            Pack: <span data-testid="pack-title">{pack.title}</span>
          </b>
          <span className="lesson-muted lesson-packmeta">
            {pack.questions.length} question{pack.questions.length === 1 ? '' : 's'}
            {pack.author ? ` · ${pack.author}` : ''}
            {pack.schema ? ` · tables in ${pack.schema}` : ''}
          </span>
          <button className="btn btn-ghost" onClick={() => void copyLink()} data-testid="pack-copy">
            <Copy size={14} /> {linkState === 'copied' ? 'Copied' : 'Copy pack link'}
          </button>
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()} data-testid="pack-open">
            <FolderOpen size={14} /> Open another…
          </button>
          <button className="btn btn-ghost" onClick={() => closePack()} data-testid="pack-close">
            <X size={14} /> Close pack
          </button>
        </div>
      )}
      {note && <p className="lesson-muted" role="status" data-testid="pack-note">{note}</p>}
      {errors && (
        <div className="lesson-packerr" role="alert" data-testid="pack-errors">
          <b>This pack did not open:</b>
          <ul>
            {errors.slice(0, 20).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
            {errors.length > 20 && <li>…and {errors.length - 20} more.</li>}
          </ul>
        </div>
      )}
      {pack && memoryOnly && <p className="lesson-muted" role="status" data-testid="pack-memory">This browser does not keep data: the pack will be gone after a reload.</p>}
      {pack && pack.unused.length > 0 && <p className="lesson-muted" data-testid="pack-unused">Not used: {pack.unused.join('; ')}.</p>}
      {pack && <PackTablesNote pack={pack} />}
      {pack && tablesThere && checking && (
        <p className="lesson-muted" role="status" data-testid="pack-checking">
          <Loader2 size={14} className="animate-spin inline" /> {checking}
        </p>
      )}
      {pack && tablesThere && problems && problems.length === 0 && <p className="lesson-muted" data-testid="pack-check">Checked: every option with a query runs as the pack says.</p>}
      {pack && tablesThere && problems && problems.length > 0 && (
        <div className="lesson-packerr warn" role="status" data-testid="pack-check">
          <b>The check found {problems.length} problem{problems.length === 1 ? '' : 's'}</b> (the pack can still be used):
          <ul>
            {problems.slice(0, 20).map((p, i) => (
              <li key={i}>{p}</li>
            ))}
            {problems.length > 20 && <li>…and {problems.length - 20} more.</li>}
          </ul>
        </div>
      )}
      {linkState && typeof linkState === 'object' && 'tooLong' in linkState && (
        <p className="lesson-muted" role="status" data-testid="pack-link-long">
          The link would be {linkState.tooLong.toLocaleString('en-US')} characters long (most places cut links past {PACK_LINK_MAX.toLocaleString('en-US')}): send the pack file instead.
        </p>
      )}
      {linkState && typeof linkState === 'object' && 'text' in linkState && <input readOnly className="lesson-packlink" value={linkState.text} aria-label="Pack link" onFocus={(e) => e.target.select()} autoFocus />}
    </div>
  )
}

/**
 * The check on open: every option with a query runs on the pack's tables. The right one must answer; a wrong one must fail or give
 * other rows (not checked for a right option that changes rows, nor for an option only SQL Server refuses). Problems are a warning.
 */
async function checkPack(pack: LessonPack) {
  const still = () => usePack.getState().pack === pack
  const problems: string[] = []
  const n = pack.questions.length
  for (const [i, q] of pack.questions.entries()) {
    if (!still()) return
    usePack.setState({ checking: `Checking question ${i + 1} of ${n}…` })
    const name = `Question ${i + 1} (${q.id})`
    const run = async (o: (typeof q.options)[number]) => resultRows((await runOption({ sql: o.sql, dialect: q.dialect, schema: pack.schema }, 'lesson-pack-check', () => !still())).table)
    const right = q.options[q.right]
    const answer = q.answerSql ? answerQuery(q) : null
    if (q.answerSql && !right.sql) {
      if (!answer && !answerIsError(right)) problems.push(`${name}: "answerSql" should be one SELECT, INSERT, UPDATE or DELETE statement.`)
      else if (answer)
        try {
          await runOption({ ...answer, dialect: q.dialect, schema: pack.schema }, 'lesson-pack-check', () => !still())
        } catch (e) {
          problems.push(`${name}: "answerSql" fails: ${errorLine(e instanceof Error ? e.message : String(e))}`)
        }
    }
    let rightRows: ReturnType<typeof resultRows> | null = null
    if (right.sql) {
      try {
        rightRows = await run(right)
      } catch (e) {
        problems.push(`${name}: the right option ${LETTERS[q.right]} fails: ${errorLine(e instanceof Error ? e.message : String(e))}`)
      }
    }
    for (const [j, o] of q.options.entries()) {
      if (j === q.right || !o.sql) continue
      try {
        const rows = await run(o)
        if (rightRows && !isWriteSql(right.sql!) && !o.mssqlOnly && compareResults(rows, rightRows, false).ok) problems.push(`${name}: option ${LETTERS[j]} gives the same rows as the right option ${LETTERS[q.right]}.`)
      } catch {
        /* a wrong option may fail: that is its point */
      }
    }
  }
  if (still()) usePack.setState({ problems, checking: null })
}
