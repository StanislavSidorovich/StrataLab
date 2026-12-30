// "Theory in short" of the courses that have no study page yet: Business Process Management (`#course=bpm&theory=<chapter>&tab=<tab>`)
// and Data Governance (`#course=dg&…`); `#course=<id>` = the start. One page for both, on the screen shared with the other
// courses (TheoryShort.tsx). Texts and figures: src/data/bpmShort/, src/data/dgShort/.
// Quaera Flow links to the BPM one, so its address is a public interface.
import { GraduationCap, X } from 'lucide-react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import type { ShortChapter } from '../core/dmShort'
import { mockHash } from '../core/mockLink'
import { CHAPTERS as BPM_CHAPTERS } from '../data/bpmShort/chapters'
import { CHAPTERS as DG_CHAPTERS } from '../data/dgShort/chapters'
import type { CourseButtonsProps } from './CourseButtons'
import { bpmFigures, dgFigures } from './courseShortFigure'
import { seenStore } from './seenStore'
import { TheoryShort } from './TheoryShort'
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
  store: ReturnType<typeof seenStore>
}

const COURSES: Record<string, Course> = {
  bpm: { short: 'BPM', name: 'Business Process Management', chapters: BPM_CHAPTERS, figures: bpmFigures, rail: 'bpm-rail', store: seenStore('stratalab.bpm-short.v1') },
  dg: { short: 'DG', name: 'Data Governance', chapters: DG_CHAPTERS, figures: dgFigures, rail: 'dg-rail', mockNote: '18, 20 or 36 questions', store: seenStore('stratalab.dg-short.v1') },
}

const close = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export default function CourseTheory({ route }: { route: CourseRoute }) {
  const id = route.course
  const c = COURSES[id]
  const mock = mockHash({ course: id })
  return (
    <div className="mk-root dc-root bpm-theory" data-testid={`${id}-theory`}>
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); close() }}>Quaera Lab</a>
        <span className="mk-muted">{c.short} · Theory in short</span>
        <a className="mk-btn primary" href={mock} data-testid="theory-to-mock"><GraduationCap size={14} aria-hidden="true" /> Mock exam</a>
        <button type="button" className="mk-btn mk-close" onClick={close} aria-label="Close the theory" title="Back to the workbench"><X size={16} /></button>
      </header>
      <div className="dc-body">
        <TheoryShort
          key={id}
          book={{
            chapters: c.chapters,
            minutes: c.chapters.reduce((n, x) => n + x.minutes, 0),
            course: `${c.name} (unofficial student notes)`,
            theory: route.theory ?? '1',
            tab: route.tab,
            hashOf: (theory, tab) => courseHash({ course: id, theory, tab }),
            entry: { id: c.rail, mock, mockNote: c.mockNote },
            intro: 'Unofficial student notes, not course material: our own words and examples. Read a chapter, then test yourself in the mock exam.',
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
          }}
        />
      </div>
    </div>
  )
}
