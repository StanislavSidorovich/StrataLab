// Class mode of the Data Mining course (`#course=dm&class=1`, short address lab.quaera.app/class/dm): the Code tab's Fix-the-code and
// pick-one tasks of the class's topics, one per screen, then a test on those topics only; the write-it-yourself tasks of the same
// topics are linked at the end as work for home. The task screen is the Code tab's own (DmCodeView), so answers and progress are
// shared with it. Rules in src/core/dmClass.ts, the topics of the next class in src/data/dmClass.ts.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, ClipboardCheck, Copy, Loader2, QrCode as QrIcon, Users, X } from 'lucide-react'
import { DmCodeView, useDmCode } from './DmCode'
import { DmTestView } from './DmTest'
import { QrCode } from './QrCode'
import { closeCourse } from './DmCourse'
import { readBests } from './dmTestStore'
import { retryPython, startPython, useLab } from './store'
import { courseHash } from '../core/courseLink'
import { ClassQuizButton } from './SectionTestBar'
import { KIND_NAMES, PHONE_TEST_SIZE, buildClassTest, dmClassHash, dmPhonePack, dmClassQuizHash, planClass, taskKind, topicsOfGroup, type ClassPlan, type DmClassRoute } from '../core/dmClass'
import { showPoints, type ExamBank } from '../core/examBank'
import { DM_CLASS_GROUPS, DM_CLASS_KINDS, DM_CLASS_TEST_SIZE, DM_GROUPS } from '../data/dmClass'
import { loadPublicBank } from '../data/examBanks'
import type { PracticeSection } from '../data/practiceBook'

/** the chapters of the course, in order: what the Code tab files are read against (the bank's own list when it loads) */
const CHAPTERS = ['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv']

const groupName = (g: string) => DM_GROUPS[g] ?? g
/** the address students type, from where this page is served */
const shortAddress = () => new URL('class/dm', new URL('.', document.baseURI)).href

function Teacher({ plan }: { plan: ClassPlan }) {
  const [copied, setCopied] = useState(false)
  const url = shortAddress()
  const copy = () => {
    // a blocked clipboard is not an error: the address is on the screen to read out
    navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {})
  }
  return (
    <details className="dcl-teacher" data-testid="dm-class-teacher">
      <summary><Users size={14} /> For the teacher</summary>
      <div className="dcl-teacher-body">
        <div>
          <p className="m-0">Students open <b data-testid="dm-class-url">{url}</b> on a laptop or a phone. Nothing to install, no account.</p>
          <p className="mk-muted m-0">Today: {plan.groups.map((g) => groupName(g.id)).join(', ') || 'no topic'}. Change it in <code>src/data/dmClass.ts</code> (<code>DM_CLASS_GROUPS</code>) before a class.</p>
          <p className="mk-muted m-0">Fix and pick-one tasks run in the class; the answer and the reason show after Check. Typing code is easier on a laptop.</p>
          <p className="mk-muted m-0">For the last ten minutes, straight to the test: <b data-testid="dm-class-test-url">{`${url}/test`}</b></p>
          <button type="button" className="mk-btn" onClick={copy} data-testid="dm-class-copy"><Copy size={14} /> {copied ? 'Copied' : 'Copy the link'}</button>
        </div>
        <QrCode text={url} size={112} label="QR code of the class link" />
      </div>
    </details>
  )
}

/** What Python is doing: the Fix tasks need it, the pick-one tasks never do. */
function PythonStatus({ needed }: { needed: boolean }) {
  const py = useLab((s) => s.python)
  useEffect(() => {
    if (needed) startPython()
  }, [needed])
  if (!needed || py.status === 'ready') return null
  if (py.status === 'error')
    return (
      <p className="dcl-note" role="status" data-testid="dm-class-python" data-state="error">
        Python did not start, so Check will not run on the Fix tasks. Pick-one tasks work as usual.{' '}
        <button type="button" className="mk-link" onClick={retryPython}>Try again</button>
      </p>
    )
  return (
    <p className="dcl-note" role="status" data-testid="dm-class-python" data-state="loading">
      <Loader2 size={14} className="dcl-spin" /> Python is loading in the background (the first time takes a few seconds). Pick-one tasks do not need it.
    </p>
  )
}

