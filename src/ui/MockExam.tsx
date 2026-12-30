// The mock exam page (`#mock=<course>`, beta): the exam list with best scores, one question per screen with a numbered switcher,
// flags, a timer and Submit; the result with a bar per topic, every question explained, and "Retry wrong only"; and a private
// bank opened from a file. The format, the draw and the scoring are src/core/examBank.ts; what is kept is src/core/mockAttempt.ts.
// The attempt lives in sessionStorage (Back, a reload and a copied tab keep it), best scores in localStorage `quaera.mock.<course>`.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, Flag, FolderOpen, Lock, Timer, X } from 'lucide-react'
import {
  bestScore,
  drawPaper,
  examPart,
  examPlayable,
  paperOf,
  partLabel,
  readPrivateBank,
  scorePaper,
  showPoints,
  multiShare,
  type Answer,
  type BankCase,
  type BankExam,
  type BankOption,
  type BankQuestion,
  type BankTopic,
  type ExamBank,
  type Paper,
} from '../core/examBank'
import { withBpmExams } from '../core/bpmExam'
import { DG_CHAPTER_NAMES, DG_FORMATS, DG_PART_NAMES, DG_SCALE, DG_SHARES, dgBreakdown, dgExam, dgSize, type DgPart, type DgScore } from '../core/dgExam'
import { reviewLinks, reviewTopics, type ReviewTopic } from '../core/mockReview'
import { attemptKey, bestsKey, clock, parseAttempt, parseBests, remainingMs, unansweredNumbers, withBest, type Attempt, type Best } from '../core/mockAttempt'
import { mockHash, type MockRoute } from '../core/mockLink'
import { courseHash } from '../core/courseLink'
import { CLASS_REVIEW, classSectionOf, isClassExam, partTitleOf, sectionOfExam, sectionPageHash, sectionReviewLinks, withSectionTests } from '../core/sectionTest'
import { classHash } from '../core/classLesson'
import { classOrigin } from './classOrigin'
import { dmLevelNote, presetExam, parsePresetExamId, PRESET_COUNT } from '../core/mockPreset'
import { aiCheckText, DBMS_FORMAT_EXAM, DEFAULT_OPEN, formatTotal, withExamFormat, withOpenCount } from '../core/dbmsExamFormat'
import { slideRefs } from '../core/slideRefs'
import { MockStart } from './MockStart'
import { SectionTestBar } from './SectionTestBar'
import { useLab } from './store'
import { safeStore } from '../core/voteStorage'
import { MISTAKES_HASH, mockKey } from '../core/dmMistakes'
import { recordDmMock } from './dmProgressStore'
import { listPrivate, removePrivate, savePrivate, type PrivateBank } from './mockPrivate'
import { QuestionFigure } from './QuestionFigure'
import './mockExam.css'

const local = safeStore(() => localStorage)
const session = safeStore(() => sessionStorage)

const COURSES: { id: string; name: string }[] = [
  { id: 'dbms', name: 'DBMS' },
  { id: 'dm', name: 'Data Mining' },
  { id: 'bpm', name: 'BPM' },
  { id: 'dg', name: 'DG' },
]
const PART_NAMES: Record<string, string> = {
  full: 'Full exams',
  modeling: 'Modeling',
  sql: 'SQL',
  sections: 'Section tests',
  intro: 'Introduction', vis: 'Visualisation', prep: 'Data preparation', assoc: 'Association rules', rfm: 'RFM', clust: 'Clustering', som: 'Self-organising maps', reduct: 'Dimension reduction', crm: 'CRM', superv: 'Supervised learning',
}
const L = (i: number) => 'ABCDE'[i]
/** The timer warns when this much is left. */
const WARN_MS = 10 * 60_000
/** What one open answer can hold: a longer text would not fit what the browser keeps of the attempt. */
const ESSAY_MAX = 12_000
const PUBLIC_KEY = 'public'

interface Loaded {
  pub: ExamBank | null
  priv: PrivateBank[]
  /** why the private banks could not be read (storage blocked), shown once */
  privNote: string | null
}

const bankKey = (privTitle: string | null) => (privTitle ? `private:${privTitle}` : PUBLIC_KEY)
const bankTitleOf = (key: string) => (key === PUBLIC_KEY ? null : key.slice('private:'.length))
/** The exam an id stands for: one of the bank's, or a one-click paper drawn from it (public bank only). */
const examOf = (bank: ExamBank, id: string, seed: number, open?: number): BankExam | null => {
  const e = bank.exams.find((x) => x.id === id)
  return e ? withOpenCount(bank, e, open ?? DEFAULT_OPEN, seed) : (presetExam(bank, id, seed) ?? dgExam(bank, id, seed))
}
const findBank = (l: Loaded | null, key: string): ExamBank | null => (!l ? null : key === PUBLIC_KEY ? l.pub : (l.priv.find((p) => p.title === bankTitleOf(key))?.bank ?? null))

/** `inline code` between backticks, line breaks kept. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/)
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>
}

function QTable({ q }: { q: Pick<BankQuestion, 'table'> }) {
  if (!q.table) return null
  return (
    <div className="mk-tablewrap">
      <table className="mk-table">
        {q.table.caption && <caption>{q.table.caption}</caption>}
        <thead><tr>{q.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {q.table.rows.map((r, i) => (
            <tr key={i}>{r.map((v, j) => (v === null ? <td key={j} className="mk-null">NULL</td> : <td key={j}>{String(v)}</td>))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The case a question is about. On a wide screen it stands beside the question; on a narrow one it is folded above it, and the
 * fold's button stays at the top of the screen while the question is scrolled. `open` is kept by the caller, so it holds from
 * one question of the case to the next.
 */
function CaseBox({ c, open, onToggle }: { c: BankCase; open: boolean; onToggle: () => void }) {
  return (
    <section className="mk-card mk-case" data-testid="mock-case" data-open={open || undefined} aria-label={c.title}>
      <button type="button" className="mk-casebtn" aria-expanded={open} onClick={onToggle} data-testid="mock-case-toggle">
        <b>{c.title}</b>
        <span>{open ? 'Hide the case' : 'Show the case'} <ChevronDown size={14} aria-hidden="true" /></span>
      </button>
      <div className="mk-casebody" data-testid="mock-case-body">
        <h2>{c.title}</h2>
        {c.text.map((t, i) => <p key={i}><Rich text={t} /></p>)}
        {c.table && <QTable q={{ table: c.table }} />}
      </div>
    </section>
  )
}

const caseOf = (bank: ExamBank, q: BankQuestion) => (q.case ? bank.cases?.find((c) => c.id === q.case) : undefined)

function Stem({ q, bank }: { q: BankQuestion; bank: ExamBank }) {
  return (
    <>
      <p className="mk-stem" data-testid="mock-stem"><Rich text={q.stem} /></p>
      {!!q.tables?.length && (
        <ul className="mk-code mk-lines" data-testid="mock-tables">
          {q.tables.map((t) => <li key={t}>{t}</li>)}
        </ul>
      )}
      {q.parts && (
        <ol className="mk-parts" data-testid="mock-parts">
          {q.parts.map((t, i) => <li key={i}><b>{partLabel(i)}</b><span><Rich text={t} /></span></li>)}
        </ol>
      )}
      <QTable q={q} />
      {q.code && <pre className="mk-code">{q.code}</pre>}
      <QuestionFigure q={q} />
      {bank.reference && !q.tables && (q.sql || (q.kind === 'essay' && bank.course === 'dbms')) && (
        <details className="mk-ref" open={q.kind === 'essay' || undefined}>
          <summary>{bank.reference.title}</summary>
          <pre className="mk-code">{bank.reference.text}</pre>
        </details>
      )}
    </>
  )
}

