// The start card of the mock page: the topic filter, then three one-click papers. The draws are src/core/mockPreset.ts.
import { useState } from 'react'
import { drawPaper, showPoints, type BankExam, type ExamBank } from '../core/examBank'
import { BI_LONG_TITLE } from '../core/biCourse'
import { BI_FORMAT_EXAM, BI_FORMAT_NOTE, BI_LECTURE_EXAM, BI_LECTURE_POINTS, BI_OPEN_COUNTS, BI_PICK, BI_PICK_EXAM, BI_PRACTICE_EXAM, BI_PRACTICE_POINTS, BI_SECTION_TITLES, BI_TIMER_MINUTES, biExam, biOpenCount } from '../core/biExamFormat'
import { BPM_EXAM, BPM_FORMAT, BPM_SHORT_EXAM } from '../core/bpmExam'
import { DG_EXAM, DG_FORMATS, DG_SCALE, DG_SHORT_EXAM, dgExam, dgSize } from '../core/dgExam'
import { DBMS_FORMAT_EXAM, DBMS_FORMAT_MINUTES, DBMS_OPEN_ONLY_EXAM, DEFAULT_OPEN, OPEN_COUNTS, openShort, parseOpenCount, withOpenCount } from '../core/dbmsExamFormat'
import {
  choiceKey,
  chosenUnits,
  DM_EXAM_LEVEL,
  DM_REAL_EXAM,
  parseChoice,
  PRESET_COUNT,
  PRESET_IDS,
  PRESET_TITLE,
  presetExamId,
  presetSize,
  presetUnits,
  type MockChoice,
  type PresetId,
} from '../core/mockPreset'
import { courseHash } from '../core/courseLink'
import { safeStore } from '../core/voteStorage'
import type { Best } from '../core/mockAttempt'
import { openVerifyKeys } from './VerifyKeys'

const local = safeStore(() => localStorage)

