// The Courses page (`#courses`): one card per course, all five alike: a scheme, what it teaches, its size, how much of "Theory in short"
// is read, then Theory, Tests and Mock exam, and at the bottom what only that course has. The sixth cell says how preparing works. Above them "Continue" at the last
// course page visited. Every number is counted from the course's own chapters and banks. Rules: src/core/courses.ts.
import { ArrowRight, ExternalLink, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { bestsKey, parseBests } from '../core/mockAttempt'
import {
  chaptersRead,
  continueOf,
  COURSE_IDS,
  COURSE_NAMES,
  mockExamHash,
  parseCourseLast,
  progressWords,
  testsHash,
  theoryHash,
  type CourseId,
} from '../core/courses'
import { chapterCount, parseSeen, SHORT_KEY, type ShortChapter } from '../core/dmShort'
import { readLastPractice } from '../core/practiceLast'
import { PAGE_SECTIONS } from '../data/examPrep'
import { DBMS_SHORT_KEY } from '../core/dbmsShort'
import { sectionTestExamId } from '../core/sectionTest'
import { loadPublicBank } from '../data/examBanks'
import { SECTION_TESTS } from '../data/examPrep/sectionTests'
import { CHAPTERS as BI } from '../data/biShort/chapters'
import { CHAPTERS as BPM } from '../data/bpmShort/chapters'
import { CHAPTERS as DBMS } from '../data/dbmsShort/chapters'
import { CHAPTERS as DG } from '../data/dgShort/chapters'
import DM from '../data/dmShort/chapters.json'
import { CourseArt } from './CourseArt'
import { readCourseLast } from './courseHashes'
import { usePageShown } from './engineGate'
import { HowItWorks } from './HowItWorks'
import './coursesPage.css'

interface Special {
  label: string
  href: string
  /** leaves Lab */
  out?: boolean
}

interface CardData {
  chapters: ShortChapter[]
  /** where this course's read marks are kept */
  seenKey: string
  learn: string
  special: Special[]
}

const CARDS: Record<CourseId, CardData> = {
  dbms: {
    chapters: DBMS,
    seenKey: DBMS_SHORT_KEY,
    learn: 'Build tables in T-SQL and make the database enforce its own rules.',
    special: [{ label: 'SQL practice', href: '#practice=exam' }],
  },
  dm: {
    chapters: DM as ShortChapter[],
    seenKey: SHORT_KEY,
    learn: 'Prepare data, find segments and rules, and judge what a model says.',
    special: [
      { label: 'Study cards and questions', href: '#course=dm' },
      { label: 'Whole project', href: '#project=dm' },
    ],
  },
  bpm: {
    chapters: BPM,
    seenKey: 'stratalab.bpm-short.v1',
    learn: 'Model a business process, find its waste and redesign it.',
    special: [{ label: 'Draw it in Quaera Flow', href: 'https://flow.quaera.app', out: true }],
  },
  dg: {
    chapters: DG,
    seenKey: 'stratalab.dg-short.v1',
    learn: 'Decide who answers for data, how its quality is measured and how mature the practice is.',
    special: [
      { label: 'Case questions, in the mock exam', href: '#mock=dg' },
      { label: 'Exam sprint', href: '#course=dg&theory=sprint' },
    ],
  },
  bi: {
    chapters: BI,
    seenKey: 'stratalab.bi-short.v1',
    learn: 'Design a data warehouse, load it every night and read it through reports.',
    special: [{ label: 'Build the pipeline', href: '#course=bi&build=1' }],
  },
}

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** The section whose test opens from the DBMS card: the first one with no score yet. */
function dbmsSection(): string {
  const bests = parseBests(read(bestsKey('dbms')))
  const ids = Object.keys(SECTION_TESTS)
  return ids.find((id) => !bests[`public:${sectionTestExamId(id)}`]) ?? ids[0]
}

const close = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

interface Counted {
  questions?: number
  topics: { id: string; title: string }[]
}

/** The banks, for the number of questions of each card (and the topic names of "Continue"). A bank that does not load is left out. */
function useBanks() {
  const [banks, setBanks] = useState<Partial<Record<CourseId, Counted>>>({})
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    let live = true
    const all = COURSE_IDS.map((id) =>
      loadPublicBank(id).then(
        (bank) => live && bank && setBanks((b) => ({ ...b, [id]: { questions: bank.questions.length, topics: bank.topics } })),
        () => {},
      ),
    )
    void Promise.all(all).then(() => live && setSettled(true))
    return () => void (live = false)
  }, [])
  usePageShown(settled)
  return banks
}

