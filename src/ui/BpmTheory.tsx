// "Theory in short" of Business Process Management (`#course=bpm&theory=<chapter>&tab=<tab>`, `#course=bpm` = the start): a
// page of its own on the screen shared with the other courses (TheoryShort.tsx). Texts and figures: src/data/bpmShort/.
// Quaera Flow links here, so the address is a public interface.
import { GraduationCap, X } from 'lucide-react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { mockHash } from '../core/mockLink'
import { CHAPTERS } from '../data/bpmShort/chapters'
import { withFigures } from './BpmShortFigure'
import { seenStore } from './seenStore'
import { TheoryShort } from './TheoryShort'
import './mockExam.css'
import './dmCourse.css'
import './bpmShort.css'

const { see, useSeen } = seenStore('stratalab.bpm-short.v1')
const MINUTES = CHAPTERS.reduce((n, c) => n + c.minutes, 0)
const MOCK = mockHash({ course: 'bpm' })

const close = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export default function BpmTheory({ route }: { route: CourseRoute }) {
  return (
    <div className="mk-root dc-root bpm-theory" data-testid="bpm-theory">
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); close() }}>Quaera Lab</a>
        <span className="mk-muted">BPM · Theory in short</span>
        <a className="mk-btn primary" href={MOCK} data-testid="theory-to-mock"><GraduationCap size={14} aria-hidden="true" /> Mock exam</a>
        <button type="button" className="mk-btn mk-close" onClick={close} aria-label="Close the theory" title="Back to the workbench"><X size={16} /></button>
      </header>
      <div className="dc-body">
        <TheoryShort
          book={{
            chapters: CHAPTERS,
            minutes: MINUTES,
            course: 'Business Process Management (unofficial student notes)',
            theory: route.theory ?? '1',
            tab: route.tab,
            hashOf: (theory, tab) => courseHash({ course: 'bpm', theory, tab }),
            back: { href: MOCK, label: 'Mock exam' },
            intro: 'Unofficial student notes, not course material: our own words and examples. Read a chapter, then test yourself in the mock exam.',
            figures: withFigures,
            // "chN" → ten questions of that chapter (src/core/mockPreset.ts)
            linkHref: (chapter) => mockHash({ course: 'bpm', exam: `preset-quick~${chapter}`, seed: 1 }),
            useSeen,
            see,
            end: (
              <>
                <span>That was the last chapter. Now test yourself:</span>
                <a className="mk-btn primary" href={MOCK} data-testid="theory-mock">Mock exam</a>
              </>
            ),
          }}
        />
      </div>
    </div>
  )
}
