// "Test this section" at the end of a section of `#practice=exam` (and in the section list): the end-of-section test and the same
// questions as a class quiz. The test is an exam of the mock exam page (src/core/sectionTest.ts); this card only opens it.
import { useMemo } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { drawPaper } from '../core/examBank'
import { parseBests, bestsKey } from '../core/mockAttempt'
import { sectionTest, sectionTestExamId, sectionTestHash } from '../core/sectionTest'
import { SECTION_TESTS } from '../data/examPrep/sectionTests'
import { SECTION_NAMES } from '../core/mockReview'
import { safeStore } from '../core/voteStorage'
import { useLab } from './store'
import { ClassQuizButton } from './SectionTestBar'

const local = safeStore(() => localStorage)

/** Opens a section's test (the practice page is closed under it, as the "Mock exam" button of the list does). */
export function openSectionTest(sectionId: string, seed = 1) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = sectionTestHash(sectionId, seed)
}

/** The best score of a section's test on this device, "5 / 7", or null. */
export function bestOfSectionTest(sectionId: string): string | null {
  const b = parseBests(local.get(bestsKey('dbms')))[`public:${sectionTestExamId(sectionId)}`]
  return b ? `${b.score} / ${b.max}` : null
}

export function SectionTestCard({ sectionId }: { sectionId: string }) {
  const def = SECTION_TESTS[sectionId]
  const best = useMemo(() => bestOfSectionTest(sectionId), [sectionId])
  const name = SECTION_NAMES[sectionId]
  if (!def) return null
  // the class quiz needs the questions: the banks are loaded when it is pressed, not with the page
  const load = async () => {
    const bank = await (await import('../data/examBanks')).loadPublicBank('dbms')
    if (!bank) return null
    const exam = sectionTest(bank, sectionId).exam
    return exam ? { bank, paper: drawPaper(bank, exam, 1) } : null
  }
  return (
    <div className="rounded-lg p-4 space-y-2" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }} data-testid="section-test-card">
      <div className="font-semibold flex items-center gap-2"><ClipboardCheck size={18} /> End of the section{name ? `: ${name[1]}` : ''}</div>
      <p className="m-0" style={{ color: 'var(--muted)' }}>
        {def.count} short pick-one questions on the whole section, one per screen, with a score and what to review at the end.{best ? ` Best so far: ${best}.` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => openSectionTest(sectionId)} data-testid="section-test-start">Test this section</button>
        <ClassQuizButton sectionId={sectionId} seed={1} load={load} className="btn" />
      </div>
    </div>
  )
}
