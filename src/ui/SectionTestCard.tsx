// "Test this section" at the end of a section of `#practice=exam` (and in the section list): the end-of-section test and the same
// questions as a class quiz. The test is an exam of the mock exam page (src/core/sectionTest.ts); this card only opens it.
import { useMemo } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { drawPaper } from '../core/examBank'
import { parseBests, bestsKey } from '../core/mockAttempt'
import { classTest, classTestExamId, sectionTest, sectionTestExamId, inlineTestHash, sectionTestHash, withSectionTests } from '../core/sectionTest'
import { mockHash } from '../core/mockLink'
import { SECTION_TESTS } from '../data/examPrep/sectionTests'
import { SECTION_NAMES } from '../core/mockReview'
import { safeStore } from '../core/voteStorage'
import { useLab } from './store'
import { ClassQuizButton } from './SectionTestBar'

const local = safeStore(() => localStorage)

function openTest(hash: string) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = hash
}

/**
 * Opens a section's test. On the exam practice page it opens inside the page (the rail stays; a new history entry, so Back returns
 * to the tasks); anywhere else (the class page, no practice page open) it is the full-screen mock page, as the "Mock exam" button of the list.
 */
export function openSectionTest(sectionId: string, seed = 1) {
  const s = useLab.getState()
  if (s.practiceBook === 'exam' && !s.examClass) {
    history.pushState({ labTest: true }, '', location.pathname + location.search + inlineTestHash(sectionId, seed))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } else openTest(sectionTestHash(sectionId, seed))
}

/** The best score of a test on this device, "5 / 7", or null. */
function bestOfExam(examId: string): string | null {
  const b = parseBests(local.get(bestsKey('dbms')))[`public:${examId}`]
  return b ? `${b.score} / ${b.max}` : null
}

export const bestOfSectionTest = (sectionId: string) => bestOfExam(sectionTestExamId(sectionId))

/** At the end of a section; `forClass` (the class page) asks only about the class's parts. */
export function SectionTestCard({ sectionId, forClass = false }: { sectionId: string; forClass?: boolean }) {
  const def = SECTION_TESTS[sectionId]
  const examId = forClass ? classTestExamId() : sectionTestExamId(sectionId)
  const best = useMemo(() => bestOfExam(examId), [examId])
  const name = SECTION_NAMES[sectionId]
  if (!def) return null
  // the class quiz needs the questions: the banks are loaded when it is pressed, not with the page
  const load = async () => {
    const bank = await (await import('../data/examBanks')).loadPublicBank('dbms')
    if (!bank) return null
    const exam = (forClass ? classTest(bank) : sectionTest(bank, sectionId)).exam
    return exam ? { bank: withSectionTests(bank), paper: drawPaper(bank, exam, 1) } : null
  }
  return (
    <div className="rounded-lg p-4 space-y-2" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }} data-testid="section-test-card">
      <div className="font-semibold flex items-center gap-2"><ClipboardCheck size={18} /> {forClass ? 'Class test' : `End of the section${name ? `: ${name[1]}` : ''}`}</div>
      <p className="m-0" style={{ color: 'var(--muted)' }}>
        {def.count} short pick-one questions on {forClass ? "today's topics" : 'the whole section'}, one per screen, with a score and what to review at the end.{best ? ` Best so far: ${best}.` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => (forClass ? openTest(mockHash({ course: 'dbms', exam: examId, seed: 1 })) : openSectionTest(sectionId))} data-testid="section-test-start">{forClass ? 'Take the class test' : 'Test this section'}</button>
        <ClassQuizButton sectionId={sectionId} seed={1} load={load} className="btn" />
      </div>
    </div>
  )
}
