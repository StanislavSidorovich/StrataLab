// "Exam sprint": a quick review of a course's facts, one per screen. A question from memory, then the answer, then "I knew it"
// or "Repeat"; the repeated ones come back at the end. `&print=<minutes>` is the same facts as one sheet. Rules:
// src/core/sprint.ts; what a course brings: DmSprint.tsx, DgSprint.tsx and BiSprint.tsx.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { mockHash } from '../core/mockLink'
import { clock, factsFor, freshSprint, isSprintMinutes, markFact, repeatThese, SPRINT_LENGTHS, sprintQueue, sprintSummary, type SprintFact, type SprintMinutes } from '../core/sprint'
import type { sprintStore } from './sprintStore'
import './examSprint.css'

export interface SprintCourse {
  id: 'dm' | 'dg' | 'bi'
  name: string
  facts: SprintFact[]
  store: ReturnType<typeof sprintStore>
  /** where to read about a fact; null: no link */
  linkOf: (f: SprintFact) => { href: string; label: string } | null
  /** the sprint's own address, and that of its print view */
  home: string
  printHash: (minutes: SprintMinutes) => string
  /** the link above the title; none when the sprint sits inside another page that has its own title */
  back?: { href: string; label: string }
}

function Body({ f }: { f: SprintFact }) {
  return (
    <>
      {f.fact && <p className="sp-fact">{f.fact}</p>}
      {f.rows && (
        <table className="dc-table-plain sp-table">
          <tbody>
            {f.rows.map((r, i) =>
              r.length === 1 ? (
                <tr key={i} className="dc-group"><th colSpan={Math.max(...f.rows!.map((x) => x.length))}>{r[0]}</th></tr>
              ) : (
                <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
              ),
            )}
          </tbody>
        </table>
      )}
      {f.mixUp && <p className="sp-mix" data-testid="sprint-mixup"><b>Easy to mix up:</b> {f.mixUp}</p>}
    </>
  )
}

function PrintSheet({ course, minutes }: { course: SprintCourse; minutes: SprintMinutes }) {
  const facts = factsFor(course.facts, minutes)
  return createPortal(
    <div className="sp-print" data-testid="sprint-print">
      <div className="sp-print-tools">
        <a href={course.home}>Back to the sprint</a>
        <button type="button" onClick={() => window.print()} data-testid="sprint-do-print"><Printer size={14} aria-hidden="true" /> Print</button>
      </div>
      <h1>{course.name}: exam sprint, {minutes} minutes</h1>
      {facts.map((f, i) => (
        <section key={f.id} data-testid="sprint-print-fact">
          <h2>{i + 1}. {f.title}</h2>
          <Body f={f} />
          <p><b>{f.check}</b> {f.answer}</p>
        </section>
      ))}
    </div>,
    document.body,
  )
}

