// "Go deeper" in the topic card of the exam prep page (`#practice=exam`): the long theory of a section, one step at a
// time, folded under a line of its own. A hard section carries a band and opens on the first visit. Content:
// src/data/deepTheory/; rules: src/core/deeper.ts; what is open: src/ui/deeperState.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, TriangleAlert } from 'lucide-react'
import { deepSummary, markDeeperSeen, opensFirst, readDeeperSeen } from '../core/deeper'
import type { DeepCell, DeepFlow, DeepQuiz, DeepSection, DeepStep, DeepTable } from '../data/deepTheory'
import type { PracticeExampleCell } from '../data/practiceBook'
import { useDeeper } from './deeperState'
import { Prose } from './Prose'
import { AnnotatedCode } from './AnnotatedCode'
import './goDeeper.css'

const Cell = ({ v }: { v: DeepCell }) => (v === null ? <i className="gd-null">NULL</i> : <>{String(v)}</>)

/** A small table of a picture, labelled "Before", "After" or by what it is (`inserted`, `deleted`). */
function Picture({ label, table }: { label: string; table: DeepTable }) {
  return (
    <figure className="gd-fig" data-testid="gd-table">
      <figcaption>
        <b>{label}</b>
        {table.caption && table.caption.toLowerCase() !== label.toLowerCase() && <span> · {table.caption}</span>}
      </figcaption>
      <div className="gd-scroll">
        <table>
          <thead>
            <tr>
              {table.columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.length === 0 && (
              <tr>
                <td colSpan={table.columns.length} className="gd-none">
                  no rows
                </td>
              </tr>
            )}
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>
                    <Cell v={v} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

/** The order of events: numbered boxes, read from the top. */
function Flow({ flow }: { flow: DeepFlow }) {
  return (
    <figure className="gd-fig gd-flow" data-testid="gd-flow">
      <figcaption>
        <b>{flow.caption}</b>
      </figcaption>
      <ol>
        {flow.steps.map((s, i) => (
          <li key={i}>
            <b>{s.title}</b>
            <span>
              <Prose text={s.text} />
            </span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

/** "Find the bug" / "What will it output": the code, and the answer behind a button. */
function Quiz({ quiz }: { quiz: DeepQuiz }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="gd-quiz" data-testid="gd-quiz">
      <div className="gd-quiz-kind">{quiz.kind === 'bug' ? 'Find the bug' : 'What will it output?'}</div>
      <p className="gd-p">
        <Prose text={quiz.ask} />
      </p>
      <AnnotatedCode code={quiz.code} notes={quiz.notes} copy={false} />
      <button type="button" className="btn btn-ghost gd-answer-btn" aria-expanded={shown} onClick={() => setShown(!shown)} data-testid="gd-quiz-toggle">
        {shown ? 'Hide answer' : 'Show answer'}
      </button>
      {shown && (
        <div className="gd-answer" data-testid="gd-quiz-answer">
          {quiz.answer.map((p, i) => (
            <p key={i} className="gd-p">
              <Prose text={p} />
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

/** The words `inserted` and `deleted` in a caption, or what the caption says, as the label of a virtual table. */
const virtualLabel = (t: DeepTable) => (/^`?(inserted|deleted)`?\b/i.exec(t.caption)?.[1] ?? t.caption).toLowerCase()

function StepBody({ step, taskLabel, onTask, example }: { step: DeepStep; taskLabel: (id: string) => string | null; onTask: (id: string) => void; example: (ex: PracticeExampleCell) => ReactNode }) {
  const pictures: ReactNode[] = []
  if (step.before) pictures.push(<Picture key="b" label="Before" table={step.before} />)
  if (step.after) pictures.push(<Picture key="a" label="After" table={step.after} />)
  const virtual = (step.virtual ?? []).map((t, i) => <Picture key={`v${i}`} label={virtualLabel(t)} table={t} />)
  return (
    <div className="gd-step" data-testid="go-deeper-step">
      {step.body.map((p, i) => (
        <p key={i} className="gd-p">
          <Prose text={p} />
        </p>
      ))}
      {step.code && <AnnotatedCode code={step.code} notes={step.notes} />}
      {step.flow && <Flow flow={step.flow} />}
      {pictures.length > 0 && <div className="gd-pair">{pictures}</div>}
      {virtual.length > 0 && <div className="gd-pair">{virtual}</div>}
      {step.example && example({ kind: 'example', id: step.example.id, title: step.example.title, code: step.example.sql, notes: step.example.notes, sees: step.example.sees })}
      {step.quizzes?.map((q, i) => <Quiz key={i} quiz={q} />)}
      {step.mistakes && step.mistakes.length > 0 && (
        <div className="gd-mistakes" data-testid="go-deeper-mistakes">
          <div className="gd-mistakes-title">
            <TriangleAlert size={14} aria-hidden="true" /> Common mistakes
          </div>
          <ul>
            {step.mistakes.map((m, i) => (
              <li key={i}>
                <Prose text={m.text} />
                {m.taskIds.length > 0 && (
                  <span className="gd-tasks">
                    {' '}
                    Practice:{' '}
                    {m.taskIds.map((id) => {
                      const label = taskLabel(id)
                      return label ? (
                        <button key={id} type="button" className="gd-task" onClick={() => onTask(id)} data-testid={`go-deeper-task-${id}`}>
                          {label}
                        </button>
                      ) : null
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * The block of one section. Folded: one line, "Go deeper · 6 steps · 9 min". Open: the step list as numbered tabs, one
 * step, Prev / Next. `example` draws a runnable example (the page's own Run component), `taskLabel` names a task for a
 * link and `onTask` goes to it.
 */
export function GoDeeper({ section, taskLabel, onTask, example, folded = false }: { /** starts folded even for a hard topic (class mode) */ folded?: boolean; section: DeepSection; taskLabel: (id: string) => string | null; onTask: (id: string) => void; example: (ex: PracticeExampleCell) => ReactNode }) {
  const id = section.sectionId
  const [initial] = useState(() => !folded && opensFirst(section, readDeeperSeen()))
  const stored = useDeeper((s) => s.open[id])
  const open = stored ?? initial
  const at = Math.min(Math.max(0, useDeeper((s) => s.at[id] ?? 0)), section.steps.length - 1)
  const focus = useDeeper((s) => s.focus)
  const root = useRef<HTMLDivElement>(null)
  // the first showing: remember the choice for this visit (the cards of a section are made again as the learner moves on), and that it was seen
  useEffect(() => {
    if (stored === undefined) useDeeper.getState().setOpen(id, initial)
    if (!folded) markDeeperSeen(id)
  }, [id, initial, stored, folded])
  // "Read why": bring the block into sight inside the column that scrolls
  useEffect(() => {
    if (focus?.sectionId === id) root.current?.scrollIntoView({ block: 'nearest' })
  }, [focus?.nonce, focus?.sectionId, id])
  const step = section.steps[at]
  const n = section.steps.length
  const to = (i: number) => useDeeper.getState().setAt(id, Math.min(n - 1, Math.max(0, i)))
  return (
    <div ref={root} className="gd" data-hard={section.hard || undefined} data-open={open || undefined} data-testid="go-deeper">
      {section.hard && (
        <div className="gd-band" data-testid="go-deeper-band">
          <TriangleAlert size={14} aria-hidden="true" /> Hard topic · read this first
        </div>
      )}
      <button type="button" className="gd-toggle" aria-expanded={open} aria-controls={`gd-${id}`} onClick={() => useDeeper.getState().setOpen(id, !open)} data-testid="go-deeper-toggle">
        {open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
        <span>Go deeper</span>
        <span className="gd-sum">· {deepSummary(section)}</span>
      </button>
      {open && (
        <div id={`gd-${id}`} className="gd-body">
          <ol className="gd-tabs" aria-label="Steps">
            {section.steps.map((s, i) => (
              <li key={s.id}>
                <button type="button" className="gd-tab" aria-current={i === at ? 'step' : undefined} data-hard={s.hard || undefined} aria-label={`Step ${i + 1}: ${s.title}${s.hard ? ' (hard)' : ''}`} title={`${s.title}${s.hard ? ' · hard' : ''}`} onClick={() => to(i)} data-testid={`go-deeper-tab-${i + 1}`}>
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>
          <h4 className="gd-title" data-testid="go-deeper-title">
            <span className="gd-count">
              Step {at + 1} of {n}
            </span>
            {step.title}
            {step.hard && <span className="gd-pill">hard</span>}
          </h4>
          <StepBody key={step.id} step={step} taskLabel={taskLabel} onTask={onTask} example={example} />
          <div className="gd-nav">
            <button type="button" className="btn btn-ghost" disabled={at === 0} onClick={() => to(at - 1)} data-testid="go-deeper-prev">
              <ArrowLeft size={14} /> Prev step
            </button>
            <button type="button" className="btn btn-ghost" disabled={at === n - 1} onClick={() => to(at + 1)} data-testid="go-deeper-next">
              Next step <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
