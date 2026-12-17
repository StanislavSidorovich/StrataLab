// "Why this topic": the short card at the top of a practice section. The problem, where it shows up at work, a strip
// "input → query → output" on real rows, what is inside, the exam trap. Data: `why` of a section (src/data/practiceWhy.ts);
// the strips are checked against the real engine in tests/whyIntro.test.ts. Colours are the page's variables (dark theme follows).
import { useState } from 'react'
import { ArrowDown, ArrowRight, ChevronDown, ChevronUp, Lightbulb } from 'lucide-react'
import type { WhyCell, WhyIntro, WhyTable } from '../data/practiceWhy'
import { readWhyHidden, skipTarget, writeWhyHidden } from '../core/whyIntro'
import { bothRight, quickCheck, type QuickQuestion } from '../core/whyCheck'
import { SECTION_TESTS } from '../data/examPrep/sectionTests'
import { Prose } from './Prose'
import './whyCard.css'

const Cell = ({ v }: { v: WhyCell }) => (v === null ? <i className="why-null">NULL</i> : <>{String(v)}</>)

function Mini({ table }: { table: WhyTable }) {
  const marked = (i: number, j: number) => table.mark?.some(([r, c]) => r === i && c === j)
  return (
    <figure className="why-fig" data-testid="why-table">
      <figcaption>{table.caption}</figcaption>
      <div className="why-scroll">
        <table>
          <thead>
            <tr>
              {table.columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j} data-changed={marked(i, j) || undefined}>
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

/** What "I know this" needs: the section's id (its test), and its tasks in the order they are walked. */
export interface WhyQuick {
  sectionId: string
  tasks: { id: string; level?: string }[]
}

type CheckState = { phase: 'off' } | { phase: 'loading' } | { phase: 'none' } | { phase: 'ask'; qs: QuickQuestion[]; picks: (number | undefined)[]; checked: boolean }

/** Two questions of the section's test. Nothing is stored: not the answers, not the verdict. */
function QuickCheck({ quick, state, setState, onJump }: { quick: WhyQuick; state: CheckState; setState: (s: CheckState) => void; onJump: (id: string) => void }) {
  if (state.phase === 'off') return null
  const close = () => setState({ phase: 'off' })
  if (state.phase === 'loading') return <div className="why-quick" data-testid="why-quick">Loading two questions…</div>
  if (state.phase === 'none')
    return (
      <div className="why-quick" data-testid="why-quick">
        No quick check is ready for this section. <button type="button" className="why-link" onClick={close}>Close</button>
      </div>
    )
  const { qs, picks, checked } = state
  const ok = bothRight(qs, picks)
  const target = skipTarget(quick.tasks, ok)
  const hasExam = quick.tasks.some((t) => t.level === 'exam')
  return (
    <div className="why-quick" data-testid="why-quick">
      <div className="why-label">I know this: two questions</div>
      <div className="why-q-list">
        {qs.map((q, qi) => (
          <fieldset key={q.id} className="why-q" disabled={checked}>
            <legend className="why-p">
              <b>{qi + 1}. </b>
              <Prose text={q.stem} />
            </legend>
            {q.code && <pre className="why-sql mono">{q.code}</pre>}
            {q.table && (
              <div className="why-scroll">
                <table className="why-qtable">
                  <thead>
                    <tr>{q.table.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {q.table.rows.map((r, i) => (
                      <tr key={i}>{r.map((v, j) => <td key={j}>{v === null ? <i className="why-null">NULL</i> : String(v)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {q.options.map((o, oi) => (
              <label key={oi} className="why-opt" data-picked={picks[qi] === oi || undefined} data-right={(checked && o.right) || undefined} data-wrong={(checked && picks[qi] === oi && !o.right) || undefined}>
                <input type="radio" name={`why-q-${q.id}`} checked={picks[qi] === oi} onChange={() => setState({ ...state, picks: picks.map((p, i) => (i === qi ? oi : p)) })} />
                {o.code ? <pre className="why-sql mono">{o.text}</pre> : <span><Prose text={o.text} /></span>}
              </label>
            ))}
            {checked && (
              <p className="why-note">
                <Prose text={q.options.find((o) => o.right)?.why ?? ''} />
              </p>
            )}
          </fieldset>
        ))}
      </div>
      {!checked ? (
        <div className="why-quick-row">
          <button type="button" className="btn btn-primary" disabled={picks.some((p) => p === undefined)} onClick={() => setState({ ...state, checked: true })} data-testid="why-quick-check">Check</button>
          <button type="button" className="btn btn-ghost" onClick={close}>Cancel</button>
        </div>
      ) : (
        <div className="why-quick-row" data-testid="why-quick-result" data-ok={ok || undefined}>
          <span className="why-verdict">{ok ? `Both right. ${hasExam ? 'Skip to the Exam+ tasks.' : 'This section has no Exam+ tasks: go to its last task.'}` : 'Not both yet. Start from task 1.'}</span>
          {target && (
            <button type="button" className="btn btn-primary" onClick={() => { onJump(target); close() }} data-testid="why-quick-go">
              {ok ? (hasExam ? 'Skip to the Exam+ tasks' : 'Go to the last task') : 'Start from task 1'} <ArrowRight size={14} />
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={close}>Close</button>
        </div>
      )}
    </div>
  )
}

export function WhyCard({ why, storeKey, defaultFolded = false, foldedShows = 'title', meta, links, onJump, quick }: {
  /** "≈ 25 min · 11 tasks", on the title line */
  meta?: string | null
  /** the first task of the part each "Inside" item stands for (undefined: plain text); with `onJump` they are links */
  links?: (string | undefined)[]
  onJump?: (taskId: string) => void
  /** the "I know this" check; left out where there is no such thing (the class page) */
  quick?: WhyQuick
  why: WhyIntro
  /** where the learner's choice is kept (src/core/whyIntro.ts `whyKey`) */
  storeKey: string
  /** folded until the learner opens it (the class page) */
  defaultFolded?: boolean
  /** what stays visible when it is folded: just the title line, or the title and the problem */
  foldedShows?: 'title' | 'problem'
}) {
  const [hidden, setHidden] = useState<boolean>(() => readWhyHidden(storeKey) ?? defaultFolded)
  const toggle = () => {
    writeWhyHidden(storeKey, !hidden)
    setHidden(!hidden)
  }
  const [check, setCheck] = useState<CheckState>({ phase: 'off' })
  const canCheck = !!quick && !!onJump && Object.hasOwn(SECTION_TESTS, quick.sectionId)
  const startCheck = async () => {
    if (!quick) return
    setCheck({ phase: 'loading' })
    try {
      const bank = await (await import('../data/examBanks')).loadPublicBank('dbms')
      const qs = bank ? quickCheck(bank, quick.sectionId, 1) : null
      setCheck(qs ? { phase: 'ask', qs, picks: qs.map(() => undefined), checked: false } : { phase: 'none' })
    } catch {
      setCheck({ phase: 'none' })
    }
  }
  const { strip } = why
  const out = strip.output
  return (
    <aside className="why" data-testid="why-card" data-folded={hidden || undefined} aria-label="Why this topic">
      <div className="why-head">
        <Lightbulb size={15} aria-hidden className="why-icon" />
        <h3 className="why-title">
          {why.title}
          {meta && <span className="why-meta" data-testid="why-meta"> · {meta}</span>}
        </h3>
        {canCheck && !hidden && check.phase === 'off' && (
          <button type="button" className="why-link why-know" onClick={startCheck} data-testid="why-know">I know this</button>
        )}
        <button type="button" className="btn btn-ghost why-toggle" onClick={toggle} aria-expanded={!hidden} data-testid="why-toggle">
          {hidden ? <ChevronDown size={14} /> : <ChevronUp size={14} />} {hidden ? 'Show' : 'Hide'}
        </button>
      </div>
      {hidden && foldedShows === 'problem' && (
        <p className="why-p why-p-folded" data-testid="why-problem-folded">
          <Prose text={why.problem} />
        </p>
      )}
      {!hidden && quick && onJump && <QuickCheck quick={quick} state={check} setState={setCheck} onJump={onJump} />}
      {!hidden && (
        <div className="why-body">
          <p className="why-p why-builds" data-testid="why-builds">{why.buildsOn}</p>
          <div className="why-cols">
            <p className="why-p" data-testid="why-problem">
              <b>The problem. </b>
              <Prose text={why.problem} />
            </p>
            <p className="why-p">
              <b>At work. </b>
              <Prose text={why.atWork} />
            </p>
            <div className="why-trap" data-testid="why-trap">
              <div className="why-label">Exam trap</div>
              <p className="why-p">
                <Prose text={why.trap} />
              </p>
            </div>
          </div>
          <div className="why-inside-row">
            <span className="why-label">Inside</span>
            <ol className="why-inside">
              {why.inside.map((x, i) => (
                <li key={x}>
                  {links?.[i] && onJump ? (
                    <button type="button" className="why-link" onClick={() => onJump(links[i]!)} data-testid="why-inside-link">{x}</button>
                  ) : (
                    x
                  )}
                </li>
              ))}
            </ol>
          </div>
          <div className="why-can">
            <div className="why-label">You'll be able to</div>
            <div className="why-strip" data-testid="why-strip">
              <div className="why-panel">
                <div className="why-panel-title">Input</div>
                {strip.inputs.map((i) => (
                  <Mini key={i.table.caption} table={i.table} />
                ))}
              </div>
              <span className="why-arrow" aria-hidden>
                <ArrowRight className="why-arrow-wide" size={18} />
                <ArrowDown className="why-arrow-narrow" size={18} />
              </span>
              <div className="why-panel">
                <div className="why-panel-title">Query</div>
                <pre className="why-sql mono">{strip.query}</pre>
                {strip.note && (
                  <p className="why-note">
                    <Prose text={strip.note} />
                  </p>
                )}
              </div>
              <span className="why-arrow" aria-hidden>
                <ArrowRight className="why-arrow-wide" size={18} />
                <ArrowDown className="why-arrow-narrow" size={18} />
              </span>
              <div className="why-panel">
                <div className="why-panel-title">{out.kind === 'refused' ? 'Refused' : out.kind === 'after' ? 'After' : 'Output'}</div>
                {out.kind === 'refused' ? (
                  <div className="why-refused" role="alert" data-testid="why-refused">
                    <b>Msg {out.code}</b>
                    <span>{out.text}</span>
                    <span className="why-refused-sub">No row was added.</span>
                  </div>
                ) : (
                  <Mini table={out.table} />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
