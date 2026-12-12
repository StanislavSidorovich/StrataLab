// The parts of "One by one" on the practice pages (one task per screen, in two columns: the topic's card on the left,
// the task on the right): the task's header with the numbered switcher and Prev / Next beside it, the card after the last
// task, the switch between the two views, the note shown when leaving a section early, and "Course coverage".
// Rules in src/core/practiceSteps.ts.
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, PieChart, X } from 'lucide-react'
import { LOCK_IN, type PracticeMode } from '../core/practiceSteps'
import { LEVEL_NAMES, levelLabel, type PracticeLevel, type PracticeTaskCell } from '../data/practiceBook'
import './practiceSteps.css'

export function ViewSwitch({ mode, onMode }: { mode: PracticeMode; onMode: (m: PracticeMode) => void }) {
  return (
    <div role="group" aria-label="How to show this section" className="ps-switch">
      {(
        [
          ['step', 'One by one'],
          ['list', 'All tasks in section'],
        ] as const
      ).map(([m, label]) => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => mode !== m && onMode(m)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** "Course coverage": shown only for a section that says how much of the course it covers. */
export function CoverageButton({ coverage }: { coverage: { percent: number; note: string } }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={box} className="ps-coverage">
      <button type="button" className="btn btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="coverage-button">
        <PieChart size={14} /> Course coverage
      </button>
      {open && (
        <div role="dialog" aria-label="Course coverage" className="ps-pop" data-testid="coverage-popover">
          <div className="font-semibold">Course coverage {coverage.percent}%</div>
          <p className="m-0 mt-1">{coverage.note}</p>
        </div>
      )}
    </div>
  )
}

export interface StepNav {
  /** 0-based; the number of tasks itself is the card after the last one */
  index: number
  back: () => void
  forward: () => void
  to: (i: number) => void
  /** a section of one task has no Next: the section after it, if any */
  nextSection: { title: string; go: () => void } | null
}

/** One, two or three bars: the level is read from their number, the colour only helps. */
function LevelMark({ level }: { level: PracticeLevel }) {
  return (
    <span className="ps-mark" data-level={level} aria-hidden="true">
      <i />
      {level !== 'basic' && <i />}
      {level === 'exam' && <i />}
    </span>
  )
}

/** By a task's title: "Basic", "Core", "Exam+: watch for NULL". Nothing for a task without a level. */
export function LevelTag({ task }: { task: PracticeTaskCell }) {
  if (!task.level) return null
  return (
    <span className="ps-level" data-testid="task-level">
      <LevelMark level={task.level} />
      {levelLabel({ level: task.level, trap: task.trap })}
    </span>
  )
}

function LevelLegend() {
  return (
    <span className="ps-legend" data-testid="level-legend" title="Basic: one idea. Core: ideas put together. Exam+: the obvious answer is wrong, so it is normal to need a second try.">
      {(Object.keys(LEVEL_NAMES) as PracticeLevel[]).map((l) => (
        <span key={l}>
          <LevelMark level={l} />
          {LEVEL_NAMES[l]}
        </span>
      ))}
    </span>
  )
}

/** A double click is one step, not two. */
const once = (go: () => void) => (e: React.MouseEvent) => {
  if (e.detail <= 1) go()
}

/** "Joins · 3 / 8", the tasks by number (solved ones ticked), and how many are solved. */
export function StepHeader({ title, index, tasks, solved, onTask, nav, children }: { title: string; index: number; tasks: PracticeTaskCell[]; /** one per task */ solved: boolean[]; onTask: (i: number) => void; nav: StepNav; children?: React.ReactNode }) {
  const total = solved.length
  const levels = tasks.some((t) => t.level)
  const done = solved.filter(Boolean).length
  return (
    <div className="ps-head" data-testid="step-header">
      <div className="ps-row">
        <h2 className="m-0 text-base font-semibold" data-testid="step-title">
          {title} · {Math.min(index + 1, total)} / {total}
        </h2>
        {children}
        {levels && <LevelLegend />}
      </div>
      <div className="ps-row">
        <div role="group" aria-label="Tasks in this section" className="ps-chips" data-levels={levels || undefined}>
          {solved.map((ok, i) => {
            const { level, trap } = tasks[i]
            return (
              <button key={i} type="button" className="ps-chip" data-solved={ok || undefined} aria-current={i === index ? 'step' : undefined} aria-label={`Task ${i + 1}${ok ? ', solved' : ''}`} title={level && levelLabel({ level, trap })} onClick={() => i !== index && onTask(i)}>
                {i + 1}
                {ok && <Check size={11} strokeWidth={3} />}
                {level && <LevelMark level={level} />}
              </button>
            )
          })}
        </div>
        <div className="ps-progress">
          <div className="ps-bar" role="progressbar" aria-label="Tasks solved in this section" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <div style={{ width: `${(100 * done) / total}%` }} />
          </div>
          <span data-testid="step-solved">
            {done} of {total} solved
          </span>
        </div>
        <StepArrows nav={nav} total={total} />
      </div>
    </div>
  )
}

/** Prev and Next, in the row of the numbers: the same place on every task, and next to what they move. */
function StepArrows({ nav, total }: { nav: StepNav; total: number }) {
  return (
    <div className="ps-nav">
      {total > 1 ? (
        <>
          <button type="button" className="btn" disabled={nav.index === 0} onClick={once(nav.back)} title="Previous task (Alt+←)" data-testid="step-prev">
            <ArrowLeft size={14} /> Prev
          </button>
          <button type="button" className="btn btn-primary" disabled={nav.index >= total} onClick={once(nav.forward)} title="Next task (Alt+→)" data-testid="step-next">
            Next <ArrowRight size={14} />
          </button>
        </>
      ) : (
        nav.nextSection && (
          <button type="button" className="btn max-w-full" onClick={once(nav.nextSection.go)} data-testid="step-next-section">
            <span className="truncate">Next: {nav.nextSection.title}</span> <ArrowRight size={14} className="shrink-0" />
          </button>
        )
      )}
    </div>
  )
}

/** In a narrow window the topic's card is behind this button, above the task. */
export function ExampleButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="btn ps-example-button" aria-expanded={open} onClick={onToggle} data-testid="show-example">
      <BookOpen size={15} /> {open ? 'Hide example' : 'Show example'}
    </button>
  )
}

export function FinishCard({ solved, total, nextSection, onUnsolved, onAll, freeSheet }: { solved: number; total: number; nextSection: { title: string; go: () => void } | null; onUnsolved: () => void; onAll: () => void; /** after the last section: practise alone on the workbench */ freeSheet?: () => void }) {
  const done = solved === total
  return (
    <div className="ps-finish rounded-lg p-4 space-y-3" style={{ background: 'var(--panel)', border: `1px solid ${done ? 'var(--accent)' : 'var(--line)'}` }} data-testid="step-finish">
      <div className="font-semibold flex items-center gap-2 text-lg">
        {done && <CheckCircle2 size={20} style={{ color: 'var(--accent)' }} />}
        {done ? `Section done: ${solved} / ${total}` : `End of the section: ${solved} of ${total} solved`}
      </div>
      <div className="flex flex-wrap gap-2">
        {!done && (
          <button type="button" className="btn" onClick={onUnsolved}>
            Go to the first unsolved task
          </button>
        )}
        {nextSection ? (
          <button type="button" className="btn btn-primary max-w-full" onClick={once(nextSection.go)} data-testid="finish-next-section">
            <span className="truncate">Next section: {nextSection.title}</span> <ArrowRight size={14} className="shrink-0" />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onAll}>
            All topics
          </button>
        )}
        {!nextSection && freeSheet && (
          <button type="button" className="btn btn-primary" onClick={freeSheet} data-testid="finish-free-practice">
            Practice freely on the workbench <ArrowRight size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

/** Leaving a section with little solved: a suggestion, never a block. */
export function StayNotice({ title, total, onGo, onNever, onClose }: { title: string; total: number; onGo: () => void; onNever: () => void; onClose: () => void }) {
  const need = Math.min(LOCK_IN, total)
  return (
    <div className="basis-full flex justify-end" role="status" data-testid="stay-notice">
      <span className="ps-notice">
        <span>
          Solve at least {need} task{need === 1 ? '' : 's'} in {title} to lock it in
        </span>
        <button type="button" className="btn" onClick={onGo}>
          Go anyway
        </button>
        <button type="button" className="btn btn-ghost" onClick={onNever}>
          Don't show again
        </button>
        <button type="button" className="p-1" onClick={onClose} aria-label="Stay in this section">
          <X size={13} />
        </button>
      </span>
    </div>
  )
}
