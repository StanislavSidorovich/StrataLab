// "Theory in short" of the courses that have no study page yet: Business Process Management (`#course=bpm&theory=<chapter>&tab=<tab>`)
// Data Governance (`#course=dg&…`) and Business Intelligence (`#course=bi&…`); `#course=<id>` = the start. One page for both, on the screen shared with the other
// courses (TheoryShort.tsx). Texts and figures: src/data/bpmShort/, src/data/dgShort/, src/data/biShort/.
// The same page holds the courses' short tests (CourseTest.tsx: `&tests=1`, `&test=<id>`, `&mistakes=1`), and Business
// Intelligence's "Build the pipeline" (BiPipeline.tsx: `&build=1`).
// Quaera Flow links to the BPM one, so its address is a public interface.
import { GraduationCap, ListChecks, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { mistakeTopics, partOfPage, testChapters, type TheoryCourse } from '../core/courseTest'
import { mistakeIds } from '../core/dmMistakes'
import type { ShortChapter } from '../core/dmShort'
import type { ExamBank } from '../core/examBank'
import { mockHash } from '../core/mockLink'
import { loadPublicBank } from '../data/examBanks'
import { CHAPTERS as BI_CHAPTERS } from '../data/biShort/chapters'
import { CHAPTERS as BPM_CHAPTERS } from '../data/bpmShort/chapters'
import { CHAPTERS as DG_CHAPTERS } from '../data/dgShort/chapters'
import type { CourseButtonsProps } from './CourseButtons'
import { CourseSwitch } from './CourseSwitch'
import { ChapterTestCard, TestList, TestRun, testHash } from './CourseTest'
import { courseMarks, dropRun, readRun } from './courseTestStore'
import BiPipeline from './BiPipeline'
import { BiSprint } from './BiSprint'
import { biFigures, bpmFigures, dgFigures } from './courseShortFigure'
import { DgSprint } from './DgSprint'
import { usePageShown } from './engineGate'
import { seenStore } from './seenStore'
import { ShortRail, TheoryShort, type TheoryBook } from './TheoryShort'
import './mockExam.css'
import './dmCourse.css'
import './bpmShort.css'

interface Course {
  short: string
  name: string
  chapters: ShortChapter[]
  figures: (html: string) => string
  rail: CourseButtonsProps['id']
  mockNote?: string
  /** added to the line under the start page's title */
  note?: string
  store: ReturnType<typeof seenStore>
  /** the cards of the "Exam sprint" page, when the course has one */
  Sprint?: (p: { print?: number }) => ReturnType<typeof DgSprint>
}

const COURSES: Record<string, Course> = {
  bpm: { short: 'BPM', name: 'Business Process Management', chapters: BPM_CHAPTERS, figures: bpmFigures, rail: 'bpm-rail', store: seenStore('stratalab.bpm-short.v1') },
  dg: { short: 'DG', name: 'Data Governance', chapters: DG_CHAPTERS, figures: dgFigures, rail: 'dg-rail', mockNote: '18, 20 or 36 questions', store: seenStore('stratalab.dg-short.v1'), Sprint: DgSprint },
  bi: { short: 'BI', name: 'Business Intelligence', chapters: BI_CHAPTERS, figures: biFigures, rail: 'bi-rail', note: 'Not covered by these notes: warehouse administration and security, and parameters for a dynamic load.', store: seenStore('stratalab.bi-short.v1'), Sprint: BiSprint },
}

const close = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** The course's bank, loaded with the page: a test then starts without the network. */
function useBank(course: string) {
  const [state, setState] = useState<{ course: string; bank: ExamBank | null; failed: boolean }>({ course, bank: null, failed: false })
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let live = true
    loadPublicBank(course).then(
      (bank) => live && setState({ course, bank, failed: !bank }),
      () => live && setState({ course, bank: null, failed: true }),
    )
    return () => void (live = false)
  }, [course, turn])
  const mine = state.course === course ? state : { bank: null, failed: false }
  return { bank: mine.bank, failed: mine.failed, retry: () => setTurn(turn + 1) }
}

/** "Tests by topic" and "My mistakes", under the chapters of the list on the left. */
function RailTests({ course, bank, route }: { course: TheoryCourse; bank: ExamBank; route: CourseRoute }) {
  const wrong = mistakeIds(courseMarks[course].useMarks(), mistakeTopics(bank)).length
  return (
    <>
      <li className="th-rail-head">Tests</li>
      <li>
        <a className="dc-rail-row th-rail-row" href={courseHash({ course, tests: true })} aria-current={route.tests ? 'true' : undefined} data-testid="rail-tests">
          <span className="dc-rail-t">Tests by topic</span>
        </a>
      </li>
      <li>
        <a className="dc-rail-row th-rail-row" href={testHash(course, 'mistakes')} aria-current={route.mistakes ? 'true' : undefined} onClick={() => readRun(course, 'mistakes', bank)?.done && dropRun(course, 'mistakes')} data-testid="rail-mistakes">
          <span className="dc-rail-t">My mistakes</span>
          {wrong > 0 && <span className="dc-rail-c">{wrong}</span>}
        </a>
      </li>
    </>
  )
}

/** Business Intelligence's trainer, under the tests in the list (it needs no questions, so it shows before they load). */
const PipelineRow = ({ current }: { current: boolean }) => (
  <li>
    <a className="dc-rail-row th-rail-row" href={courseHash({ course: 'bi', build: true })} aria-current={current ? 'true' : undefined} data-testid="rail-pipeline">
      <span className="dc-rail-t">Build the pipeline</span>
    </a>
  </li>
)

