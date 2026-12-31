// The strip over a section test (`#mock=dbms&exam=sect-<section>`): back to the section, the same questions as a class quiz in lesson
// mode (QR, phones, Reveal with shares: the existing room, src/ui/LessonRoom.tsx; the questions go in as a lesson question pack), and
// another set of questions. Logic: src/core/sectionTest.ts.
import { useCallback, useRef, useState } from 'react'
import { ArrowLeft, QrCode, RefreshCw } from 'lucide-react'
import type { ExamBank, Paper } from '../core/examBank'
import type { MockEmbed } from './MockExam'
import { classPackText, classQuizHash, classTest, isClassExam, sectionPageHash, sectionTest } from '../core/sectionTest'
import { classHash } from '../core/classLesson'
import { mockHash } from '../core/mockLink'
import { ApiError, roomState } from '../core/voteApi'
import { openPack } from './lessonPackStore'
import { classOrigin } from './classOrigin'
import { rememberQuizReturn } from './quizReturn'

/** Can phones' room be reached? A question about a room that does not exist is answered `null` by a working server. */
export async function roomReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  try {
    await roomState('QQQQQ')
    return true
  } catch (e) {
    return !(e instanceof ApiError && (e.kind === 'network' || e.kind === 'not-set-up'))
  }
}

/** "Run as class quiz (QR)": the test's questions open in lesson mode as a question pack, one plan, so one room (the lesson page's Start button makes it). */
export function ClassQuizButton({ sectionId, seed, load, className = 'mk-btn', onProblem, makePack, returnTo, label, testId = 'section-test-class' }: { sectionId: string; seed: number; load: () => Promise<{ bank: ExamBank; paper: Paper } | null>; className?: string; onProblem?: (text: string | null) => void; /** another way to make the pack (the DM class test) */ makePack?: (got: { bank: ExamBank; paper: Paper }) => { id: string; text: string; count: number }; /** where Exit lesson goes */ returnTo?: string; label?: string; testId?: string }) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [force, setForce] = useState(false)
  const going = useRef(false)
  const say = (t: string | null) => {
    setProblem(t)
    onProblem?.(t)
  }
  // one click, one room: a second click while the first is working does nothing, and the same test is the same plan, so the same room
  const run = async () => {
    if (going.current) return
    going.current = true
    setBusy(true)
    say(null)
    try {
      if (!force && !(await roomReachable())) {
        say('Cannot reach the quiz room (no connection to the voting service). The test itself still works. You can open the questions anyway and count hands.')
        setForce(true)
        return
      }
      const got = await load()
      if (!got || got.paper.items.length === 0) return say('There are no test questions for this section yet.')
      const pack = makePack ? makePack(got) : classPackText(got.bank, got.paper, sectionId, seed)
      const opened = openPack(pack.text, (o) => window.confirm(`The question pack "${o.title}" is open. Replace it with this test? One pack at a time.`))
      if (!opened) return
      rememberQuizReturn(pack.id, returnTo ?? (isClassExam(got.paper.examId) ? (classOrigin() ?? classHash(1)) : sectionPageHash(sectionId)))
      location.hash = classQuizHash(pack.id, pack.count)
    } finally {
      going.current = false
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={run} disabled={busy} data-testid={testId} title="Show the questions on the projector; students answer from their phones, anonymously (QR code)">
        <QrCode size={15} /> {force && problem ? 'Open as class quiz anyway' : label ?? 'Run as class quiz (QR)'}
      </button>
      {problem && !onProblem && <span className="mk-warn" role="alert" data-testid={testId === 'section-test-class' ? 'section-test-room-problem' : `${testId}-problem`}>{problem}</span>}
    </>
  )
}

export function SectionTestBar({ sectionId, bank, paper, seed, embed }: { sectionId: string; bank: ExamBank; paper: Paper; seed: number; embed?: MockEmbed }) {
  const own = isClassExam(paper.examId)
  const info = own ? classTest(bank) : sectionTest(bank, sectionId)
  const back = classOrigin() ?? (own ? classHash(1) : null)
  const [problem, setProblem] = useState<string | null>(null)
  const load = useCallback(async () => ({ bank, paper }), [bank, paper])
  return (
    <div className="mk-card mk-sectionbar" data-testid="section-test-bar">
      <div className="mk-row">
        {embed ? (
          <button type="button" className="mk-btn" onClick={embed.onLeave} data-testid="section-test-back"><ArrowLeft size={15} /> Back to the tasks</button>
        ) : (
        /* no state change on click: it would mount the page behind before the address changes (the class page then rewrites it) */
        <a className="mk-btn" href={back ?? sectionPageHash(sectionId)} data-testid="section-test-back"><ArrowLeft size={15} /> {back ? 'Back to the class' : 'Back to the section'}</a>
        )}
        <ClassQuizButton sectionId={sectionId} seed={seed} load={load} onProblem={setProblem} />
        <a className="mk-btn" href={embed ? embed.hashOf({ seed: seed + 1 }) : mockHash({ course: 'dbms', exam: paper.examId, seed: seed + 1 })} data-testid="section-test-other"><RefreshCw size={15} /> Another set</a>
      </div>
      {info.note && <p className="mk-note" role="status" data-testid="section-test-note">{info.note}</p>}
      {problem && <p className="mk-warn" role="alert" data-testid="section-test-room-problem">{problem}</p>}
    </div>
  )
}