function Card({ id, questions, section }: { id: CourseId; questions?: number; section: string }) {
  const { short, name } = COURSE_NAMES[id]
  const c = CARDS[id]
  const progress = chaptersRead(c.chapters, parseSeen(read(c.seenKey)))
  const minutes = c.chapters.reduce((n, x) => n + (x.single ? 0 : x.minutes), 0)
  return (
    <li className="cp-card" data-testid="course-card" data-course={id}>
      <div className="cp-head">
        <CourseArt id={id} />
        <div className="cp-title">
          <h2 className="cp-name">
            {name} <span className="cp-short">{short}</span>
          </h2>
          <p className="cp-learn">{c.learn}</p>
        </div>
      </div>
      <p className="cp-size" data-testid="course-size">
        {chapterCount(c.chapters)} chapters · {minutes} min to read{questions ? ` · ${questions} questions` : ''}
      </p>
      <div className="cp-progress" data-testid="course-progress">
        <span>{progressWords(progress)}</span>
        {progress.read > 0 && (
          <span className="cp-bar" aria-hidden="true">
            <i style={{ width: `${(100 * progress.read) / progress.total}%` }} />
          </span>
        )}
      </div>
      <div className="cp-actions">
        <a className="mk-btn primary" href={theoryHash(id)} data-testid="course-theory" aria-label={`Theory: ${name}`}>Theory</a>
        <a className="mk-btn" href={testsHash(id, section)} data-testid="course-tests" aria-label={`${id === 'dbms' ? 'Section tests' : 'Tests'}: ${name}`}>
          {id === 'dbms' ? 'Section tests' : 'Tests'}
        </a>
        <a className="mk-btn" href={mockExamHash(id)} data-testid="course-mock" aria-label={`Mock exam: ${name}`}>Mock exam</a>
      </div>
      <div className="cp-special">
        {c.special.map((s) => (
          <a key={s.label} href={s.href} data-testid="course-special" {...(s.out ? { target: '_blank', rel: 'noopener' } : {})}>
            {s.label} {s.out ? <ExternalLink size={13} aria-label="(opens outside Lab)" /> : <ArrowRight size={13} aria-hidden="true" />}
          </a>
        ))}
      </div>
    </li>
  )
}

export default function CoursesPage() {
  const banks = useBanks()
  const stored = parseCourseLast(readCourseLast())
  // the exam practice page changes its section without a new address: its own memory of the section is the fresh one
  const practice = stored?.kind === 'practice' ? readLastPractice() : null
  const last = stored && practice?.kind === 'exam' && practice.at ? { ...stored, topic: practice.at } : stored
  const go = last && continueOf(last, CARDS[last.course].chapters, last.kind === 'practice' ? PAGE_SECTIONS : banks[last.course]?.topics)
  const section = dbmsSection()
  return (
    <div className="mk-root cp-root" data-testid="courses-page">
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); close() }}>Quaera Lab</a>
        <h1 className="mk-title">Courses</h1>
        <button type="button" className="mk-btn mk-close" onClick={close} aria-label="Close the courses page" title="Back to the workbench"><X size={16} /></button>
      </header>
      <main className="cp-wrap">
        {go ? (
          <a className="cp-continue" href={go.href} data-testid="courses-continue">
            <span>{go.label}</span> <ArrowRight size={16} aria-hidden="true" />
          </a>
        ) : (
          <p className="cp-start" data-testid="courses-start">Start with a chapter, then its test, then the mock.</p>
        )}
        <ul className="cp-grid">
          {COURSE_IDS.map((id) => (
            <Card key={id} id={id} questions={banks[id]?.questions} section={section} />
          ))}
          <HowItWorks />
        </ul>
        <p className="cp-note">Unofficial student study material, not course material.</p>
      </main>
    </div>
  )
}