export default function CourseTheory({ route }: { route: CourseRoute }) {
  const id = route.course as TheoryCourse
  const c = COURSES[id]
  const mock = mockHash({ course: id })
  const { bank, failed, retry } = useBank(id)
  usePageShown(!!bank || failed)
  const chapters = useMemo(() => (bank ? testChapters(id, c.chapters.filter((x) => !x.single), bank) : []), [id, c, bank])
  const testing = !!(route.tests || route.test || route.mistakes)
  // the pages beside the theory: the tests, and the trainer
  const beside = testing || !!route.build
  const book: TheoryBook = {
    chapters: c.chapters,
    // reading time: the "Exam sprint" page is not reading
    minutes: c.chapters.reduce((n, x) => n + (x.single ? 0 : x.minutes), 0),
    course: `${c.name} (unofficial student notes)`,
    theory: route.theory ?? '1',
    tab: route.tab,
    hashOf: (theory, tab) => courseHash({ course: id, theory, tab }),
    entry: { id: c.rail, mock, mockNote: c.mockNote },
    intro: 'Unofficial student notes, not course material: our own words and examples. Read a chapter, take its short test, then the mock exam.' + (c.note ? ` ${c.note}` : ''),
    figures: c.figures,
    // "chN" → ten questions of that chapter (src/core/mockPreset.ts)
    linkHref: (chapter) => mockHash({ course: id, exam: `preset-quick~${chapter}`, seed: 1 }),
    useSeen: c.store.useSeen,
    see: c.store.see,
    end: (
      <>
        <span>That was the last chapter. Now test yourself:</span>
        <a className="mk-btn primary" href={mock} data-testid="theory-mock">Mock exam</a>
      </>
    ),
    // a chapter in two parts is tested at the end of the second
    chapterEnd: (page) => {
      const part = partOfPage(id, page.id)
      const chapter = chapters.find((x) => x.id === part)
      const after = c.chapters[c.chapters.indexOf(page) + 1]
      return bank && chapter && partOfPage(id, after?.id ?? '') !== part ? <ChapterTestCard course={id} bank={bank} chapters={chapters} chapter={chapter} /> : null
    },
    railExtra: (
      <>
        {bank ? <RailTests course={id} bank={bank} route={route} /> : id === 'bi' && <li className="th-rail-head">Tests</li>}
        {id === 'bi' && <PipelineRow current={!!route.build} />}
      </>
    ),
    // "Exam sprint" (DG, BI): the cards, and under them the table they came after
    panel: (page) =>
      c.Sprint && page.id === 'sprint' ? (
        <>
          <div className="mk-card th-panel">
            <c.Sprint />
          </div>
          <details className="mk-card th-panel th-text th-signals" data-testid="sprint-table">
            <summary>If the question says …, think of …</summary>
            <div dangerouslySetInnerHTML={{ __html: page.ideas }} />
          </details>
          {id === 'bi' && <p className="th-panel">The order of a night load is easier to remember once you have built it: <a href={courseHash({ course: 'bi', build: true })} data-testid="sprint-pipeline">Build the pipeline</a>.</p>}
          <div className="mk-row th-done" data-testid="theory-end">{book.end}</div>
        </>
      ) : null,
  }
  // the print view is a sheet of its own: nothing else on the page may print with it
  if (c.Sprint && route.print) return <c.Sprint print={route.print} />
  return (
    <div className="mk-root dc-root bpm-theory" data-testid={`${id}-theory`}>
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); close() }}>Quaera Lab</a>
        <CourseSwitch course={id} kind={testing ? 'tests' : 'theory'} />
        <span className="mk-muted">{route.build ? 'Build the pipeline' : testing ? 'Tests' : 'Theory in short'}</span>
        {beside
          ? <a className="mk-btn" href={courseHash({ course: id, theory: '1' })} data-testid="test-to-theory">Theory</a>
          : <a className="mk-btn" href={courseHash({ course: id, tests: true })} data-testid="theory-to-tests"><ListChecks size={14} aria-hidden="true" /> Tests</a>}
        <a className="mk-btn primary" href={mock} data-testid="theory-to-mock"><GraduationCap size={14} aria-hidden="true" /> Mock exam</a>
        <button type="button" className="mk-btn mk-close" onClick={close} aria-label="Close the theory" title="Back to the workbench"><X size={16} /></button>
      </header>
      <div className="dc-body">
        {route.build ? (
          <>
            <ShortRail book={book} current={null} onTheoryPage={false} />
            <div className="dc-main">
              <BiPipeline level={route.level} />
            </div>
          </>
        ) : testing ? (
          <>
            <ShortRail book={book} current={null} onTheoryPage={false} />
            <div className="dc-main">
              <div className="mk-wrap">
                {failed ? (
                  <p className="mk-warn" role="alert" data-testid="test-failed">The questions did not load. Check the connection. <button type="button" className="mk-btn" onClick={retry}>Try again</button></p>
                ) : !bank ? (
                  <p data-testid="test-loading">Loading the questions…</p>
                ) : route.tests ? (
                  <>
                    <TestList course={id} bank={bank} chapters={chapters} />
                    {id === 'bi' && <p>Also: <a href={courseHash({ course: 'bi', build: true })} data-testid="tests-pipeline">Build the pipeline</a>, a small trainer on the order of a night load.</p>}
                  </>
                ) : (
                  <TestRun key={`${id}:${route.mistakes ? 'mistakes' : route.test}`} course={id} bank={bank} chapters={chapters} route={route} />
                )}
              </div>
            </div>
          </>
        ) : (
          <TheoryShort key={id} book={book} />
        )}
      </div>
    </div>
  )
}