export function ExamSprint({ course, print }: { course: SprintCourse; print?: number }) {
  const { facts: all, linkOf, store } = course
  const updateSprint = store.update
  const state = store.useSprint()
  const minutes = state.minutes
  const facts = useMemo(() => (minutes ? factsFor(all, minutes) : []), [all, minutes])
  const queue = sprintQueue(state, facts)
  const current = facts.find((f) => f.id === queue[0])
  const summary = sprintSummary(state, facts)
  // which question has its answer open; a new turn closes it, also when the same fact comes straight back
  const [shown, setShown] = useState<string | null>(null)
  const [turn, setTurn] = useState(0)
  const open = !!current && shown === `${turn}:${current.id}`
  const show = () => current && setShown(`${turn}:${current.id}`)
  const mark = (knew: boolean) => {
    if (!current) return
    updateSprint((s) => markFact(s, current.id, knew))
    setTurn((t) => t + 1)
    document.querySelector('.dc-main')?.scrollTo({ top: 0 })
  }
  const running = !!current && !isSprintMinutes(print)

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => document.visibilityState === 'visible' && updateSprint((s) => ({ ...s, seconds: s.seconds + 1 })), 1000)
    return () => clearInterval(t)
  }, [running])

  useEffect(() => {
    if (!running) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const el = e.target as HTMLElement
      if (el.closest?.('input, select, textarea, [contenteditable="true"], [role="dialog"], dialog')) return
      if (e.key === ' ' && !open) {
        // a focused button or link keeps its own space bar
        if (el.closest?.('button, a, summary')) return
        e.preventDefault()
        show()
      } else if (open && (e.key === '1' || e.key === '2')) {
        e.preventDefault()
        mark(e.key === '1')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const startOver = () => {
    if ((state.known.length || state.repeated.length) && !window.confirm('Start over? All sprint marks and the time are cleared.')) return
    updateSprint(freshSprint)
    setTurn((t) => t + 1)
  }
  const choose = (m: SprintMinutes | null) => {
    updateSprint((s) => ({ ...s, minutes: m }))
    setTurn((t) => t + 1)
  }
  const marked = state.known.length > 0 || state.repeated.length > 0

  if (isSprintMinutes(print)) return <PrintSheet course={course} minutes={print} />

  return (
    <div className="sp-root" data-testid={`${course.id}-sprint`}>
      {course.back && (
        <>
          <a className="mk-link dc-back" href={course.back.href}><ArrowLeft size={14} aria-hidden="true" /> {course.back.label}</a>
          <h1 className="mk-h1">Exam sprint</h1>
        </>
      )}
      {!store.saved() && <p className="mk-warn" data-testid="sprint-unsaved">This browser does not let the page save. Your marks last until you close it.</p>}
      {!minutes ? (
        <div data-testid="sprint-start">
          <p className="mk-muted">A quick review of the main facts. Answer from memory, then check. What you mark “Repeat” comes back at the end.</p>
          <div className="sp-lengths">
            {SPRINT_LENGTHS.map((l) => {
              const set = factsFor(all, l.minutes)
              const done = sprintSummary(state, set).known
              return (
                <div key={l.minutes} className="sp-length">
                  <button type="button" className="mk-btn" disabled={!set.length} onClick={() => choose(l.minutes)} data-testid={`sprint-${l.minutes}`}>
                    <b>{l.minutes} minutes</b>
                    <span>{set.length} fact{set.length === 1 ? '' : 's'}{done ? `, ${done} known` : ''}</span>
                  </button>
                  {set.length > 0 && <a className="mk-link" href={course.printHash(l.minutes)} data-testid={`sprint-print-${l.minutes}`}>Print view</a>}
                </div>
              )
            })}
          </div>
          {marked && <div className="mk-row"><button type="button" className="mk-btn" onClick={startOver} data-testid="sprint-over">Start over</button></div>}
        </div>
      ) : (
        <>
          <div className="sp-status">
            <span data-testid="sprint-count">{summary.known} of {summary.total} known{queue.length ? `, ${queue.length} to go` : ''}</span>
            <span data-testid="sprint-time" title="Time on the questions">{clock(state.seconds)} of about {minutes} min</span>
          </div>
          <div className="ps-bar sp-bar" role="progressbar" aria-label="Facts known" aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.known}><div style={{ width: `${summary.total ? (100 * summary.known) / summary.total : 0}%` }} /></div>
          {current ? (
            <article className="mk-card sp-card" data-testid="sprint-card" data-fact={current.id}>
              {state.repeated.includes(current.id) && <p className="mk-tag">Again</p>}
              <p className="sp-check" data-testid="sprint-question">{current.check}</p>
              {!open ? (
                <div className="sp-actions">
                  <button type="button" className="mk-btn primary" onClick={(e) => e.detail <= 1 && show()} data-testid="sprint-show">Show answer <kbd>Space</kbd></button>
                </div>
              ) : (
                <>
                  <p className="sp-answer" data-testid="sprint-answer">{current.answer}</p>
                  <div className="sp-detail">
                    <h2 className="mk-h2">{current.title}</h2>
                    <Body f={current} />
                    {linkOf(current) && <a className="mk-link" href={linkOf(current)!.href} data-testid="sprint-fullcard">{linkOf(current)!.label}</a>}
                  </div>
                  <div className="sp-actions">
                    <button type="button" className="mk-btn primary" onClick={(e) => e.detail <= 1 && mark(true)} data-testid="sprint-knew">I knew it <kbd>1</kbd></button>
                    <button type="button" className="mk-btn" onClick={(e) => e.detail <= 1 && mark(false)} data-testid="sprint-repeat">Repeat <kbd>2</kbd></button>
                  </div>
                </>
              )}
            </article>
          ) : (
            <div className="mk-card" data-testid="sprint-done">
              {summary.total ? (
                <p className="dc-score">{summary.atOnce} of {summary.total} known the first time</p>
              ) : (
                <p>There are no facts for this length.</p>
              )}
              {summary.repeated.length > 0 && (
                <>
                  <p>Needed a repeat:</p>
                  <ul data-testid="sprint-repeated">
                    {facts.filter((f) => summary.repeated.includes(f.id)).map((f) => <li key={f.id}>{linkOf(f) ? <a href={linkOf(f)!.href}>{f.title}</a> : f.title}</li>)}
                  </ul>
                </>
              )}
              <div className="mk-row">
                {summary.repeated.length > 0 && <button type="button" className="mk-btn primary" onClick={(e) => e.detail <= 1 && (updateSprint((s) => repeatThese(s, facts)), setTurn((t) => t + 1))} data-testid="sprint-again">Repeat these</button>}
                <a className="mk-btn" href={mockHash({ course: course.id })} data-testid="sprint-mock">Mock exam</a>
              </div>
            </div>
          )}
          <div className="mk-row sp-foot">
            <button type="button" className="mk-link" onClick={() => choose(null)} data-testid="sprint-change">Change length</button>
            <a className="mk-link" href={course.printHash(minutes)}>Print view</a>
            <button type="button" className="mk-link" onClick={startOver} data-testid="sprint-over">Start over</button>
          </div>
        </>
      )}
    </div>
  )
}
