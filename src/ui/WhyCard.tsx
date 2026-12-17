// "Why this topic": the short card at the top of a practice section. The problem, where it shows up at work, a strip
// "input → query → output" on real rows, what is inside, the exam trap. Data: `why` of a section (src/data/practiceWhy.ts);
// the strips are checked against the real engine in tests/whyIntro.test.ts. Colours are the page's variables (dark theme follows).
import { useState } from 'react'
import { ArrowDown, ArrowRight, ChevronDown, ChevronUp, Lightbulb } from 'lucide-react'
import type { WhyCell, WhyIntro, WhyTable } from '../data/practiceWhy'
import { readWhyHidden, writeWhyHidden } from '../core/whyIntro'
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

export function WhyCard({ why, storeKey, defaultFolded = false, foldedShows = 'title' }: {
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
  const { strip } = why
  const out = strip.output
  return (
    <aside className="why" data-testid="why-card" data-folded={hidden || undefined} aria-label="Why this topic">
      <div className="why-head">
        <Lightbulb size={15} aria-hidden className="why-icon" />
        <h3 className="why-title">{why.title}</h3>
        <button type="button" className="btn btn-ghost why-toggle" onClick={toggle} aria-expanded={!hidden} data-testid="why-toggle">
          {hidden ? <ChevronDown size={14} /> : <ChevronUp size={14} />} {hidden ? 'Show' : 'Hide'}
        </button>
      </div>
      {hidden && foldedShows === 'problem' && (
        <p className="why-p why-p-folded" data-testid="why-problem-folded">
          <Prose text={why.problem} />
        </p>
      )}
      {!hidden && (
        <div className="why-body">
          <p className="why-p why-builds" data-testid="why-builds">{why.buildsOn}</p>
          <p className="why-p" data-testid="why-problem">
            <b>The problem. </b>
            <Prose text={why.problem} />
          </p>
          <p className="why-p">
            <b>At work. </b>
            <Prose text={why.atWork} />
          </p>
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
          <div className="why-two">
            <div>
              <div className="why-label">Inside</div>
              <ol className="why-inside">
                {why.inside.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
            </div>
            <div className="why-trap" data-testid="why-trap">
              <div className="why-label">Exam trap</div>
              <p className="why-p">
                <Prose text={why.trap} />
              </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
