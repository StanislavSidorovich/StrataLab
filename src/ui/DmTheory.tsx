// "Theory in short" of the Data Mining course (`#course=dm&theory=<chapter>&tab=<tab>`): its nine chapters on the shared screen
// (TheoryShort.tsx). Texts and figures: src/data/dmShort/ (scripts/dm-short-build.py).
import { courseHash, type CourseRoute } from '../core/courseLink'
import type { ShortChapter } from '../core/dmShort'
import { mockHash } from '../core/mockLink'
import data from '../data/dmShort/chapters.json'
import { SHORT_MINUTES } from './dmShortTotal'
import { withFigures } from './DmShortFigure'
import { usePageShown } from './engineGate'
import { seeTab, useShortSeen } from './dmShortStore'
import { TheoryShort } from './TheoryShort'

const CHAPTERS = data as ShortChapter[]

export default function DmTheory({ route }: { route: CourseRoute }) {
  usePageShown()
  return (
    <TheoryShort
      book={{
        chapters: CHAPTERS,
        minutes: SHORT_MINUTES,
        course: 'Data Mining',
        theory: route.theory!,
        tab: route.tab,
        hashOf: (theory, tab) => courseHash({ course: 'dm', theory, tab }),
        entry: { id: 'dm-rail', mock: mockHash({ course: 'dm' }) },
        back: { href: courseHash({ course: 'dm' }), label: 'All topics' },
        figures: withFigures,
        linkHref: (topic) => courseHash({ course: 'dm', topic }),
        useSeen: useShortSeen,
        see: seeTab,
        end: (
          <>
            <span>That was the last chapter. Now test yourself:</span>
            <a className="mk-btn primary" href={courseHash({ course: 'dm', sprint: true })} data-testid="theory-sprint">Exam sprint</a>
            <a className="mk-btn" href={mockHash({ course: 'dm' })} data-testid="theory-mock">Mock exam</a>
          </>
        ),
      }}
    />
  )
}
