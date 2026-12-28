// "Exam sprint" (`#course=dm&sprint=1`): a quick review of the facts in src/data/dmSprint.json, one per screen. A question
// from memory, then the answer, then "I knew it" or "Repeat"; the repeated ones come back at the end. `&print=<minutes>` is
// the same facts as one sheet. Rules: src/core/dmSprint.ts.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { courseHash } from '../core/courseLink'
import { clock, factsFor, freshSprint, isSprintMinutes, markFact, parseSprint, repeatThese, SPRINT_LENGTHS, sprintQueue, sprintSummary, type SprintFact, type SprintMinutes } from '../core/dmSprint'
import { mockHash } from '../core/mockLink'
import { CARD_TOPIC } from '../data/dmCards'
import data from '../data/dmSprint.json'
import { sprintSaved, updateSprint, useSprint } from './dmSprintStore'
import './dmSprint.css'

const FACTS = parseSprint(data).facts
// a fact may name a card this build does not have yet: it then has no link
const cardHref = (f: SprintFact) => (CARD_TOPIC[f.topic] ? courseHash({ course: 'dm', topic: CARD_TOPIC[f.topic] }) : null)
const SPRINT_HASH = courseHash({ course: 'dm', sprint: true })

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

function PrintSheet({ minutes }: { minutes: SprintMinutes }) {
  const facts = factsFor(FACTS, minutes)
  return createPortal(
    <div className="sp-print" data-testid="sprint-print">
      <div className="sp-print-tools">
        <a href={SPRINT_HASH}>Back to the sprint</a>
        <button type="button" onClick={() => window.print()} data-testid="sprint-do-print"><Printer size={14} aria-hidden="true" /> Print</button>
      </div>
      <h1>Data Mining: exam sprint, {minutes} minutes</h1>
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

export function DmSprint({ print }: { print?: number }) {
  const state = useSprint()
  const minutes = state.minutes
  const facts = useMemo(() => (minutes ? factsFor(FACTS, minutes) : []), [minutes])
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

  if (isSprintMinutes(print)) return <PrintSheet minutes={print} />

  return (
    <div className="sp-root" data-testid="dm-sprint">
      <a className="mk-link dc-back" href={courseHash({ course: 'dm' })}><ArrowLeft size={14} aria-hidden="true" /> All topics</a>
      <h1 className="mk-h1">Exam sprint</h1>
      {!sprintSaved() && <p className="mk-warn" data-testid="sprint-unsaved">This browser does not let the page save. Your marks last until you close it.</p>}
      {!minutes ? (
        <div data-testid="sprint-start">
          <p className="mk-muted">A quick review of the main facts. Answer from memory, then check. What you mark “Repeat” comes back at the end.</p>
          <div className="sp-lengths">
            {SPRINT_LENGTHS.map((l) => {
              const set = factsFor(FACTS, l.minutes)
              const done = sprintSummary(state, set).known
              return (
                <div key={l.minutes} className="sp-length">
                  <button type="button" className="mk-btn" disabled={!set.length} onClick={() => choose(l.minutes)} data-testid={`sprint-${l.minutes}`}>
                    <b>{l.minutes} minutes</b>
                    <span>{set.length} fact{set.length === 1 ? '' : 's'}{done ? `, ${done} known` : ''}</span>
                  </button>
                  {set.length > 0 && <a className="mk-link" href={courseHash({ course: 'dm', sprint: true, print: l.minutes })} data-testid={`sprint-print-${l.minutes}`}>Print view</a>}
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
                    {cardHref(current) && <a className="mk-link" href={cardHref(current)!} data-testid="sprint-fullcard">Full study card</a>}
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
                    {facts.filter((f) => summary.repeated.includes(f.id)).map((f) => <li key={f.id}>{cardHref(f) ? <a href={cardHref(f)!}>{f.title}</a> : f.title}</li>)}
                  </ul>
                </>
              )}
              <div className="mk-row">
                {summary.repeated.length > 0 && <button type="button" className="mk-btn primary" onClick={(e) => e.detail <= 1 && (updateSprint((s) => repeatThese(s, facts)), setTurn((t) => t + 1))} data-testid="sprint-again">Repeat these</button>}
                <a className="mk-btn" href={mockHash({ course: 'dm' })} data-testid="sprint-mock">Mock exam</a>
              </div>
            </div>
          )}
          <div className="mk-row sp-foot">
            <button type="button" className="mk-link" onClick={() => choose(null)} data-testid="sprint-change">Change length</button>
            <a className="mk-link" href={courseHash({ course: 'dm', sprint: true, print: minutes })}>Print view</a>
            <button type="button" className="mk-link" onClick={startOver} data-testid="sprint-over">Start over</button>
          </div>
        </>
      )}
    </div>
  )
}