function Homework({ plan, bank }: { plan: ClassPlan; bank: ExamBank | null | undefined }) {
  const rows = plan.groups.filter((g) => g.home.length > 0)
  if (!rows.length) return null
  return (
    <div className="mk-card dcl-home" data-testid="dm-class-home">
      <h3 className="mk-h3">At home: write the code yourself</h3>
      <p className="mk-muted m-0">The same topics, with nothing to start from. Open the task and run it as often as you like.</p>
      {rows.map((g) => (
        <div key={g.id} data-group={g.id}>
          <b>{groupName(g.id)}</b>
          <ul className="dcl-homelist">
            {g.home.map((h) => (
              <li key={h.task.id}>
                <a href={courseHash({ course: 'dm', topic: (bank ? topicsOfGroup(bank, g.id)[0] : null) ?? `${g.id}-01`, code: h.chapter, t: h.t })} data-home={h.task.id}>{h.task.title}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** "Run on phones": the class test's questions that a phone can show (no picture, Basic and Core), as the lesson room with QR and anonymous shares. */
export function PhoneTest({ bank }: { bank: ExamBank | null | undefined }) {
  const test = useMemo(() => (bank ? buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, PHONE_TEST_SIZE, 1, true) : null), [bank])
  const load = useCallback(async () => (bank && test ? { bank, paper: test.paper } : null), [bank, test])
  if (!bank) return null
  if (!test)
    return (
      <div className="dcl-phones" data-testid="dm-class-phones">
        <button type="button" className="mk-btn" disabled data-testid="dm-class-phones-run"><QrIcon size={15} /> Run on phones</button>
        <p className="mk-muted m-0" data-testid="dm-class-phones-note">No question on these topics that a phone can show (the ones with a picture or at Exam level stay for home). The test above still works on each device.</p>
      </div>
    )
  return (
    <div className="dcl-phones" data-testid="dm-class-phones">
      <ClassQuizButton
        sectionId="dm"
        seed={1}
        load={load}
        makePack={(got) => dmPhonePack(got.bank, test, 1)}
        returnTo={dmClassHash()}
        label="Run on phones"
        testId="dm-class-phones-run"
        className="mk-btn"
      />
      <p className="mk-muted m-0" data-testid="dm-class-phones-note">
        {test.paper.items.length} question{test.paper.items.length === 1 ? '' : 's'} on the projector, students answer A, B, C or D on their phones (QR code), anonymous shares after each. {test.note ?? ''} Pictures and Exam-level questions are left out.
      </p>
    </div>
  )
}

function TestCard({ bank }: { bank: ExamBank | null | undefined }) {
  const test = useMemo(() => (bank ? buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE) : null), [bank])
  if (bank === undefined) return <p className="mk-muted">Loading the test…</p>
  if (!test) return <p className="mk-muted" data-testid="dm-class-notest">There is no test for these topics yet: too few questions.</p>
  const best = readBests()[test.bestKey]
  return (
    <div className="mk-card dcl-test" data-testid="dm-class-test-card">
      <div className="font-semibold flex items-center gap-2"><ClipboardCheck size={18} /> Class test</div>
      <p className="m-0">{test.paper.items.length} short pick-one and true/false questions on today's topics, one per screen. At the end: your score and what to review.{best ? ` Best so far: ${showPoints(best.score)} / ${showPoints(best.max)}.` : ''}</p>
      <a className="mk-btn primary" href={dmClassQuizHash(1)} data-testid="dm-class-start-test">Start the test <ArrowRight size={15} /></a>
      <PhoneTest bank={bank} />
    </div>
  )
}

export default function DmClass({ route }: { route: DmClassRoute }) {
  const [bank, setBank] = useState<ExamBank | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    loadPublicBank('dm').then((b) => live && setBank(b), () => live && setBank(null))
    return () => {
      live = false
    }
  }, [])
  const chapters = useMemo(() => (bank ? [...new Set(bank.topics.flatMap((t) => t.part ?? []))] : bank === null ? CHAPTERS : []), [bank])
  const codeBook = useDmCode(chapters)
  const plan = useMemo(() => (codeBook ? planClass(codeBook.sections, DM_CLASS_GROUPS, DM_CLASS_KINDS) : null), [codeBook])
  // a topic with no task of the class's kinds: its questions are in the test
  const noClassTasks = plan?.groups.filter((g) => g.tasks.length === 0) ?? []
  const section = useMemo<PracticeSection | null>(() => (plan && plan.ids.length ? { id: 'code-class', n: 1, title: 'Class tasks', blocks: plan.blocks } : null), [plan])
  const needsPython = !!plan && plan.groups.some((g) => g.tasks.some((t) => taskKind(t) === 'fix'))
  const kinds = [...new Set(DM_CLASS_KINDS)].map((k) => KIND_NAMES[k as keyof typeof KIND_NAMES]).filter(Boolean)

  const header = (
    <header className="mk-top">
      <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeCourse() }}>Quaera Lab</a>
      <span className="mk-muted max-sm:hidden">Class</span>
      <span className="mk-courses" role="group" aria-label="Page">
        <a className="mk-course" href={dmClassHash()} aria-current="page">Data Mining</a>
      </span>
      {!route.quiz && (
        <a className="mk-btn primary" href={dmClassQuizHash(1)} data-testid="dm-class-to-test" title="Go straight to the test (short address: class/dm/test)"><ClipboardCheck size={14} /> End-of-class test</a>
      )}
      {route.quiz && <a className="mk-link" href={dmClassHash()} data-testid="dm-class-back">Back to the class</a>}
      <a className="mk-link max-sm:hidden" href={courseHash({ course: 'dm' })} data-testid="course-all-topics">All topics</a>
      <button type="button" className="mk-btn mk-close" onClick={closeCourse} aria-label="Close the class page" title="Close"><X size={16} /></button>
    </header>
  )

  let body
  if (route.quiz) {
    body =
      bank === undefined ? (
        <p className="mk-muted">Loading the test…</p>
      ) : bank ? (
        <ClassQuiz bank={bank} seed={route.seed} />
      ) : (
        <p className="mk-warn" data-testid="dm-class-noquiz">The questions could not be loaded. Reload the page, or try again with a network. <a href={dmClassHash()}>Back to the class</a></p>
      )
  } else if (!plan) {
    body = <p className="mk-muted" data-testid="dm-class-loading">Loading the tasks…</p>
  } else {
    body = (
      <div className="dcl-page">
        <h1 className="mk-h1">Class: {plan.groups.map((g) => groupName(g.id)).join(' · ') || 'Data Mining'}</h1>
        <p className="mk-muted m-0" data-testid="dm-class-today">
          In class: {kinds.join(' and ').toLowerCase()} tasks, then a test. Write-it-yourself tasks are for home.
        </p>
        {plan.unknown.length > 0 && (
          <p className="mk-warn" data-testid="dm-class-unknown">No tasks for {plan.unknown.map((g) => `“${g}”`).join(', ')}: skipped. (The topics of the class are set in src/data/dmClass.ts.)</p>
        )}
        {noClassTasks.length > 0 && (
          <p className="mk-note" data-testid="dm-class-notasks">{noClassTasks.map((g) => groupName(g.id)).join(', ')}: no {kinds.join(' or ').toLowerCase()} task, so its questions are in the test.</p>
        )}
        <div className="dcl-row">
          <Teacher plan={plan} />
          <PythonStatus needed={needsPython} />
        </div>
        {section ? (
          <DmCodeView
            sections={[section]}
            section={section}
            t={route.t}
            tabs={null}
            label={<span className="dc-codelabel" data-testid="dm-class-label">{kinds.join(' · ')}</span>}
            address={(t) => dmClassHash(t)}
            nextChapter={null}
            onAll={() => (location.hash = courseHash({ course: 'dm' }))}
            finish={{ unit: 'class practice', after: <><TestCard bank={bank} /><Homework plan={plan} bank={bank} /></> }}
          />
        ) : (
          <div className="space-y-3" data-testid="dm-class-empty">
            <p className="mk-note">There are no tasks for this class yet. The test and the study cards still work.</p>
            <TestCard bank={bank} />
            <Homework plan={plan} bank={bank} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mk-root dc-root" data-testid="dm-class-page" data-step={!route.quiz && !!section || undefined}>
      {header}
      <div className="dc-body">
        <div className="dc-main">
          <div className="mk-wrap">{body}</div>
        </div>
      </div>
    </div>
  )
}

function ClassQuiz({ bank, seed }: { bank: ExamBank; seed: number | null }) {
  const given = useMemo(() => buildClassTest(bank, DM_CLASS_GROUPS, DM_GROUPS, DM_CLASS_TEST_SIZE, seed ?? 1), [bank, seed])
  if (!given)
    return (
      <p className="mk-warn" data-testid="dm-class-noquiz">There is no test for these topics yet: too few questions. <a href={dmClassHash()}>Back to the class</a></p>
    )
  return (
    <>
      <div className="mk-card dcl-test" data-testid="dm-class-phones-card"><PhoneTest bank={bank} /></div>
      <DmTestView bank={bank} chapters={[]} route={{ course: 'dm', topic: null, q: null, gen: null, seed: null }} given={given} />
    </>
  )
}