export function MockStart({ course, bank, bests, onPreset, onExam }: { bests: Record<string, Best>; course: string; bank: ExamBank; onPreset: (examId: string, untimed: boolean, open?: number, timed?: boolean) => void; onExam: (exam: BankExam, open?: number) => void }) {
  const [choice, setChoice] = useState<MockChoice>(() => parseChoice(local.get(choiceKey(course))))
  const [open, setOpen] = useState(false)
  const units = presetUnits(bank)
  if (!units.some((u) => u.count > 0)) return null
  const chosen = chosenUnits(units, choice.units)
  const all = chosen.length === units.filter((u) => u.count > 0).length
  // the real exam of the course, when the bank has it
  const realId = course === 'dm' ? DM_REAL_EXAM : course === 'bpm' ? BPM_EXAM : DBMS_FORMAT_EXAM
  const real = bank.exams.find((e) => e.id === realId)
  // BPM: its short paper keeps the exam's chapter shares and takes the place of "Quick check"
  const short = course === 'bpm' ? bank.exams.find((e) => e.id === BPM_SHORT_EXAM) : undefined
  // DBMS: the same real-format card, and a card for the three open questions alone (src/core/dbmsExamFormat.ts)
  const openOnly = bank.exams.find((e) => e.id === DBMS_OPEN_ONLY_EXAM)
  const sizeOf = (e: BankExam) => drawPaper(bank, e, e.seeds?.[0] ?? 1).items.length
  // DBMS Exam format: 1, 2 or 3 open questions (the number is not fixed)
  const openN = parseOpenCount(choice.open)
  const formatExam = real && course === 'dbms' ? withOpenCount(bank, real, openN, real.seeds?.[0] ?? 1) : null
  const formatShort = real && course === 'dbms' ? openShort(bank, real, openN, real.seeds?.[0] ?? 1) : 0

  // BI Exam format: 2 or 3 practical questions, the timer off unless asked for
  const biPaper = course === 'bi' ? biExam(bank, BI_FORMAT_EXAM, 1, choice.open) : null
  const biN = biOpenCount(choice.open)

  const keep = (next: Partial<MockChoice>) => {
    const v = { ...choice, ...next }
    setChoice(v)
    local.set(choiceKey(course), JSON.stringify(v))
  }
  // Data Governance: its two papers are not exams of the bank, they are drawn by the seed (src/core/dgExam.ts)
  const dgCards = course === 'dg' ? [DG_SHORT_EXAM, DG_EXAM].map((id) => ({ id, drawn: dgExam(bank, id, 1), format: DG_FORMATS[id], size: dgSize(id) })) : []
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : units.filter((u) => u.id === id || chosen.includes(u.id)).map((u) => u.id)
    keep({ units: next.length === units.filter((u) => u.count > 0).length ? null : next })
  }
  // Data Mining: the exam format at two levels (the paper of past exams' difficulty, and the harder one); a paper the bank cannot fill is off
  const dmCards = course === 'dm' ? [{ id: DM_EXAM_LEVEL, hard: false, title: 'Exam level', line: 'Close to past exams in difficulty' }, { id: DM_REAL_EXAM, hard: true, title: 'Harder than the exam', line: 'Harder than past exams: a pass here is a good sign' }].map((c) => {
    const exam = bank.exams.find((e) => e.id === c.id)
    const drawn = exam ? drawPaper(bank, exam, exam.seeds?.[0] ?? 1) : null
    return { ...c, exam, ok: !!exam && !!drawn && drawn.short === 0 && drawn.items.length > 0 }
  }) : []
  const start = (preset: PresetId, hard = false) => {
    keep({ preset, hard: preset === 'exam' && hard ? true : undefined })
    if (preset === 'exam' && course === 'dm') {
      const c = dmCards.find((x) => x.hard === hard)
      return c?.ok && c.exam ? onExam(c.exam) : undefined
    }
    if (preset === 'exam' && real) return onExam(real, course === 'dbms' ? openN : undefined)
    onPreset(presetExamId(preset, preset === 'exam' || all ? null : chosen), preset === 'standard' && !choice.timer)
  }

  const startSection = (id: string) => onPreset(id, false, id === BI_FORMAT_EXAM || id === BI_PRACTICE_EXAM ? biN : undefined, !!choice.examTimer)

  const about: Record<PresetId, string> = {
    quick: 'Basic and Core questions, no timer.',
    standard: `Mixed levels, ${choice.timer ? 'about 1.5 minutes a question' : 'no timer'}.`,
    exam: real && course === 'dbms'
      ? `Expected format, ${DBMS_FORMAT_MINUTES} minutes, all topics: 10 pick-one questions for 10 points and open questions, always 10 points in total, that you grade yourself.`
      : real && course === 'bpm'
      ? `The official format is not announced. Our working guess: ${BPM_FORMAT.questions} pick-one questions, ${BPM_FORMAT.minutes} minutes, chapters 1 to 8 in the shares of the question bank.`
      : real
      ? 'The real format: 30 questions, 45 minutes, a wrong answer costs points. All topics.'
      : course === 'bi'
      ? '30 questions from all seven chapters, 45 minutes.'
      : '30 questions over all lectures, 45 minutes, in the exam\'s style, written from the course slides.',
  }

  return (
    <section className={`mk-card mk-start${formatExam || biPaper ? ' mk-start-format' : ''}`} data-testid="mock-start" aria-label="Start a mock exam">
      <div className="mk-pick">
        <h2 className="mk-step">1. Topics <span>(optional)</span></h2>
        <button type="button" className="mk-btn" data-testid="topics-all" aria-pressed={all} onClick={() => keep({ units: null })}>All</button>
        <button type="button" className="mk-btn" data-testid="topics-choose" aria-expanded={open} onClick={() => setOpen(!open)}>Choose…</button>
        {!all && <span className="mk-muted" data-testid="topics-count">{chosen.length} chosen</span>}
        <p className="mk-muted mk-pickhint" data-testid="topics-hint">
          {formatExam
            ? 'For example, only the lectures from Lecture 9 on. Your choice applies to Quick check and Standard only.'
            : <>{course === 'dbms' ? 'For example, only the lectures from Lecture 9 on.' : 'For example, only the chapters you want to repeat.'} Your choice applies to {short || course === 'dg' ? 'Standard' : 'Quick check and Standard'}; {short || course === 'dg' ? 'Short exam and ' : ''}{course === 'dg' ? 'Exam format' : course === 'dm' && real ? 'Exam level and Harder than the exam' : real && (course === 'dbms' || course === 'bpm') ? 'Exam format' : course === 'bi' ? BI_LONG_TITLE : 'Exam-like'}{course === 'dbms' && openOnly ? ' and Open questions only' : ''}{biPaper ? ' and Exam format' : ''} always use{biPaper || short || course === 'dg' || (course === 'dbms' && openOnly) || (course === 'dm' && real) ? '' : 's'} all topics.</>}
        </p>
      </div>
      {chosen.length === 0 && <p className="mk-warn" role="alert" data-testid="topics-none">Choose at least one topic for Quick check and Standard.</p>}
      {open && (
        <div className="mk-units" data-testid="mock-units" role="group" aria-label="Topics">
          {units.map((u) => (
            <label key={u.id} data-empty={!u.count || undefined}>
              <input type="checkbox" disabled={!u.count} checked={chosen.includes(u.id)} onChange={() => toggle(u.id)} />
              <span>{u.label} <span className="mk-muted">{u.count ? `(${u.count})` : 'coming'}</span></span>
            </label>
          ))}
          <button type="button" className="mk-link" onClick={() => keep({ units: [] })} data-testid="topics-clear">Clear all</button>
        </div>
      )}
      <h2 className="mk-step mk-step2">2. Pick a paper</h2>
      <div className="mk-presets">
        {biPaper && (
          <div className="mk-preset mk-preset-box mk-preset-wide" data-testid="preset-format" onClick={(e) => !(e.target as HTMLElement).closest('.mk-openpick, .mk-alone, label') && startSection(BI_FORMAT_EXAM)}>
            <div className="mk-wide-col">
              <span><b>Exam format</b> {biPaper.fixed!.length} questions, 20 points</span>
              <span className="mk-muted">{BI_PICK.count} multiple choice ({BI_PICK.points}), 1 lecture question ({BI_LECTURE_POINTS}), {biN} practical questions ({BI_PRACTICE_POINTS}). You grade the open answers yourself.</span>
              <span className="mk-muted" data-testid="bi-format-note">{BI_FORMAT_NOTE}</span>
            </div>
            <div className="mk-wide-col">
              <div className="mk-openpick" role="group" aria-label="Practical questions" data-testid="open-count">
                <span className="mk-muted">Practical questions:</span>
                {BI_OPEN_COUNTS.map((c) => (
                  <button key={c} type="button" className="mk-btn" aria-pressed={biN === c} data-testid={`open-${c}`} onClick={() => keep({ open: c })}>{c}</button>
                ))}
              </div>
              <label className="mk-muted mk-examtimer">
                <input type="checkbox" checked={!!choice.examTimer} onChange={(e) => keep({ examTimer: e.target.checked })} data-testid="exam-timer" /> Timer, {BI_TIMER_MINUTES} minutes (our pace, not the exam's)
              </label>
            </div>
            <button type="button" className="mk-preset-go" data-testid="preset-format-start">Start</button>
            <div className="mk-alone" role="group" aria-label="One section alone">
              <span className="mk-muted">One section alone:</span>
              {[BI_PICK_EXAM, BI_LECTURE_EXAM, BI_PRACTICE_EXAM].map((id) => (
                <button key={id} type="button" className="mk-btn" data-testid={`section-${id}`} onClick={() => startSection(id)}>{BI_SECTION_TITLES[id]}</button>
              ))}
            </div>
          </div>
        )}
        {/* DBMS: the exam format is a wide row of its own above the short papers, so it comes first for the keyboard too */}
        {(formatExam ? (['exam', 'quick', 'standard'] as const) : PRESET_IDS).flatMap((id) => {
          // Data Governance: "Short exam" stands for "Quick check", its own "Exam format" for "Exam-like"
          if (course === 'dg' && id !== 'standard') {
            const c = dgCards[id === 'quick' ? 0 : 1]
            const n = c.drawn?.fixed?.length ?? 0
            return [(
              <button key={c.id} type="button" className="mk-preset" data-testid={id === 'quick' ? 'preset-short' : 'preset-exam'} data-exam={c.id} disabled={!n} onClick={() => { keep({ preset: id }); onPreset(c.id, false) }}>
                <b>{c.format.title}</b>
                <span>{n || c.size} questions</span>
                <span className="mk-muted">
                  {c.format.minutes} minutes, a mark from 0 to {DG_SCALE}: {c.format.count.A} pick-one (50%), {c.format.count.B} "select all that apply" (30%), one case with {c.format.count.C} questions (20%).
                </span>
                {bests[`public:${c.id}`] && <span className="mk-muted" data-testid="mock-best">Best: {showPoints(bests[`public:${c.id}`].score)} / {showPoints(bests[`public:${c.id}`].max)}</span>}
                {n < c.size && <span className="mk-note" data-testid="dg-short-bank">The bank has only {n} of the {c.size} questions so far.</span>}
                {choice.preset === id && <span className="mk-preset-last">Your last choice</span>}
                <span className="mk-preset-go">Start</span>
              </button>
            )]
          }
          if (id === 'quick' && short)
            return [(
              <button key={short.id} type="button" className="mk-preset" data-testid="preset-short" data-exam={short.id} onClick={() => { keep({ preset: 'quick' }); onExam(short) }}>
                <b>{short.title}</b>
                <span>{sizeOf(short)} questions</span>
                <span className="mk-muted">The exam format made short: {short.minutes} minutes, the same chapter shares.</span>
                {choice.preset === id && <span className="mk-preset-last">Your last choice</span>}
                <span className="mk-preset-go">Start</span>
              </button>
            )]
          if (id === 'exam' && course === 'dm' && real)
            return dmCards.map((c) => (
              <button key={c.id} type="button" className="mk-preset" data-testid={c.hard ? 'preset-exam-hard' : 'preset-exam'} data-exam={c.id} disabled={!c.ok} onClick={() => start('exam', c.hard)}>
                <b>{c.title}</b>
                <span>{PRESET_COUNT.exam} questions</span>
                <span className="mk-muted">{c.line}</span>
                <span className="mk-muted">The real format: 45 minutes, out of 20, a wrong answer costs a quarter of a right one. All topics.</span>
                {!c.ok && <span className="mk-note" data-testid={`${c.hard ? 'preset-exam-hard' : 'preset-exam'}-off`}>Cannot build this paper: the bank has too few questions of the levels it needs.</span>}
                {choice.preset === id && !!choice.hard === c.hard && <span className="mk-preset-last">Your last choice</span>}
                <span className="mk-preset-go">Start</span>
              </button>
            ))
          return [(() => {
          const n = id === 'exam' && real ? (course === 'dbms' && formatExam ? sizeOf(formatExam) : course === 'bpm' ? sizeOf(real) : PRESET_COUNT.exam) : presetSize(units, id, chosen)
          const off = id !== 'exam' && n === 0
          if (id === 'exam' && formatExam)
            return (
              <div key={id} className="mk-preset mk-preset-box mk-preset-wide" data-testid="preset-exam" onClick={(e) => !(e.target as HTMLElement).closest('.mk-openpick') && start(id)}>
                <div className="mk-wide-col">
                  <span><b>Exam format</b> {n} questions {choice.preset === id && <span className="mk-preset-last">· Your last choice</span>}</span>
                  <span className="mk-muted">{about[id]}</span>
                </div>
                <div className="mk-wide-col">
                  <div className="mk-openpick" role="group" aria-label="Open questions" data-testid="open-count">
                    <span className="mk-muted">Open questions:</span>
                    {OPEN_COUNTS.map((c) => (
                      <button key={c} type="button" className="mk-btn" aria-pressed={openN === c} data-testid={`open-${c}`} onClick={() => keep({ open: c })}>{c}</button>
                    ))}
                  </div>
                  <span className="mk-muted" data-testid="open-what">{openN === DEFAULT_OPEN ? 'A model, a query, a trigger / procedure / transaction.' : `${openN === 1 ? 'One' : 'Two'} of: model, query, trigger / procedure / transaction (by seed).`}</span>
                  {formatShort > 0 && <span className="mk-note" data-testid="open-short">The bank has {formatShort} open question{formatShort === 1 ? '' : 's'} fewer than this choice asks for, so the paper has {n} questions.</span>}
                </div>
                <button type="button" className="mk-preset-go" data-testid="preset-exam-start">Start</button>
              </div>
            )
          return (
            <button key={id} type="button" className="mk-preset" data-testid={`preset-${id}`} disabled={off} onClick={() => start(id)}>
              <b>{id === 'exam' && real && (course === 'dbms' || course === 'bpm') ? 'Exam format' : id === 'exam' && course === 'bi' ? BI_LONG_TITLE : PRESET_TITLE[id]}</b>
              <span>{n || PRESET_COUNT[id]} questions</span>
              <span className="mk-muted">{about[id]}</span>
              {!off && !(id === 'exam' && real) && n < PRESET_COUNT[id] && <span className="mk-muted" data-testid={`preset-short-${id}`}>Only {n} questions for these topics.</span>}
              {choice.preset === id && <span className="mk-preset-last">Your last choice</span>}
              <span className="mk-preset-go">Start</span>
            </button>
          )
          })()]
        })}
        {course === 'dbms' && openOnly && (
          <button type="button" className="mk-preset" data-testid="preset-open" onClick={() => onExam(openOnly)}>
            <b>Open questions only</b>
            <span>{sizeOf(openOnly)} questions</span>
            <span className="mk-muted">Write a data model, a query and a trigger, procedure or transaction. No timer; you grade yourself.</span>
            <span className="mk-preset-go">Start</span>
          </button>
        )}
      </div>
      <div className="mk-row">
        <label>
          <input type="checkbox" checked={choice.timer} onChange={(e) => keep({ timer: e.target.checked })} data-testid="standard-timer" /> Timer on Standard
        </label>
        {course === 'bpm' || course === 'dg' || course === 'bi' ? (
          <span className="mk-muted" data-testid={`mock-${course}-note`}>
            Unofficial student questions. 
            <a className="mk-link" href={courseHash({ course, theory: '1' })}>Theory in short</a>
          </span>
        ) : (
          <button type="button" className="mk-btn mk-checked" data-testid="mock-verify" onClick={() => openVerifyKeys(course === 'dm' ? 'dm' : 'dbms')} title="Check the answer key yourself, outside Lab">Verify the answer key</button>
        )}
      </div>
    </section>
  )
}
