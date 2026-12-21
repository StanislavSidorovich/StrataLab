// The parts of "One by one" on the practice pages (one task per screen, in two columns: the topic's card on the left,
// the task on the right): the task's header with the numbered switcher and Prev / Next beside it, the card after the last
// task, the switch between the two views, the tip about solving a couple before moving on, and "Course coverage".
// Rules in src/core/practiceSteps.ts.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Calculator, Check, CheckCircle2, ClipboardCheck, CodeXml, ListChecks, Pencil, PieChart, Wrench } from 'lucide-react'
import type { PracticeMode } from '../core/practiceSteps'
import { SPLIT_DEFAULT, SPLIT_KEY, SPLIT_MAX, SPLIT_MIN, clampSplit, keySplit, parseSplit, splitAt } from '../core/stepSplit'
import { LEVEL_NAMES, levelLabel, type PracticeLevel, type PracticeTaskCell } from '../data/practiceBook'
import { deepStepForTask } from '../core/deeper'
import { TASK_TYPE_HELP, TASK_TYPE_NAMES, taskType, type TaskType } from '../core/taskType'
import { useDeeper } from './deeperState'
import './practiceSteps.css'

/** One by one | All tasks in section. On All topics (`overview`) it sets how a section opens. */
export function ViewSwitch({ mode, onMode, overview = false, idle = false }: { mode: PracticeMode; onMode: (m: PracticeMode) => void; overview?: boolean; /** nothing to step through here (All topics, a topic without tasks): the lit button is pressed again to start */ idle?: boolean }) {
  return (
    <div role="group" aria-label={overview ? 'How a section opens' : 'How to show this section'} className="ps-switch" title={overview ? 'How a section opens when you start it; One by one opens the first section with tasks now' : undefined}>
      {(
        [
          ['step', 'One by one'],
          ['list', 'All tasks in section'],
        ] as const
      ).map(([m, label]) => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => (mode !== m || idle) && onMode(m)}>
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
export function LevelTag({ task, sectionId }: { task: PracticeTaskCell; sectionId?: string }) {
  if (!task.level) return null
  // an Exam+ task whose trap Go deeper explains: "Read why" opens the block at that step
  const why = task.level === 'exam' && sectionId ? deepStepForTask(task.id, sectionId) : undefined
  return (
    <>
      <span className="ps-level" data-testid="task-level">
        <LevelMark level={task.level} />
        {levelLabel({ level: task.level, trap: task.trap })}
      </span>
      {why && (
        <button type="button" className="gd-why" onClick={() => useDeeper.getState().request(why.section.sectionId, why.index)} data-testid="read-why">
          Read why →
        </button>
      )}
    </>
  )
}

const TYPE_ICONS: Record<TaskType, typeof Pencil> = { write: Pencil, fix: Wrench, choose: ListChecks }

/** Beside the level on the exam page: what the task asks for. In a narrow window the icon alone (the name stays for a screen reader). */
export function TypeTag({ task }: { task: PracticeTaskCell }) {
  const type = taskType(task)
  const Icon = TYPE_ICONS[type]
  return (
    <span className="ps-level ps-type" data-type={type} data-testid="task-type" title={TASK_TYPE_HELP[type]}>
      <Icon size={12} aria-hidden="true" />
      <span>{TASK_TYPE_NAMES[type]}</span>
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

/** The exam page: the tasks in two groups, the first `inClass` of them in class, the rest at home, with what goes with each. */
export interface StepGroups {
  inClass: number
  /** the section's test, after the class tasks */
  onTest?: () => void
  onDeeper?: () => void
  /** the Data Mining topic page: a group with nothing in it is not drawn, and `homeExtra` (a link to the project stage) goes in At home */
  hideEmpty?: boolean
  homeExtra?: React.ReactNode
  /** the Data Mining topic page: the kind name of a Code task, undefined for any other; Code tasks get their own "Code" row in each group, the name on the chip */
  codeKind?: (i: number) => string | undefined
  /** the Data Mining topic page: a calculation's title, undefined for any other; calculations get their own "Calc" row in each group */
  calcTitle?: (i: number) => string | undefined
  /** the Data Mining topic page: a last row of At home (the Whole project's tasks of the topic) */
  homeRow?: React.ReactNode
}

/** "Joins · 3 / 8", the tasks by number (solved ones ticked), and how many are solved. */
export function StepHeader({ title, index, tasks, solved, onTask, nav, tip, numbers, groups, noCount, position, types, children }: { /** in place of "3 / 8" where the rows number on their own */ position?: string; /** the exam page: an icon of the task's type in each number */ types?: boolean; /** the title stands alone, without "· 3 / 8" */ noCount?: boolean; title: string; index: number; tasks: PracticeTaskCell[]; /** one per task */ solved: boolean[]; onTask: (i: number) => void; nav: StepNav; /** the quiet line under the title while fewer than the needed are solved; never blocks anything */ tip?: { need: number; done: number } | null; /** the number of the task at each place (they are not in order when grouped) */ numbers?: number[]; groups?: StepGroups; children?: React.ReactNode }) {
  const total = solved.length
  const levels = tasks.some((t) => t.level)
  const done = solved.filter(Boolean).length
  const chip = (i: number, label?: string) => {
    const { level, trap } = tasks[i]
    const ok = solved[i]
    const n = numbers?.[i] ?? i + 1
    const calc = groups?.calcTitle?.(i)
    const type = types && !calc ? taskType(tasks[i]) : null
    const Icon = type && TYPE_ICONS[type]
    const about = [calc, type && TASK_TYPE_HELP[type], level && levelLabel({ level, trap })].filter(Boolean).join(' · ')
    return (
      <button key={i} type="button" className="ps-chip" data-task={tasks[i].id} data-solved={ok || undefined} data-type={type ?? undefined} aria-current={i === index ? 'step' : undefined} aria-label={`${calc ? 'Calc' : 'Task'} ${n}${calc ? `: ${calc}` : label ? `, Code: ${label}` : type ? `, ${TASK_TYPE_NAMES[type]}` : ''}${ok ? ', solved' : ''}`} title={about || undefined} onClick={() => i !== index && onTask(i)}>
        {Icon && (
          <span className="ps-chip-type" aria-hidden="true">
            <Icon size={9} />
          </span>
        )}
        {n}
        {label && <span className="ps-chip-kind">{label}</span>}
        {ok && <Check size={11} strokeWidth={3} />}
        {level && <LevelMark level={level} />}
      </button>
    )
  }
  // one group's chips (places `from` to `to`): the plain ones, then what goes with them, then the Code tasks in a row of their own
  const groupChips = (from: number, to: number, extra: React.ReactNode) => {
    const places = Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k)
    const code = places.filter((i) => groups?.codeKind?.(i))
    const calc = places.filter((i) => groups?.calcTitle?.(i))
    const plain = places.filter((i) => !groups?.codeKind?.(i) && !groups?.calcTitle?.(i))
    return (
      <>
        <div className="ps-chips" data-levels={levels || undefined}>
          {plain.map((i) => chip(i))}
          {extra}
        </div>
        {code.length > 0 && (
          <div className="ps-coderow" data-testid="code-row">
            <span className="ps-code-name">
              <CodeXml size={13} aria-hidden="true" /> Code
            </span>
            <div className="ps-chips" data-levels={levels || undefined}>
              {code.map((i) => chip(i, groups!.codeKind!(i)))}
            </div>
          </div>
        )}
        {calc.length > 0 && (
          <div className="ps-coderow" data-testid="calc-row">
            <span className="ps-code-name">
              <Calculator size={13} aria-hidden="true" /> Calc
            </span>
            <div className="ps-chips" data-levels={levels || undefined}>
              {calc.map((i) => chip(i))}
            </div>
          </div>
        )}
      </>
    )
  }
  return (
    <div className="ps-head" data-testid="step-header">
      <div className="ps-row">
        <h2 className="m-0 text-base font-semibold" data-testid="step-title">
          {title}{noCount ? '' : ` · ${position ?? `${numbers && index < total ? numbers[index] : Math.min(index + 1, total)} / ${total}`}`}
        </h2>
        {children}
        {tip && (
          <span className="ps-tip" data-testid="lock-in-tip">
            Tip: solve {tip.need} here before moving on · {tip.done}/{tip.need}
          </span>
        )}
        {levels && <LevelLegend />}
      </div>
      <div className="ps-row">
        {groups ? (
          <div className="ps-groups" data-testid="task-groups">
            {(groups.inClass > 0 || groups.onTest) && (
              <div role="group" aria-label="In class" className="ps-group" data-testid="group-class">
                <span className="ps-group-name">In class</span>
                {groupChips(
                  0,
                  Math.min(groups.inClass, total),
                  groups.onTest && (
                    <button type="button" className="ps-extra" onClick={groups.onTest} title="Test this section: after the class tasks" data-testid="group-test">
                      <ClipboardCheck size={13} aria-hidden="true" /> Test
                    </button>
                  ),
                )}
              </div>
            )}
            {(!groups.hideEmpty || total > groups.inClass || groups.homeExtra || groups.homeRow) && (
            <div role="group" aria-label="At home" className="ps-group" data-testid="group-home">
              <span className="ps-group-name">At home</span>
              {groupChips(
                groups.inClass,
                total,
                <>
                  {groups.homeExtra}
                  {groups.onDeeper && (
                    <button type="button" className="ps-extra" onClick={groups.onDeeper} data-testid="group-deeper">
                      <BookOpen size={13} aria-hidden="true" /> Go deeper
                    </button>
                  )}
                </>,
              )}
              {groups.homeRow}
            </div>
            )}
          </div>
        ) : (
          <div role="group" aria-label="Tasks in this section" className="ps-chips" data-levels={levels || undefined}>
            {solved.map((_, i) => chip(i))}
          </div>
        )}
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

/** In a narrow window the topic's card is behind this button, above the task. `noun`: what the page calls the card. */
export function ExampleButton({ open, onToggle, noun = 'example' }: { open: boolean; onToggle: () => void; noun?: string }) {
  return (
    <button type="button" className="btn ps-example-button" aria-expanded={open} onClick={onToggle} data-testid="show-example">
      <BookOpen size={15} /> {open ? 'Hide' : 'Show'} {noun}
    </button>
  )
}

export function FinishCard({ solved, total, nextSection, onUnsolved, onAll, freeSheet, unit = 'section' }: { /** what the page calls the group of tasks: a section, or a Data Mining topic */ unit?: string; solved: number; total: number; nextSection: { title: string; go: () => void } | null; onUnsolved: () => void; onAll: () => void; /** after the last section: practise alone on the workbench */ freeSheet?: () => void }) {
  const done = solved === total
  return (
    <div className="ps-finish rounded-lg p-4 space-y-3" style={{ background: 'var(--panel)', border: `1px solid ${done ? 'var(--accent)' : 'var(--line)'}` }} data-testid="step-finish">
      <div className="font-semibold flex items-center gap-2 text-lg">
        {done && <CheckCircle2 size={20} style={{ color: 'var(--accent)' }} />}
        {done ? `${unit === 'section' ? 'Section' : unit === 'topic' ? 'Topic' : 'Class practice'} done: ${solved} / ${total}` : `End of the ${unit}: ${solved} of ${total} solved`}
      </div>
      <div className="flex flex-wrap gap-2">
        {!done && (
          <button type="button" className="btn" onClick={onUnsolved}>
            Go to the first unsolved task
          </button>
        )}
        {nextSection ? (
          <button type="button" className="btn btn-primary max-w-full" onClick={once(nextSection.go)} data-testid="finish-next-section">
            <span className="truncate">Next {unit}: {nextSection.title}</span> <ArrowRight size={14} className="shrink-0" />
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

/**
 * All topics: "Course coverage" in the header. It switches on a percentage beside each section in the left list (the page does that)
 * and opens a panel with the lesson table (or, for a book with no lesson table, its sections). Esc or a click outside closes the panel;
 * the percentages stay until the button is pressed again.
 */
export function CoverageOverview({ on, onToggle, lessons, sections, rule, docUrl }: { on: boolean; onToggle: () => void; lessons: readonly { lesson: number; topics: string; percent: number }[] | null; sections: { n: number; title: string; percent: number }[]; rule: string; docUrl: string }) {
  const [shown, setShown] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!shown) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setShown(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setShown(false)
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', esc)
    }
  }, [shown])
  const rows = lessons ? lessons.map((l) => ({ key: `l${l.lesson}`, name: `Lesson ${l.lesson}`, text: l.topics, percent: l.percent })) : sections.map((s) => ({ key: `s${s.n}`, name: `${s.n}`, text: s.title, percent: s.percent }))
  return (
    <div ref={box} className="ps-coverage ps-coverage-static">
      <button
        type="button"
        className="btn btn-ghost"
        aria-expanded={shown}
        aria-pressed={on}
        onClick={() => {
          // pressed: the percentages and the table; pressed again: both go
          onToggle()
          setShown(!on)
        }}
        data-testid="coverage-overview-button"
        style={on ? { background: 'var(--accent-soft)' } : undefined}
      >
        <PieChart size={14} /> <span className="hd-label">Course coverage</span>
      </button>
      {shown && (
        <div role="dialog" aria-label="Course coverage" className="ps-pop ps-pop-wide" data-testid="coverage-overview">
          <div className="font-semibold">Course coverage</div>
          <table className="ps-cov">
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row">{r.name}</th>
                  <td>{r.text}</td>
                  <td className="ps-cov-pct" data-full={r.percent === 100 || undefined}>
                    {r.percent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="m-0 mt-2" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            {rule}{' '}
            <a href={docUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
              Full list by topic
            </a>
          </p>
        </div>
      )}
    </div>
  )
}

/** The card's share of the two columns, kept in this browser (shared by every section, so it holds from one topic to the next). */
export function useStepSplit(): [number, (p: number | null) => void] {
  const [split, setSplit] = useState<number>(() => {
    try {
      return parseSplit(localStorage.getItem(SPLIT_KEY)) ?? SPLIT_DEFAULT
    } catch {
      return SPLIT_DEFAULT
    }
  })
  const save = (p: number | null) => {
    setSplit(p === null ? SPLIT_DEFAULT : clampSplit(p))
    try {
      if (p === null) localStorage.removeItem(SPLIT_KEY)
      else localStorage.setItem(SPLIT_KEY, String(clampSplit(p)))
    } catch {
      /* no storage: the share holds until the page closes */
    }
  }
  return [split, save]
}

/** The handle between the topic's card and the task: drag, ← →, double-click for the usual 5:7. Shown only where there are two columns. */
export function SplitHandle({ grid, split, onSplit }: { grid: RefObject<HTMLElement | null>; split: number; onSplit: (p: number | null) => void }) {
  const start = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    document.body.style.userSelect = 'none'
    const move = (ev: PointerEvent) => {
      const r = grid.current?.getBoundingClientRect()
      if (r) onSplit(splitAt(ev.clientX, r.left, r.width, split))
    }
    const up = () => {
      document.body.style.userSelect = ''
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const key = (e: ReactKeyboardEvent<HTMLElement>) => {
    const next = keySplit(e.key, split)
    if (next === null) return
    e.preventDefault()
    onSplit(next)
  }
  return (
    <div
      className="ps-split"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the theory and the task"
      aria-valuemin={SPLIT_MIN}
      aria-valuemax={SPLIT_MAX}
      aria-valuenow={Math.round(split)}
      tabIndex={0}
      title="Drag to give the theory more room (or the task); ← → keys; double-click to reset"
      data-testid="step-split"
      onPointerDown={start}
      onKeyDown={key}
      onDoubleClick={() => onSplit(null)}
    />
  )
}
