// "Theory in short" of the DBMS exam prep page (`#practice=exam&theory=<chapter>&tab=<tab>`): a page of its own over the
// practice, on the screen shared with Data Mining (TheoryShort.tsx). Texts and figures: src/data/dbmsShort/.
import { GraduationCap, X } from 'lucide-react'
import { dbmsShortHash, DBMS_SHORT_KEY, type DbmsShortRoute } from '../core/dbmsShort'
import { mockHash } from '../core/mockLink'
import { CHAPTERS } from '../data/dbmsShort/chapters'
import { CourseSwitch } from './CourseSwitch'
import { DBMS_SHORT_MINUTES } from '../data/dbmsShort/meta'
import { withFigures } from './DbmsShortFigure'
import { usePageShown } from './engineGate'
import { seenStore } from './seenStore'
import { openPracticeBook } from './store'
import { TheoryShort } from './TheoryShort'
import './mockExam.css'
import './dmCourse.css'
import './dbmsShort.css'

const { see, useSeen } = seenStore(DBMS_SHORT_KEY)
const EXAM = '#practice=exam'

export default function DbmsTheory({ route }: { route: DbmsShortRoute }) {
  usePageShown()
  return (
    <div className="mk-root dc-root dbms-theory" data-testid="dbms-theory">
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); openPracticeBook(null) }}>Quaera Lab</a>
        <CourseSwitch course="dbms" kind="theory" />
        <span className="mk-muted">Theory in short</span>
        <a className="mk-link" href={EXAM} data-testid="theory-to-exam">Exam practice</a>
        <a className="mk-btn primary" href={mockHash({ course: 'dbms' })}><GraduationCap size={14} aria-hidden="true" /> Mock exam</a>
        <button type="button" className="mk-btn mk-close" onClick={() => openPracticeBook(null)} aria-label="Close the practice" title="Back to the workbench"><X size={16} /></button>
      </header>
      <div className="dc-body">
        <TheoryShort
          book={{
            chapters: CHAPTERS,
            minutes: DBMS_SHORT_MINUTES,
            course: 'Database Management Systems',
            theory: route.theory,
            tab: route.tab,
            hashOf: dbmsShortHash,
            entry: { id: 'rail', mock: mockHash({ course: 'dbms' }) },
            back: { href: EXAM, label: 'Exam practice' },
            intro: 'How to prepare: read these eight chapters, then look at the exam format in a mock exam.',
            figures: withFigures,
            linkHref: (section) => `${EXAM}&at=${section}`,
            useSeen,
            see,
            end: (
              <>
                <span>That was the last chapter. Now see the exam format:</span>
                <a className="mk-btn primary" href={mockHash({ course: 'dbms' })} data-testid="theory-mock">Mock exam</a>
                <a className="mk-btn" href={EXAM} data-testid="theory-practice">Practise on the exam page</a>
              </>
            ),
          }}
        />
      </div>
    </div>
  )
}