const OptionText = ({ o }: { o: BankOption }) => (o.code ? <pre className="mk-code mk-optcode">{o.text}</pre> : <span className="mk-opttext"><Rich text={o.text} /></span>)

const newSeed = () => 1000 + Math.floor(Math.random() * 9000)
const go = (hash: string) => {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'))
  else location.hash = hash
}
export const closeMock = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** A section test shown inside the practice page instead of on the full-screen mock page: no header of its own (the page's rail stays), Escape and "Back to the tasks" leave, every address is the page's own. */
export interface MockEmbed {
  /** back to the tasks of the section */
  onLeave: () => void
  /** the address of this test's seed (and its retry) inside the page */
  hashOf: (r: { seed: number; retry?: boolean }) => string
}

export default function MockExam({ route, embed }: { route: MockRoute; embed?: MockEmbed }) {
  const course = route.course
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [bests, setBests] = useState<Record<string, Best>>(() => parseBests(local.get(bestsKey(course))))
  const [attempt, setAttemptState] = useState<Attempt | null>(null)
  const attemptRef = useRef<Attempt | null>(null)
  const [missing, setMissing] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [confirming, setConfirming] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [fileNote, setFileNote] = useState<string | null>(null)
  const submitting = useRef(false)
  // an end-of-section test (`exam=sect-<section>`): the same page, with its own strip, and "back" goes to the section
  // (`class-…` is the class page's own test: the same page, "back" goes to the class)
  const forClass = isClassExam(route.exam)
  const sectionId = forClass ? classSectionOf() : sectionOfExam(route.exam)
  const leave = () => (embed ? embed.onLeave() : sectionId ? void (useLab.setState({ practiceBook: 'exam', examClass: forClass }), (location.hash = forClass ? (classOrigin() ?? classHash(1)) : sectionPageHash(sectionId))) : closeMock())
  const testName = forClass ? 'class test' : 'section test'

  const adopt = useCallback((a: Attempt | null) => {
    attemptRef.current = a
    setAttemptState(a)
  }, [])
  const save = useCallback((f: (a: Attempt) => Attempt) => {
    const cur = attemptRef.current
    if (!cur) return
    const next = f(cur)
    attemptRef.current = next
    session.set(attemptKey(next.course), JSON.stringify(next))
    setAttemptState(next)
  }, [])

  // the banks of the course: Lab's own (a separate chunk) and the private ones of this browser
  const reload = useCallback(async () => {
    let pub: ExamBank | null = null
    // Lab's own bank of the course: its files merged, loaded only when this page is open ("coming soon" when there is none)
    pub = await (await import('../data/examBanks')).loadPublicBank(course)
    if (pub && course === 'dbms') pub = withExamFormat(withSectionTests(pub)) // the end-of-section tests are exams of the bank (src/core/sectionTest.ts); the exam format's topics and timer (src/core/dbmsExamFormat.ts)
    if (pub && course === 'bpm') pub = withBpmExams(pub) // its exam format is one constant (src/core/bpmExam.ts)
    let priv: PrivateBank[] = []
    let privNote: string | null = null
    try {
      priv = await listPrivate(course)
    } catch (e) {
      privNote = e instanceof Error ? e.message : 'Private banks could not be read.'
    }
    setLoaded({ pub, priv, privNote })
  }, [course])
  useEffect(() => {
    setLoaded(null)
    setBests(parseBests(local.get(bestsKey(course))))
    void reload()
  }, [course, reload])

  // the address says which attempt is on screen: the one kept for it, or a fresh one for a link with a seed
  useEffect(() => {
    if (!loaded) return
    setConfirming(false)
    setMissing(null)
    if (!route.exam || route.seed == null) {
      adopt(null)
      return
    }
    const key = bankKey(route.bank)
    const stored = parseAttempt(session.get(attemptKey(course)))
    if (stored && stored.bank === key && stored.examId === route.exam && stored.seed === route.seed && (stored.open ?? DEFAULT_OPEN) === (route.open ?? DEFAULT_OPEN) && !!stored.picks === route.retry) {
      adopt(stored)
      return
    }
    const bank = findBank(loaded, key)
    const exam = bank ? examOf(bank, route.exam, route.seed, route.open) : null
    if (route.retry || !bank || !exam || !examPlayable(bank, exam)) {
      console.warn(`[mock] ${route.exam} is not available in ${key}`)
      adopt(null)
      setMissing(route.retry ? 'That retry is no longer here. Start the exam again from the list.' : sectionOfExam(route.exam) ? 'This section has no test questions yet.' : 'This exam is not in the bank (the link may be old, or its bank is not opened in this browser).')
      return
    }
    const a = freshAttempt(course, key, exam, route.seed, route.untimed, route.open)
    session.set(attemptKey(course), JSON.stringify(a))
    adopt(a)
  }, [loaded, route.exam, route.seed, route.bank, route.retry, route.untimed, route.open, course, adopt])

  const bank = attempt ? findBank(loaded, attempt.bank) : null
  const exam = useMemo(() => (bank && attempt ? examOf(bank, attempt.examId, attempt.seed, attempt.open) : null), [bank, attempt?.examId, attempt?.seed, attempt?.open]) // eslint-disable-line react-hooks/exhaustive-deps
  const paper: Paper | null = useMemo(() => {
    if (!attempt || !bank || !exam) return null
    const kept = attempt.picks ?? attempt.drawn
    return kept ? paperOf(bank, exam.id, attempt.seed, kept) : drawPaper(bank, exam, attempt.seed)
  }, [attempt?.examId, attempt?.seed, attempt?.picks, attempt?.bank, bank, exam]) // eslint-disable-line react-hooks/exhaustive-deps
  // the drawn questions are kept with the attempt, so a later change of the bank does not swap them under its answers
  useEffect(() => {
    if (!attempt || attempt.picks || attempt.drawn || !paper?.items.length) return
    save((a) => ({ ...a, drawn: paper.items.map((i) => ({ id: i.id, points: i.points })) }))
  }, [paper, attempt?.drawn, attempt?.startedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const qOf = useMemo(() => new Map((bank?.questions ?? []).map((q) => [q.id, q] as const)), [bank])
  const submitted = attempt?.submittedAt != null
  const result = useMemo(() => (submitted && bank && paper && attempt ? scorePaper(bank, paper, attempt.answers, attempt.ticks, exam?.penalty ?? 0) : null), [submitted, bank, paper, attempt?.answers, attempt?.ticks, exam?.penalty]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(
    (at = Date.now()) => {
      if (submitting.current) return // a double click is one Submit
      const cur = attemptRef.current
      if (!cur || cur.submittedAt != null) return
      submitting.current = true
      const deadline = cur.minutes > 0 ? cur.startedAt + cur.minutes * 60_000 : Infinity
      setConfirming(false)
      save((a) => ({ ...a, submittedAt: Math.min(at, deadline) }))
    },
    [save],
  )
  useEffect(() => {
    submitting.current = attempt?.submittedAt != null
  }, [attempt?.submittedAt, attempt?.examId, attempt?.startedAt])

  // the clock: the wall clock, so a reload or Back keeps counting; time up submits what is answered
  const left = attempt && !submitted ? remainingMs(attempt, now) : null
  useEffect(() => {
    if (left === null) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [left === null, attempt?.startedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (attempt && !submitted && attempt.minutes > 0 && Date.now() >= attempt.startedAt + attempt.minutes * 60_000) submit()
  }, [attempt, submitted, now, submit])
  // a background tab gets its timers slowed down: the clock is read again the moment the tab is back (and the time-up check above runs)
  useEffect(() => {
    if (left === null) return
    const back = () => setNow(Date.now())
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [left === null]) // eslint-disable-line react-hooks/exhaustive-deps

  // best scores: from every submitted full attempt (a retry is a practice, not a score), also as essay points are ticked
  useEffect(() => {
    if (!result || !attempt || attempt.picks) return
    const key = `${attempt.bank}:${attempt.examId}`
    const cur = parseBests(local.get(bestsKey(course)))
    const next = withBest(cur, key, bestScore(result.total), result.max, attempt.submittedAt ?? Date.now())
    if (next !== cur) local.set(bestsKey(course), JSON.stringify(next))
    setBests(next)
  }, [result?.total, result?.max, attempt?.submittedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // Data Mining: a finished mock writes into the course's marks, so its wrong answers show in "My mistakes". Lab's own bank
  // only (the course cannot show a private question)
  useEffect(() => {
    if (course === 'dm' && result && attempt?.bank === PUBLIC_KEY) recordDmMock(mockKey(attempt), result.items, !!attempt.picks)
  }, [!!result, attempt?.startedAt, attempt?.examId, attempt?.seed]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = (key: string, ex: BankExam, seed: number, untimed?: boolean, open?: number) => {
    const cur = parseAttempt(session.get(attemptKey(course)))
    if (cur && cur.submittedAt == null && !window.confirm('You have an exam in progress. Start another one and drop it?')) return
    const a = freshAttempt(course, key, ex, seed, untimed, open)
    session.set(attemptKey(course), JSON.stringify(a))
    adopt(a)
    go(mockHash({ course, exam: ex.id, seed, bank: bankTitleOf(key), untimed, open }))
  }

  const startRetry = () => {
    if (!attempt || !result || !paper) return
    const missed = result.items.filter((r) => r.state === 'wrong' || r.state === 'partial' || r.state === 'skipped' || r.state === 'blank').filter((r) => qOf.get(r.id)?.kind !== 'essay')
    if (!missed.length) return
    const a: Attempt = { ...freshAttempt(course, attempt.bank, exam!, attempt.seed, undefined, attempt.open), minutes: 0, picks: missed.map((r) => ({ id: r.id, points: r.points })) }
    session.set(attemptKey(course), JSON.stringify(a))
    adopt(a)
    go(embed ? embed.hashOf({ seed: attempt.seed, retry: true }) : mockHash({ course, exam: attempt.examId, seed: attempt.seed, bank: bankTitleOf(attempt.bank), retry: true, open: attempt.open }))
  }

  const openFile = async (file: File | undefined) => {
    setFileError(null)
    setFileNote(null)
    if (!file) return
    const r = readPrivateBank(await file.text())
    if ('error' in r) {
      setFileError(r.error)
      return
    }
    try {
      await savePrivate(r.bank)
    } catch (e) {
      setFileError(`The bank could not be kept in this browser: ${e instanceof Error ? e.message : e}`)
      return
    }
    setFileNote(r.bank.course === course ? `"${r.bank.title}" is open (private: it stays in this browser).` : `"${r.bank.title}" is a ${r.bank.course} bank and was kept for that course.`)
    if (r.bank.course === course) await reload()
  }

  const drop = async (p: PrivateBank) => {
    if (!window.confirm(`Remove the private bank "${p.title}" from this browser?`)) return
    await removePrivate(p.key).catch(() => {})
    await reload()
  }

  // inside the practice page: Escape closes the submit dialog first, then leaves; a new screen starts at the top with focus on the question
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!embed) return
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (confirming) return setConfirming(false)
      const t = e.target as HTMLElement
      if (t.closest?.('textarea, input, select') || document.querySelector('[aria-modal="true"]:not([data-testid="mock-confirm"])')) return
      embed.onLeave()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const screen = !embed || !attempt ? '' : submitted ? 'result' : 'attempt'
  useEffect(() => {
    if (!embed || !screen) return
    const scroller = root.current?.closest('[data-practice-scroll]')
    if (scroller) scroller.scrollTop = 0
    const target = root.current?.querySelector<HTMLElement>(screen === 'result' ? '[data-testid="mock-result"]' : '[data-testid="mock-question"]')
    target?.focus({ preventScroll: true })
  }, [screen, attempt?.examId, attempt?.seed, attempt?.picks]) // eslint-disable-line react-hooks/exhaustive-deps

  const inProgress = parseAttempt(session.get(attemptKey(course)))
  const resumable = inProgress && inProgress.submittedAt == null && !attempt ? inProgress : null

  return (
    <div ref={root} className={embed ? 'mk-embed' : 'mk-root'} data-testid="mock-exam">
      {!embed && <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); leave() }}>Quaera Lab</a>
        {sectionId ? <span className="mk-muted">{forClass ? 'Class test' : 'Section test'}</span> : <h1 className="mk-title">Mock exam <span className="mk-muted">(beta)</span></h1>}
        {!sectionId && (
          <span className="mk-courses" role="group" aria-label="Course">
            {COURSES.map((c) => (
              <a key={c.id} className="mk-course" href={mockHash({ course: c.id })} aria-current={c.id === course ? 'page' : undefined}>{c.name}</a>
            ))}
          </span>
        )}
        <button type="button" className="mk-btn mk-close" onClick={leave} aria-label={sectionId ? `Close the ${testName}` : 'Close the mock exam'} title="Close"><X size={16} /></button>
      </header>}
      <div className="mk-wrap">
        {!loaded ? (
          <p className="mk-muted">Loading the bank…</p>
        ) : attempt && bank && exam && paper ? (
          <>
          {sectionId && <SectionTestBar sectionId={sectionId} bank={bank} paper={paper} seed={attempt.seed} embed={embed} />}
          {submitted && result ? (
            <ResultView
              course={course}
              bank={bank}
              exam={exam}
              attempt={attempt}
              paper={paper}
              result={result}
              onTick={(id, ticks) => save((a) => ({ ...a, ticks: { ...a.ticks, [id]: ticks } }))}
              onRetry={startRetry}
              onList={sectionId ? leave : () => go(mockHash({ course }))}
              listLabel={forClass ? 'Back to the class' : sectionId ? (embed ? 'Back to the tasks' : 'Back to the section') : undefined}
              sectionId={forClass ? CLASS_REVIEW : sectionId}
              memory={!local.persistent()}
            />
          ) : (
            <AttemptView
              bank={bank}
              exam={exam}
              attempt={attempt}
              paper={paper}
              left={left}
              confirming={confirming}
              onConfirm={setConfirming}
              onSubmit={() => submit()}
              save={save}
              onList={embed ? leave : () => go(mockHash({ course }))}
              embedHash={embed?.hashOf}
            />
          )}
          </>
        ) : embed ? (
          // no paper for this address (a section without questions): say so, never the list of exams
          <div className="mk-card" data-testid="inline-test-missing">
            <p className="mk-warn" role="alert">{missing ?? 'This section has no test questions yet.'}</p>
            <button type="button" className="mk-btn primary" onClick={leave} data-testid="section-test-back">Back to the tasks</button>
          </div>
        ) : (
          <ListView
            course={course}
            loaded={loaded}
            bests={bests}
            missing={missing}
            resumable={resumable}
            memory={!local.persistent()}
            fileError={fileError}
            fileNote={fileNote}
            onFile={openFile}
            onDrop={drop}
            onStart={start}
            onPreset={(examId, untimed) => {
              const seed = newSeed()
              const ex = loaded.pub ? examOf(loaded.pub, examId, seed) : null
              if (ex) start(PUBLIC_KEY, ex, seed, untimed)
            }}
            onResume={(a) => {
              adopt(a)
              go(mockHash({ course, exam: a.examId, seed: a.seed, bank: bankTitleOf(a.bank), retry: !!a.picks, open: a.open }))
            }}
          />
        )}
      </div>
    </div>
  )
}

/** The title of a "Go deeper" step by its id; the theory is loaded when a section test's result is on screen. */
function useStepTitles(on: boolean): (id: string) => string | undefined {
  const [find, setFind] = useState<((id: string) => string | undefined) | null>(null)
  useEffect(() => {
    if (!on) return
    let off = false
    void import('../data/deepTheory').then((m) => !off && setFind(() => (id: string) => m.deepStepById(id)?.step.title))
    return () => {
      off = true
    }
  }, [on])
  return find ?? (() => undefined)
}

function freshAttempt(course: string, key: string, exam: BankExam, seed: number, untimed?: boolean, open?: number): Attempt {
  return { ...(open && open !== DEFAULT_OPEN && exam.id === DBMS_FORMAT_EXAM && { open }), bank: key, course, examId: exam.id, seed, startedAt: Date.now(), minutes: untimed ? 0 : (exam.minutes ?? 0), answers: {}, essays: {}, flags: [], index: 0, ticks: {} }
}

// ------------------------------------------------------------------ the list

function ListView(p: {
  course: string
  loaded: Loaded
  bests: Record<string, Best>
  missing: string | null
  resumable: Attempt | null
  memory: boolean
  fileError: string | null
  fileNote: string | null
  onFile: (f: File | undefined) => void
  onDrop: (b: PrivateBank) => void
  onStart: (key: string, exam: BankExam, seed: number, untimed?: boolean, open?: number) => void
  onPreset: (examId: string, untimed: boolean) => void
  onResume: (a: Attempt) => void
}) {
  const { loaded } = p
  const banks: { key: string; label: string; bank: ExamBank; priv?: PrivateBank }[] = [
    ...(loaded.pub ? [{ key: PUBLIC_KEY, label: loaded.pub.title, bank: loaded.pub }] : []),
    ...loaded.priv.map((b) => ({ key: bankKey(b.title), label: b.title, bank: b.bank, priv: b })),
  ]
  return (
    <>
      {p.missing && <p className="mk-warn" role="alert">{p.missing}</p>}
      {p.resumable && (
        <div className="mk-card mk-resume" data-testid="mock-resume">
          <b>An exam is in progress.</b>
          <button type="button" className="mk-btn primary" onClick={() => p.onResume(p.resumable!)}>Resume</button>
        </div>
      )}
      {p.memory && <p className="mk-note" data-testid="mock-memory-note">This browser does not let Lab keep data here, so best scores are not saved after you close the tab.</p>}
      {loaded.privNote && <p className="mk-note">Private banks cannot be kept or listed here: {loaded.privNote}</p>}
      {!banks.length && (
        <div className="mk-card" data-testid="mock-soon">
          <h2>Coming soon</h2>
          {(p.course === 'bpm' || p.course === 'dg') && <p><a className="mk-link" href={courseHash({ course: p.course, theory: '1' })} data-testid="mock-theory">Theory in short</a> is ready to read.</p>}
          <p>There is no question bank for this course yet. If you have a file of this format, open it below: it stays private, in this browser.</p>
        </div>
      )}
      {loaded.pub && <MockStart course={p.course} bests={p.bests} bank={loaded.pub} onPreset={p.onPreset} onExam={(ex, open) => p.onStart(PUBLIC_KEY, ex, newSeed(), undefined, open)} />}
      {banks.filter((b) => !b.priv && (p.course !== 'dg' || b.bank.exams.length)).map((b) => (
        <details key={b.key} className="mk-alltests" data-testid="mock-all">
          <summary>All tests</summary>
          <BankList {...p} entry={b} />
        </details>
      ))}
      {banks.filter((b) => b.priv).map((b) => (
        <BankList key={b.key} {...p} entry={b} />
      ))}
      <div className="mk-row mk-open">
        <label className="mk-btn">
          <FolderOpen size={15} /> Open private bank…
          <input type="file" accept=".json,application/json" data-testid="mock-file" hidden onChange={(e) => { p.onFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <span className="mk-muted">A question file of your own (quaera-exam-bank). It is kept only in this browser and never sent anywhere.</span>
      </div>
      {p.fileError && <p className="mk-warn" role="alert" data-testid="mock-file-error">{p.fileError}</p>}
      {p.fileNote && <p className="mk-note" role="status">{p.fileNote}</p>}
    </>
  )
}

function BankList(p: { course: string; bests: Record<string, Best>; onStart: (key: string, exam: BankExam, seed: number, untimed?: boolean, open?: number) => void; onDrop: (b: PrivateBank) => void; entry: { key: string; label: string; bank: ExamBank; priv?: PrivateBank } }) {
  const { bank, key, priv } = p.entry
  // an exam whose draw finds no question is hidden (the checker catches it first)
  const exams = bank.exams.filter((e) => {
    if (isClassExam(e.id)) return false // offered on the class page only
    const ok = examPlayable(bank, e)
    if (!ok) console.warn(`[mock] exam "${e.id}" draws no question and is hidden`)
    return ok
  })
  const groups = new Map<string, BankExam[]>()
  for (const e of exams) {
    const g = examPart(bank, e)
    groups.set(g, [...(groups.get(g) ?? []), e])
  }
  const order = [...groups.keys()].sort((a, b) => (a === 'full' ? -1 : b === 'full' ? 1 : 0))
  return (
    <section className="mk-bank" data-testid="mock-bank" data-private={priv ? '' : undefined}>
      {priv && (
        <h2 className="mk-h2">
          {bank.title} <span className="mk-tag private" title="Opened from your own file; stays in this browser"><Lock size={11} /> private</span>
          <button type="button" className="mk-link" onClick={() => p.onDrop(priv)}>Remove</button>
        </h2>
      )}
      {!priv && <h2 className="mk-h2">{bank.title}</h2>}
      {!exams.length && (
        <div className="mk-card">
          <p className="mk-muted">No exams in this bank yet: {bank.questions.length} question{bank.questions.length === 1 ? '' : 's'} on these topics.</p>
          <ul className="mk-topics">{bank.topics.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
        </div>
      )}
      {order.map((g) => (
        <div key={g}>
          <h3 className="mk-h3">{PART_NAMES[g] ?? g}</h3>
          <ul className="mk-exams">
            {groups.get(g)!.map((e) => {
              const n = drawPaper(bank, e, e.seeds?.[0] ?? 1).items.length
              const best = p.bests[`${key}:${e.id}`]
              return (
                <li key={e.id} className="mk-card mk-exam" data-testid="mock-exam-card" data-exam={e.id}>
                  <div className="mk-examhead">
                    <b>{e.title}</b>
                    <span className="mk-muted">{n} question{n === 1 ? '' : 's'} · {e.minutes ? `${e.minutes} min` : 'no timer'}{e.penalty ? ` · wrong answer −${showPoints(e.penalty * 100)}%` : ''}</span>
                    <span className="mk-best" data-testid="mock-best">{best ? `Best: ${showPoints(best.score)} / ${showPoints(best.max)} (${Math.round((100 * best.score) / (best.max || 1))}%)` : 'Not taken yet'}</span>
                  </div>
                  <div className="mk-row">
                    {(e.seeds ?? []).map((s, i) => (
                      <button key={s} type="button" className="mk-btn" onClick={() => p.onStart(key, e, s)} title={`The same questions for everyone (seed ${s})`}>Variant {String.fromCharCode(65 + i)}</button>
                    ))}
                    <button type="button" className="mk-btn primary" onClick={() => p.onStart(key, e, newSeed())} data-testid="mock-new-variant">New variant</button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}

// ------------------------------------------------------------------ one attempt

function AttemptView(p: {
  bank: ExamBank
  exam: BankExam
  attempt: Attempt
  paper: Paper
  left: number | null
  confirming: boolean
  onConfirm: (b: boolean) => void
  onSubmit: () => void
  save: (f: (a: Attempt) => Attempt) => void
  onList: () => void
  embedHash?: (r: { seed: number; retry?: boolean }) => string
}) {
  const { bank, exam, attempt: a, paper, left } = p
  const qs = paper.items.map((it) => ({ it, q: bank.questions.find((q) => q.id === it.id)! }))
  const total = qs.length
  const index = Math.min(Math.max(a.index, 0), total - 1)
  const { it, q } = qs[index]
  const presetId = parsePresetExamId(exam.id)?.preset
  const wanted = presetId ? PRESET_COUNT[presetId] : 0
  const answered = (id: string, kind: string) => (kind === 'essay' ? !!a.essays[id]?.trim() : a.answers[id] !== undefined)
  const missing = unansweredNumbers(paper, a, (id) => bank.questions.find((x) => x.id === id)!.kind)
  const flagged = qs.map((x, i) => (a.flags.includes(x.q.id) ? i + 1 : 0)).filter(Boolean)
  const goTo = (i: number) => p.save((x) => ({ ...x, index: Math.min(Math.max(i, 0), total - 1) }))
  const pick = (v: Answer) => p.save((x) => ({ ...x, answers: { ...x.answers, [q.id]: x.answers[q.id] === v ? undefined : v } }))
  const picked = a.answers[q.id]
  const ticked = Array.isArray(picked) ? picked : []
  // "select all that apply": every box on its own, and none ticked is no answer
  const tick = (pos: number) => p.save((x) => {
    const cur = x.answers[q.id]
    const list = Array.isArray(cur) ? cur : []
    const next = list.includes(pos) ? list.filter((i) => i !== pos) : [...list, pos].sort()
    return { ...x, answers: { ...x.answers, [q.id]: next.length ? next : undefined } }
  })
  const about = caseOf(bank, q)
  const [caseOpen, setCaseOpen] = useState(false) // for a narrow screen; a wide one shows the case always
  const dg = Object.hasOwn(DG_FORMATS, exam.id) ? exam.id : null
  const dgPart: DgPart | null = dg ? (q.case ? 'C' : q.kind === 'multi' ? 'B' : 'A') : null
  const flag = () => p.save((x) => ({ ...x, flags: x.flags.includes(q.id) ? x.flags.filter((f) => f !== q.id) : [...x.flags, q.id] }))

  // A to D, and Alt+arrows as on the exam practice page
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('textarea, input') || p.confirming) return
      if (e.altKey && e.key === 'ArrowRight') goTo(index + 1)
      else if (e.altKey && e.key === 'ArrowLeft') goTo(index - 1)
      else if (!e.altKey && !e.ctrlKey && !e.metaKey && q.kind === 'mcq' && /^[a-d]$/i.test(e.key)) pick(e.key.toUpperCase().charCodeAt(0) - 65)
      else if (!e.altKey && !e.ctrlKey && !e.metaKey && q.kind === 'multi' && /^[a-e]$/i.test(e.key)) tick(e.key.toUpperCase().charCodeAt(0) - 65)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  return (
    <div className="mk-attempt" data-testid="mock-attempt" data-case={about ? '' : undefined}>
      <div className="mk-bar">
        <div>
          <h1 className="mk-h1" data-testid="mock-title">{exam.title}</h1>
          {!a.picks && total < wanted && <p className="mk-note" data-testid="mock-short">Only {total} questions for these topics.</p>}
          {!a.picks && dg && total < dgSize(dg) && <p className="mk-note" data-testid="mock-short">The bank has only {total} of the {dgSize(dg)} questions so far. The mark is still out of {DG_SCALE}.</p>}
          <span className="mk-muted">{a.picks ? 'Retry of missed questions · ' : ''}Seed {a.seed}: <a href={p.embedHash ? p.embedHash({ seed: a.seed, retry: !!a.picks }) : mockHash({ course: a.course, exam: a.examId, seed: a.seed, bank: bankTitleOf(a.bank), retry: !!a.picks, open: a.open })}>this link opens the same paper</a></span>
        </div>
        {left !== null && (
          <span className="mk-timer" data-low={left < 60_000 || undefined} data-warn={(left < WARN_MS && a.minutes > 10) || undefined} data-testid="mock-timer" role="timer" aria-label="Time left"><Timer size={15} /> {clock(left, a.minutes >= 60)}</span>
        )}
        <button type="button" className="mk-btn primary" data-testid="mock-submit" onClick={() => p.onConfirm(true)}>Submit</button>
      </div>
      {left !== null && a.minutes > 10 && left < WARN_MS && (
        <p className="mk-warn10" role="status" data-testid="mock-timewarn">Less than 10 minutes left. When the time is up, what you have answered is submitted.</p>
      )}
      <div role="group" aria-label="Questions" className="mk-chips" data-testid="mock-chips">
        {qs.map((x, i) => (
          <button
            key={x.q.id}
            type="button"
            className="mk-chip"
            data-done={answered(x.q.id, x.q.kind) || undefined}
            data-flag={a.flags.includes(x.q.id) || undefined}
            aria-current={i === index ? 'step' : undefined}
            aria-label={`Question ${i + 1}${answered(x.q.id, x.q.kind) ? ', answered' : ''}${a.flags.includes(x.q.id) ? ', flagged' : ''}`}
            onClick={() => goTo(i)}
          >
            {i + 1}
            {a.flags.includes(x.q.id) && <Flag size={9} className="mk-chipflag" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="mk-qwrap">
      {about && <CaseBox c={about} open={caseOpen} onToggle={() => setCaseOpen(!caseOpen)} />}
      <article className="mk-card mk-q" data-testid="mock-question" tabIndex={-1}>
        <div className="mk-qhead">
          <span className="mk-tag">Question {index + 1} of {total}</span>
          <span className="mk-tag">{showPoints(it.points)} point{it.points === 1 ? '' : 's'}</span>
          {dgPart && <span className="mk-tag" data-testid="mock-part">Part {dgPart}: {DG_PART_NAMES[dgPart]}</span>}
          {q.kind === 'multi' && <span className="mk-tag">Select all that apply</span>}
          {q.kind === 'tf' && <span className="mk-tag">True / false</span>}
          {q.kind === 'essay' && <span className="mk-tag">Open question</span>}
          {exam.penalty ? <span className="mk-tag warn">wrong: −{showPoints(it.points * exam.penalty)}</span> : null}
        </div>
        <Stem q={q} bank={bank} />
        {q.kind === 'mcq' && (
          <div role="radiogroup" aria-label="Answers" className="mk-opts">
            {it.order.map((oi, pos) => {
              const o = q.options![oi]
              return (
                <button key={oi} type="button" role="radio" aria-checked={picked === pos} className="mk-opt" data-picked={picked === pos || undefined} onClick={() => pick(pos)}>
                  <span className="mk-letter">{L(pos)}</span>
                  <OptionText o={o} />
                </button>
              )
            })}
          </div>
        )}
        {q.kind === 'multi' && (
          <>
            <p className="mk-muted mk-multirule" data-testid="mock-multi-rule">Two or three options are right. A wrong selection deducts: your share is right chosen minus wrong chosen, over the number of right ones, never below 0.</p>
            <div role="group" aria-label="Answers" className="mk-opts">
              {it.order.map((oi, pos) => (
                <button key={oi} type="button" role="checkbox" aria-checked={ticked.includes(pos)} className="mk-opt mk-multi" data-picked={ticked.includes(pos) || undefined} onClick={() => tick(pos)}>
                  <span className="mk-letter">{L(pos)}</span>
                  <OptionText o={q.options![oi]} />
                </button>
              ))}
            </div>
          </>
        )}
        {q.kind === 'tf' && (
          <div role="radiogroup" aria-label="Answers" className="mk-opts mk-tf">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={picked === v} className="mk-opt" data-picked={picked === v || undefined} onClick={() => pick(v)}>
                {v ? 'True' : 'False'}
              </button>
            ))}
          </div>
        )}
        {q.kind === 'essay' && (
          <label className="mk-essay">
            <span className="mk-muted">Write your query, trigger, model or explanation. After Submit you compare it with the model answer and tick what you covered.</span>
            <textarea rows={12} spellCheck={false} maxLength={ESSAY_MAX} value={a.essays[q.id] ?? ''} onChange={(e) => p.save((x) => ({ ...x, essays: { ...x.essays, [q.id]: e.target.value } }))} data-testid="mock-essay" />
            {(a.essays[q.id]?.length ?? 0) > ESSAY_MAX * 0.9 && <span className="mk-muted" data-testid="mock-essay-limit">{a.essays[q.id]!.length} of {ESSAY_MAX} characters.</span>}
          </label>
        )}
        {exam.skip && q.kind !== 'essay' && (
          <button type="button" className="mk-skip" role="radio" aria-checked={picked === 'skip'} data-picked={picked === 'skip' || undefined} onClick={() => pick('skip')}>
            I don't want to answer (0 points)
          </button>
        )}
        <div className="mk-row mk-foot">
          <button type="button" className="mk-btn" disabled={index === 0} onClick={() => goTo(index - 1)} data-testid="mock-prev" title="Previous (Alt+←)"><ArrowLeft size={14} /> Previous</button>
          <button type="button" className="mk-btn" aria-pressed={a.flags.includes(q.id)} onClick={flag} data-testid="mock-flag"><Flag size={14} /> {a.flags.includes(q.id) ? 'Flagged for review' : 'Flag for review'}</button>
          <button type="button" className="mk-btn primary" disabled={index === total - 1} onClick={() => goTo(index + 1)} data-testid="mock-next" title="Next (Alt+→)">Next <ArrowRight size={14} /></button>
        </div>
      </article>
      </div>
      <p className="mk-muted mk-left">{total - missing.length} of {total} answered{flagged.length ? ` · flagged: ${flagged.join(', ')}` : ''}. <button type="button" className="mk-link" onClick={p.onList}>{p.embedHash ? 'Leave to the tasks' : 'Leave to the list'}</button> (the attempt{p.embedHash ? '' : ' and its clock'} stay{p.embedHash ? 's' : ''}).</p>
      {p.confirming && (
        <div className="mk-modal" role="dialog" aria-modal="true" aria-label="Submit the exam" data-testid="mock-confirm">
          <div className="mk-card mk-dialog">
            <h2>Submit the exam?</h2>
            {missing.length ? <p data-testid="mock-unanswered">Not answered yet: <b>{missing.join(', ')}</b>.</p> : <p>Every question has an answer.</p>}
            {flagged.length > 0 && <p>Flagged for review: <b>{flagged.join(', ')}</b>.</p>}
            <div className="mk-row">
              <button type="button" className="mk-btn" onClick={() => p.onConfirm(false)} autoFocus>Keep working</button>
              <button type="button" className="mk-btn primary" onClick={p.onSubmit} data-testid="mock-submit-final">Submit now</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ the result

function ResultView(p: {
  course: string
  bank: ExamBank
  exam: BankExam
  attempt: Attempt
  paper: Paper
  result: ReturnType<typeof scorePaper>
  onTick: (id: string, ticks: number[]) => void
  onRetry: () => void
  onList: () => void
  listLabel?: string
  sectionId?: string | null
  memory: boolean
}) {
  const { bank, exam, attempt: a, paper, result } = p
  const steps = useStepTitles(!!p.sectionId)
  const topicOf = new Map(bank.topics.map((t) => [t.id, t] as const))
  const qOf = new Map(bank.questions.map((q) => [q.id, q] as const))
  const pct = result.max ? Math.round((100 * Math.max(0, result.total)) / result.max) : 0
  const missed = result.items.filter((r) => (r.state === 'wrong' || r.state === 'partial' || r.state === 'skipped' || r.state === 'blank') && qOf.get(r.id)?.kind !== 'essay').length
  const review = reviewTopics(result.items)
  const used = a.submittedAt ? Math.max(0, a.submittedAt - a.startedAt) : 0
  const fmt = formatTotal(result, (id) => qOf.get(id)?.kind)
  const levelNote = p.course === 'dm' ? dmLevelNote(exam.id) : null
  const breakdown = p.course === 'dg' && Object.hasOwn(DG_FORMATS, exam.id) ? dgBreakdown(bank, result) : null
  return (
    <div className="mk-result" data-testid="mock-result" tabIndex={-1}>
      <div className="mk-card mk-score">
        <h1 className="mk-h1">{exam.title}{a.picks ? ' · retry' : ''}</h1>
        <div className="mk-total" data-testid="mock-total">{showPoints(result.total)} <span>/ {showPoints(result.max)}</span> <b>{pct}%</b>{fmt.openMax > 0 && <span className="mk-selftag"> self-assessed</span>}</div>
        <p className="mk-muted">
          Took {clock(used, a.minutes >= 60)}{a.minutes ? ` of ${a.minutes}:00` : ''} · seed {a.seed}
          {exam.penalty ? ` · a wrong answer costs ${showPoints(exam.penalty * 100)}% of its points` : ''}
          {result.total < 0 ? ' · the total is below 0 because of the penalty; the best score keeps 0' : ''}
        </p>
        {levelNote && !a.picks && <p className="mk-muted" data-testid="mock-level-note">{levelNote}</p>}
        {fmt && fmt.openMax > 0 && (
          <dl className="mk-format" data-testid="mock-format-total">
            <div><dt>Pick-one questions <span className="mk-muted">(Lab graded)</span></dt><dd>{showPoints(fmt.mcq)} / {showPoints(fmt.mcqMax)}</dd></div>
            <div><dt>Open questions <span className="mk-muted">(self-assessed)</span></dt><dd data-testid="mock-open-total">{showPoints(fmt.open)} / {showPoints(fmt.openMax)}</dd></div>
            <div className="mk-format-sum"><dt>Total <span className="mk-muted">(self-assessed)</span></dt><dd data-testid="mock-format-sum">{showPoints(fmt.total)} / {showPoints(fmt.max)}</dd></div>
          </dl>
        )}
        {fmt && fmt.openMax > 0 && <p className="mk-muted" data-testid="mock-self-note">Lab does not grade open answers. The points for them come from the criteria you tick below, so the total is only as honest as your marking.</p>}
        {a.picks && <p className="mk-note">A retry is practice: it does not change the best score.</p>}
        <div className="mk-row">
          <button type="button" className="mk-btn primary" disabled={!missed} onClick={p.onRetry} data-testid="mock-retry">Retry wrong only{missed ? ` (${missed})` : ''}</button>
          <button type="button" className="mk-btn" onClick={p.onList} data-testid="mock-list">{p.listLabel ?? 'Back to the list'}</button>
          {/* the second click of a double click on "Submit" must not follow it */}
          {p.course === 'dm' && a.bank === PUBLIC_KEY && <a className="mk-btn" href={MISTAKES_HASH} onClick={(e) => e.detail > 1 && e.preventDefault()} data-testid="mock-mistakes">Review my mistakes</a>}
        </div>
      </div>

      {breakdown && !a.picks && <DgBreakdown {...breakdown} />}

      <h2 className="mk-h2">What to review</h2>
      <Review
        course={p.course}
        topics={review}
        topicOf={topicOf}
        sectionId={p.sectionId ?? null}
        stepTitle={steps}
        refsOf={(topic) => slideRefs(result.items.filter((r) => r.topic === topic && r.state !== 'right' && r.state !== 'graded').map((r) => qOf.get(r.id)!.sourceRef))}
      />

      <h2 className="mk-h2">By topic, weakest first</h2>
      <ul className="mk-topicbars" data-testid="mock-topics">
        {result.topics.map((t) => {
          const topic = topicOf.get(t.topic)
          const share = Math.round(Math.max(0, t.share) * 100)
          return (
            <li key={t.topic} data-topic={t.topic}>
              <span className="mk-tname">{topic?.title ?? t.topic}</span>
              <span className="mk-bartrack" role="img" aria-label={`${share}%`}><i style={{ width: `${share}%` }} data-low={share < 50 || undefined} /></span>
              <span className="mk-tnum">{showPoints(t.earned)} / {showPoints(t.max)}</span>
              {topic?.practice && share < 100 && <a className="mk-practise" href={topic.practice}>Practise this topic</a>}
            </li>
          )
        })}
      </ul>

      <h2 className="mk-h2">Every question</h2>
      <ol className="mk-rqs">
        {paper.items.map((it, i) => {
          const q = qOf.get(it.id)!
          const r = result.items.find((x) => x.id === it.id)!
          const ans = a.answers[it.id]
          const about = caseOf(bank, q)
          const firstOfCase = about && qOf.get(paper.items[i - 1]?.id)?.case !== q.case
          return (
            <Fragment key={it.id}>
            {firstOfCase && (
              <li className="mk-card mk-rcase">
                <details>
                  <summary>{about.title}: the text and table of the case</summary>
                  {about.text.map((t, k) => <p key={k}><Rich text={t} /></p>)}
                  {about.table && <QTable q={{ table: about.table }} />}
                </details>
              </li>
            )}
            <li className="mk-card mk-rq" data-state={r.state} data-testid="mock-rq">
              <div className="mk-qhead">
                <span className="mk-tag">{i + 1}</span>
                <span className="mk-state" data-state={r.state}>{r.state === 'right' ? 'Right' : r.state === 'partial' ? 'Partly right' : r.state === 'wrong' ? 'Wrong' : r.state === 'skipped' ? 'Skipped' : r.state === 'graded' ? 'Self-graded' : 'Not answered'}</span>
                <span className="mk-muted">{showPoints(r.earned)} / {showPoints(r.points)}</span>
                <span className="mk-muted">{topicOf.get(q.topic)?.title}</span>
              </div>
              <Stem q={q} bank={bank} />
              {q.kind === 'multi' && <MultiReview q={q} item={it} answer={Array.isArray(ans) ? ans : []} />}
              {q.kind === 'mcq' && <McqReview q={q} order={it.order} answer={typeof ans === 'number' ? ans : undefined} skipped={ans === 'skip'} />}
              {q.kind === 'tf' && (
                <p className="mk-ans">
                  Your answer: <b>{ans === 'skip' ? 'I didn\'t want to answer' : typeof ans === 'boolean' ? (ans ? 'True' : 'False') : 'none'}</b> · Right answer: <b>{q.answer ? 'True' : 'False'}</b>
                </p>
              )}
              {q.kind === 'essay' && <EssayReview q={q} text={a.essays[q.id] ?? ''} ticks={a.ticks[q.id] ?? []} points={it.points} earned={r.earned} reference={bank.course === 'dbms' && bank.reference ? bank.reference.text : undefined} onTick={(t) => p.onTick(q.id, t)} />}
              {q.why && <p className="mk-why"><b>Why:</b> <Rich text={q.why} /></p>}
              {p.sectionId && r.state !== 'right' && (
                <p className="mk-rv-q" data-testid="section-review-q">
                  Review:{' '}
                  {sectionReviewLinks(p.sectionId, q.topic, partTitleOf, steps).map((l, k) => <span key={l.href}>{k ? ' · ' : ''}<a href={l.href}>{l.label}</a></span>)}
                </p>
              )}
              {p.course === 'dm' && <p><a href={reviewLinks('dm', q.topic)[0]?.href} data-testid="mock-study">Study this topic</a></p>}
              {(p.course === 'bpm' || p.course === 'dg') && r.state !== 'right' && reviewLinks(p.course, q.topic, topicOf.get(q.topic)?.part).map((l) => <p key={l.href}><a href={l.href} data-testid="mock-study">{l.label}</a></p>)}
              {q.tryIn && <p><a href={q.tryIn} target="_blank" rel="noreferrer">Try it in the app</a></p>}
            </li>
            </Fragment>
          )
        })}
      </ol>
    </div>
  )
}

/** Data Governance: the mark by part of the paper and by session, each session with the chapter to repeat. */
function DgBreakdown({ parts, sessions }: { parts: DgScore[]; sessions: DgScore[] }) {
  const row = (s: DgScore, name: string, link?: ReactNode) => {
    const share = Math.round((100 * s.earned) / (s.max || 1))
    return (
      <li key={s.id} data-id={s.id}>
        <span className="mk-tname">{name}</span>
        <span className="mk-bartrack" role="img" aria-label={`${share}%`}><i style={{ width: `${share}%` }} data-low={share < 50 || undefined} /></span>
        <span className="mk-tnum">{showPoints(s.earned)} / {showPoints(s.max)}</span>
        {link}
      </li>
    )
  }
  return (
    <>
      <h2 className="mk-h2">By part</h2>
      <ul className="mk-topicbars" data-testid="mock-dg-parts">
        {parts.map((s) => row(s, `${s.id}. ${DG_PART_NAMES[s.id as DgPart]} (${Math.round(100 * DG_SHARES[s.id as DgPart])}%)`))}
      </ul>
      <h2 className="mk-h2">By session</h2>
      <ul className="mk-topicbars" data-testid="mock-dg-sessions">
        {sessions.map((s) => row(s, DG_CHAPTER_NAMES[s.id] ?? s.id, s.earned < s.max ? <a className="mk-practise" href={courseHash({ course: 'dg', theory: s.id })}>Repeat chapter {s.id.slice(2)}</a> : undefined))}
      </ul>
    </>
  )
}

/** "Select all that apply" after Submit: what was ticked, what is right, why for every option, and the share earned. */
function MultiReview({ q, item, answer }: { q: BankQuestion; item: Paper['items'][number]; answer: number[] }) {
  const opts = item.order.map((oi, pos) => ({ o: q.options![oi], pos, mine: answer.includes(pos) }))
  const right = opts.filter((x) => x.o.right).length
  const good = opts.filter((x) => x.mine && x.o.right).length
  const bad = opts.filter((x) => x.mine && !x.o.right).length
  return (
    <div className="mk-review">
      <p className="mk-ans" data-testid="mock-partial">
        {answer.length ? <>Right chosen: <b>{good}</b> of {right} · wrong chosen: <b>{bad}</b> · share of the points: <b>{Math.round(100 * multiShare(q, item, answer))}%</b></> : 'You gave no answer.'}
      </p>
      <ul className="mk-ropts">
        {opts.map(({ o, pos, mine }) => (
          <li key={pos} data-right={o.right || undefined} data-mine={mine || undefined}>
            <span className="mk-letter">{L(pos)}</span>
            <div>
              <OptionText o={o} />
              <div className="mk-marks">
                {mine && <span className="mk-mark">You selected it</span>}
                {o.right && <span className="mk-mark right"><Check size={11} /> Right</span>}
              </div>
              <p className="mk-owhy"><Rich text={o.why} /></p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Review({ course, topics, topicOf, sectionId = null, stepTitle, refsOf }: { refsOf: (topic: string) => string[]; course: string; topics: ReviewTopic[]; topicOf: Map<string, BankTopic>; sectionId?: string | null; stepTitle?: (id: string) => string | undefined }) {
  if (!topics.length) return <p className="mk-muted" data-testid="mock-review-none">Nothing to review: no wrong, skipped or unanswered question.</p>
  const part = (n: number, w: string) => (n ? `${n} ${w}` : '')
  // the second click of a double click on "Submit" lands on whatever the result page puts under it: a link must not take it
  const shownAt = useRef(Date.now())
  const early = (e: { preventDefault(): void }) => {
    if (Date.now() - shownAt.current < 600) e.preventDefault()
  }
  return (
    <ul className="mk-review-list" data-testid="mock-review">
      {topics.map((t) => {
        const links = sectionId ? sectionReviewLinks(sectionId, t.topic, partTitleOf, stepTitle ?? (() => undefined)) : reviewLinks(course, t.topic, topicOf.get(t.topic)?.part)
        return (
          <li key={t.topic} className="mk-card" data-topic={t.topic}>
            <div className="mk-rv-head">
              <b>{topicOf.get(t.topic)?.title ?? t.topic}</b>
              <span className="mk-muted">{[part(t.wrong, 'wrong'), part(t.skipped, 'skipped'), part(t.blank, 'not answered')].filter(Boolean).join(' · ')} · {showPoints(t.lost)} point{t.lost === 1 ? '' : 's'} lost</span>
            </div>
            {refsOf(t.topic).map((ref) => <p key={ref} className="mk-rv-ref" data-testid="mock-slides">{ref}</p>)}
            {links.length > 0 && (
              <ul className="mk-rv-links">
                {links.map((l) => <li key={l.href}><a href={l.href} onClick={early}>{l.label}</a></li>)}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function McqReview({ q, order, answer, skipped }: { q: BankQuestion; order: number[]; answer: number | undefined; skipped: boolean }) {
  const opts = order.map((oi, pos) => ({ o: q.options![oi], pos }))
  const mine = answer !== undefined ? opts[answer] : null
  return (
    <div className="mk-review">
      {skipped && <p className="mk-ans">You chose <b>I don't want to answer</b>.</p>}
      {!skipped && !mine && <p className="mk-ans">You gave no answer.</p>}
      <ul className="mk-ropts">
        {opts.map(({ o, pos }) => {
          const isMine = answer === pos
          const own = o.right || isMine
          return (
            <li key={pos} data-right={o.right || undefined} data-mine={isMine || undefined}>
              <span className="mk-letter">{L(pos)}</span>
              <div>
                <OptionText o={o} />
                <div className="mk-marks">
                  {isMine && <span className="mk-mark">Your answer</span>}
                  {o.right && <span className="mk-mark right"><Check size={11} /> Right</span>}
                </div>
                {own && <p className="mk-owhy"><Rich text={o.why} /></p>}
              </div>
            </li>
          )
        })}
      </ul>
      <details className="mk-more">
        <summary><ChevronDown size={13} /> Why the other options are {mine && !mine.o.right ? 'not right' : 'wrong'}</summary>
        <ul>{opts.filter((x) => !x.o.right && x.pos !== answer).map(({ o, pos }) => <li key={pos}><b>{L(pos)}.</b> <Rich text={o.why} /></li>)}</ul>
      </details>
    </div>
  )
}

function EssayReview({ q, text, ticks, points, earned, reference, onTick }: { q: BankQuestion; text: string; ticks: number[]; points: number; earned: number; reference?: string; onTick: (t: number[]) => void }): ReactNode {
  const rubric = q.rubric ?? []
  const each = rubric.length ? points / rubric.length : 0
  return (
    <div className="mk-essayreview">
      <h4>Your answer</h4>
      <p className="mk-essaytext mk-mine" data-testid="mock-myanswer">{text.trim() || 'You wrote nothing.'}</p>
      <h4>Model answer</h4>
      <p className="mk-essaytext" data-testid="mock-model">{q.modelAnswer}</p>
      {q.modelCode && <pre className="mk-code" data-testid="mock-modelcode">{q.modelCode}</pre>}
      <h4>Mark yourself: tick every criterion your answer met ({showPoints(each)} points each)</h4>
      <ul className="mk-rubric" data-testid="mock-rubric">
        {rubric.map((r, i) => (
          <li key={i}>
            <label>
              <input type="checkbox" checked={ticks.includes(i)} onChange={() => onTick(ticks.includes(i) ? ticks.filter((t) => t !== i) : [...ticks, i])} /> <Rich text={r} />
            </label>
          </li>
        ))}
      </ul>
      <p className="mk-selfscore" data-testid="mock-selfscore">Your marks: <b>{showPoints(earned)}</b> of {showPoints(points)} points (self-assessed)</p>
      <AiCopy text={aiCheckText(q, text, reference)} />
    </div>
  )
}

/** "Copy for an AI check": the question, the learner's answer and the rubric as plain text for a chatbot. Where the clipboard is refused the text is shown in a box to select and copy by hand. */
function AiCopy({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (state === 'manual') box.current?.select()
  }, [state])
  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard')
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('manual')
    }
  }
  return (
    <div className="mk-aicopy">
      <button type="button" className="mk-btn" onClick={() => void copy()} data-testid="mock-copy-ai"><Copy size={14} /> Copy for an AI check</button>
      {state === 'copied' && <span className="mk-muted" role="status" data-testid="mock-copied">Copied. Paste it into a chatbot.</span>}
      {state === 'manual' && (
        <>
          <span className="mk-muted" role="status">Your browser did not allow copying. Select the text below and copy it yourself.</span>
          <textarea ref={box} className="mk-aitext" readOnly rows={8} value={text} onFocus={(e) => e.currentTarget.select()} data-testid="mock-copy-box" aria-label="Text to copy" />
        </>
      )}
    </div>
  )
}
