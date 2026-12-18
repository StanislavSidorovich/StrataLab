// The start card of the mock page: the topic filter, then three one-click papers. The draws are src/core/mockPreset.ts.
import { useState } from 'react'
import { drawPaper, type BankExam, type ExamBank } from '../core/examBank'
import { DBMS_FORMAT_EXAM, DBMS_FORMAT_MINUTES, DBMS_OPEN_ONLY_EXAM, DEFAULT_OPEN, OPEN_COUNTS, openShort, parseOpenCount, withOpenCount } from '../core/dbmsExamFormat'
import {
  choiceKey,
  chosenUnits,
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
import { safeStore } from '../core/voteStorage'

const local = safeStore(() => localStorage)

export function MockStart({ course, bank, onPreset, onExam }: { course: string; bank: ExamBank; onPreset: (examId: string, untimed: boolean) => void; onExam: (exam: BankExam, open?: number) => void }) {
  const [choice, setChoice] = useState<MockChoice>(() => parseChoice(local.get(choiceKey(course))))
  const [open, setOpen] = useState(false)
  const units = presetUnits(bank)
  if (!units.some((u) => u.count > 0)) return null
  const chosen = chosenUnits(units, choice.units)
  const all = chosen.length === units.filter((u) => u.count > 0).length
  // the real exam of the course, when the bank has it
  const real = course === 'dm' ? bank.exams.find((e) => e.id === DM_REAL_EXAM) : bank.exams.find((e) => e.id === DBMS_FORMAT_EXAM)
  // DBMS: the same real-format card, and a card for the three open questions alone (src/core/dbmsExamFormat.ts)
  const openOnly = bank.exams.find((e) => e.id === DBMS_OPEN_ONLY_EXAM)
  const sizeOf = (e: BankExam) => drawPaper(bank, e, e.seeds?.[0] ?? 1).items.length
  // DBMS Exam format: 2, 3 or 4 open questions (the professor has not fixed the number)
  const openN = parseOpenCount(choice.open)
  const formatExam = real && course === 'dbms' ? withOpenCount(bank, real, openN, real.seeds?.[0] ?? 1) : null
  const formatShort = real && course === 'dbms' ? openShort(bank, real, openN, real.seeds?.[0] ?? 1) : 0

  const keep = (next: Partial<MockChoice>) => {
    const v = { ...choice, ...next }
    setChoice(v)
    local.set(choiceKey(course), JSON.stringify(v))
  }
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : units.filter((u) => u.id === id || chosen.includes(u.id)).map((u) => u.id)
    keep({ units: next.length === units.filter((u) => u.count > 0).length ? null : next })
  }
  const start = (preset: PresetId) => {
    keep({ preset })
    if (preset === 'exam' && real) return onExam(real, course === 'dbms' ? openN : undefined)
    onPreset(presetExamId(preset, preset === 'exam' || all ? null : chosen), preset === 'standard' && !choice.timer)
  }

  const about: Record<PresetId, string> = {
    quick: 'Basic and Core questions, no timer.',
    standard: `Mixed levels, ${choice.timer ? 'about 1.5 minutes a question' : 'no timer'}.`,
    exam: real && course === 'dbms'
      ? `The real exam: 10 pick-one and ${openN} open questions, ${DBMS_FORMAT_MINUTES} minutes. You grade the open answers yourself.`
      : real
      ? 'The real format: 30 questions, 45 minutes, a wrong answer costs points. All topics.'
      : '30 questions over all lectures, 45 minutes, in the exam\'s style, written from the course slides.',
  }

  return (
    <section className="mk-card mk-start" data-testid="mock-start" aria-label="Start a mock exam">
      <div className="mk-pick">
        <h2 className="mk-step">1. Topics <span>(optional)</span></h2>
        <button type="button" className="mk-btn" data-testid="topics-all" aria-pressed={all} onClick={() => keep({ units: null })}>All</button>
        <button type="button" className="mk-btn" data-testid="topics-choose" aria-expanded={open} onClick={() => setOpen(!open)}>Choose…</button>
        {!all && <span className="mk-muted" data-testid="topics-count">{chosen.length} chosen</span>}
        <p className="mk-muted mk-pickhint" data-testid="topics-hint">
          {course === 'dbms' ? 'For example, only the lectures from Lecture 9 on.' : 'For example, only the chapters you want to repeat.'} Your choice applies to Quick check and Standard; {real ? (course === 'dbms' ? 'Exam format' : 'Exam-like') : 'Exam-like'}{course === 'dbms' && openOnly ? ' and Open questions only' : ''} always use{course === 'dbms' && openOnly ? '' : 's'} all topics.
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
        {PRESET_IDS.map((id) => {
          const n = id === 'exam' && real ? (course === 'dbms' && formatExam ? sizeOf(formatExam) : PRESET_COUNT.exam) : presetSize(units, id, chosen)
          const off = id !== 'exam' && n === 0
          if (id === 'exam' && formatExam)
            return (
              <div key={id} className="mk-preset mk-preset-box" data-testid="preset-exam" onClick={(e) => !(e.target as HTMLElement).closest('.mk-openpick') && start(id)}>
                <b>Exam format</b>
                <span>{n} questions</span>
                <span className="mk-muted">{about[id]}</span>
                <div className="mk-openpick" role="group" aria-label="Open questions" data-testid="open-count">
                  <span className="mk-muted">Open questions:</span>
                  {OPEN_COUNTS.map((c) => (
                    <button key={c} type="button" className="mk-btn" aria-pressed={openN === c} data-testid={`open-${c}`} onClick={() => keep({ open: c })}>{c}</button>
                  ))}
                </div>
                <span className="mk-muted">{openN === DEFAULT_OPEN ? 'One from each lecture group.' : openN === 2 ? 'Two of the three lecture groups, picked by the paper\'s seed.' : 'One from each lecture group and a second from the largest one.'} The open part is 10 points either way.</span>
                {formatShort > 0 && <span className="mk-note" data-testid="open-short">The bank has {formatShort} open question{formatShort === 1 ? '' : 's'} fewer than this choice asks for, so the paper has {n} questions.</span>}
                {choice.preset === id && <span className="mk-preset-last">Your last choice</span>}
                <button type="button" className="mk-preset-go" data-testid="preset-exam-start">Start</button>
              </div>
            )
          return (
            <button key={id} type="button" className="mk-preset" data-testid={`preset-${id}`} disabled={off} onClick={() => start(id)}>
              <b>{id === 'exam' && real && course === 'dbms' ? 'Exam format' : PRESET_TITLE[id]}</b>
              <span>{n || PRESET_COUNT[id]} questions</span>
              <span className="mk-muted">{about[id]}</span>
              {!off && !(id === 'exam' && real) && n < PRESET_COUNT[id] && <span className="mk-muted" data-testid={`preset-short-${id}`}>Only {n} questions for these topics.</span>}
              {choice.preset === id && <span className="mk-preset-last">Your last choice</span>}
              <span className="mk-preset-go">Start</span>
            </button>
          )
        })}
        {course === 'dbms' && openOnly && (
          <button type="button" className="mk-preset" data-testid="preset-open" onClick={() => onExam(openOnly)}>
            <b>Open questions only</b>
            <span>{sizeOf(openOnly)} questions</span>
            <span className="mk-muted">Three open questions, one from each lecture group, no timer. You grade yourself.</span>
            <span className="mk-preset-go">Start</span>
          </button>
        )}
      </div>
      <div className="mk-row">
        <label>
          <input type="checkbox" checked={choice.timer} onChange={(e) => keep({ timer: e.target.checked })} data-testid="standard-timer" /> Timer on Standard
        </label>
      </div>
    </section>
  )
}
