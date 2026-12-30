// How a bank question and its answers are shown after they are checked: the text with `code`, a table, the case a question is
// about, and every option with why it is right or not. Shared by the mock exam (MockExam.tsx) and the course tests (CourseTest.tsx).
import { Check, ChevronDown } from 'lucide-react'
import { multiShare, type BankCase, type BankOption, type BankQuestion, type Paper } from '../core/examBank'

export const L = (i: number) => 'ABCDE'[i]

/** `inline code` between backticks, line breaks kept. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/)
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>
}

export function QTable({ q }: { q: Pick<BankQuestion, 'table'> }) {
  if (!q.table) return null
  return (
    <div className="mk-tablewrap">
      <table className="mk-table">
        {q.table.caption && <caption>{q.table.caption}</caption>}
        <thead><tr>{q.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {q.table.rows.map((r, i) => (
            <tr key={i}>{r.map((v, j) => (v === null ? <td key={j} className="mk-null">NULL</td> : <td key={j}>{String(v)}</td>))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The case a question is about. On a wide screen it stands beside the question; on a narrow one it is folded above it, and the
 * fold's button stays at the top of the screen while the question is scrolled. `open` is kept by the caller, so it holds from
 * one question of the case to the next.
 */
export function CaseBox({ c, open, onToggle }: { c: BankCase; open: boolean; onToggle: () => void }) {
  return (
    <section className="mk-card mk-case" data-testid="mock-case" data-open={open || undefined} aria-label={c.title}>
      <button type="button" className="mk-casebtn" aria-expanded={open} onClick={onToggle} data-testid="mock-case-toggle">
        <b>{c.title}</b>
        <span>{open ? 'Hide the case' : 'Show the case'} <ChevronDown size={14} aria-hidden="true" /></span>
      </button>
      <div className="mk-casebody" data-testid="mock-case-body">
        <h2>{c.title}</h2>
        {c.text.map((t, i) => <p key={i}><Rich text={t} /></p>)}
        {c.table && <QTable q={{ table: c.table }} />}
      </div>
    </section>
  )
}

export const OptionText = ({ o }: { o: BankOption }) => (o.code ? <pre className="mk-code mk-optcode">{o.text}</pre> : <span className="mk-opttext"><Rich text={o.text} /></span>)

/** "Select all that apply" after Submit: what was ticked, what is right, why for every option, and the share earned. */
export function MultiReview({ q, item, answer }: { q: BankQuestion; item: Paper['items'][number]; answer: number[] }) {
  const opts = item.order.map((oi, pos) => ({ o: q.options![oi], pos, mine: answer.includes(pos) }))
  const right = opts.filter((x) => x.o.right).length
  const good = opts.filter((x) => x.mine && x.o.right).length
  const bad = opts.filter((x) => x.mine && !x.o.right).length
  return (
    <div className="mk-review">
      <p className="mk-ans" data-testid="mock-partial">
        {answer.length ? <>Right chosen: <b>{good}</b> of {right} · wrong chosen: <b>{bad}</b> · share of the points: <b>{Math.round(100 * multiShare(q, item, answer))}%</b></> : 'You gave no answer.'}
      </p>
      <ul className="mk-ropts">
        {opts.map(({ o, pos, mine }) => (
          <li key={pos} data-right={o.right || undefined} data-mine={mine || undefined}>
            <span className="mk-letter">{L(pos)}</span>
            <div>
              <OptionText o={o} />
              <div className="mk-marks">
                {mine && <span className="mk-mark">You selected it</span>}
                {o.right && <span className="mk-mark right"><Check size={11} /> Right</span>}
              </div>
              <p className="mk-owhy"><Rich text={o.why} /></p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function McqReview({ q, order, answer, skipped }: { q: BankQuestion; order: number[]; answer: number | undefined; skipped: boolean }) {
  const opts = order.map((oi, pos) => ({ o: q.options![oi], pos }))
  const mine = answer !== undefined ? opts[answer] : null
  return (
    <div className="mk-review">
      {skipped && <p className="mk-ans">You chose <b>I don't want to answer</b>.</p>}
      {!skipped && !mine && <p className="mk-ans">You gave no answer.</p>}
      <ul className="mk-ropts">
        {opts.map(({ o, pos }) => {
          const isMine = answer === pos
          const own = o.right || isMine
          return (
            <li key={pos} data-right={o.right || undefined} data-mine={isMine || undefined}>
              <span className="mk-letter">{L(pos)}</span>
              <div>
                <OptionText o={o} />
                <div className="mk-marks">
                  {isMine && <span className="mk-mark">Your answer</span>}
                  {o.right && <span className="mk-mark right"><Check size={11} /> Right</span>}
                </div>
                {own && <p className="mk-owhy"><Rich text={o.why} /></p>}
              </div>
            </li>
          )
        })}
      </ul>
      <details className="mk-more">
        <summary><ChevronDown size={13} /> Why the other options are {mine && !mine.o.right ? 'not right' : 'wrong'}</summary>
        <ul>{opts.filter((x) => !x.o.right && x.pos !== answer).map(({ o, pos }) => <li key={pos}><b>{L(pos)}.</b> <Rich text={o.why} /></li>)}</ul>
      </details>
    </div>
  )
}
