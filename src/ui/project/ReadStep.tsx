// The parts of a project page that are words, not code: a step that is only read (tables, rows, questions) and the questions of the
// oral defence after a step is passed. Texts come from the project's file.
import { useState } from 'react'
import type { DefenceQuestion, Question, ReadBlock } from '../../data/triggerProject/types'
import type { StepProgress } from '../../core/triggerProject'
import { twoColumns } from '../../core/tableColumns'
import { splitOf } from '../../core/readLayout'
import { About } from './About'
import { AnnotatedCode } from '../AnnotatedCode'
import { Words } from './Words'
import { DiagramView } from './Diagram'
import { FlowRows } from './FlowRows'
import { sqlNodes } from './Sql'

const Paragraphs = ({ text }: { text?: string[] }) => <>{text?.map((p, i) => <p key={i}><Words text={p} /></p>)}</>

export function ReadCard({ block: b, alone }: { block: ReadBlock; /** it has the width of the page to itself */ alone: boolean }) {
  const split = alone ? splitOf(b) : null
  return (
    <section className="mk-card" data-testid="read-block">
      <h3 className="mk-h3">{b.title}</h3>
      <div className="tp-cardbody" data-split={split ?? undefined}>
      {b.text && <div className="tp-cardbody-text"><Paragraphs text={b.text} /></div>}
      {b.schema && (
        <div className="tp-schema">
          <Schema tables={b.schema} />
        </div>
      )}
      {b.table && (
        <div className="mk-tablewrap tp-read-table" tabIndex={0} role="group" aria-label={b.title}>
          <table className="mk-table">
            <thead><tr>{b.table.columns.map((c, i) => <th key={i}><Words text={c} /></th>)}</tr></thead>
            <tbody>{b.table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'mk-null' : undefined}>{v === null ? 'NULL' : <Words text={v} />}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {(b.diagram || b.flow) && <div className="tp-cardbody-picture">
        {b.diagram && <DiagramView diagram={b.diagram} label={b.title} />}
        {b.flow && <FlowRows flow={b.flow} label={b.title} />}
      </div>}
      {b.code && <AnnotatedCode code={b.code} notes={b.notes} colour={sqlNodes} />}
      {b.after && <div className="tp-cardbody-after"><Paragraphs text={b.after} /></div>}
      </div>
    </section>
  )
}

/** About how many lines a table card takes. */
const heightOf = (t: SchemaTable) => 2 + (t.about ? t.about.split('\n').reduce((n, l) => n + Math.ceil(l.length / 60 || 1), 0) : 0) + t.columns.reduce((n, c) => n + 1 + (c.note ? Math.ceil(c.note.length / 70) : 0), 0)

type SchemaTable = NonNullable<ReadBlock['schema']>[number]

/** The tables as cards: in two columns on a wide page, the tallest on the left; in their own order in one column. */
function Schema({ tables }: { tables: SchemaTable[] }) {
  const card = (i: number) => {
    const t = tables[i]
    return (
      <div key={t.name} className="tp-entity" style={{ order: i }} data-testid="table-card">
        <b className="mono">{t.name}</b>
        {t.about && <About text={t.about} className="tp-entity-about" />}
        <div className="tp-cols">
          <span className="tp-cols-h">Columns</span>
          <ul>
            {t.columns.map((c) => (
              <li key={c.name} data-key={c.key}><span className="tp-key">{c.key}</span><code className="mono">{c.name}</code>{c.note && <span className="tp-col-note"><Words text={c.note} /></span>}</li>
            ))}
          </ul>
        </div>
      </div>
    )
  }
  const columns = twoColumns(tables.map(heightOf)).filter((c) => c.length)
  return <div className="tp-schema-cols">{columns.map((c, n) => <div key={n} className="tp-schema-col">{c.map(card)}</div>)}</div>
}

/** Multiple choice with a reason for every option; `picked` holds the option of each question, -1 for none. */
export function Questions({ name, quiz, picked, onPick }: { name: string; quiz: Question[]; picked: number[] | undefined; onPick: (picked: number[]) => void }) {
  const at = (q: number) => picked?.[q] ?? -1
  return (
    <div className="tp-quizbox">
    <div className="tp-quiz">
      {quiz.map((q, i) => (
        <div key={i}>
          <p><b><Words text={q.question} /></b></p>
          <ul className="tp-guess">
            {q.options.map((o, j) => (
              <li key={j} data-right={at(i) === j ? o.right : undefined}>
                <label><input type="radio" name={`quiz-${name}-${i}`} checked={at(i) === j} onChange={() => onPick(quiz.map((_, k) => (k === i ? j : at(k))))} /> <Words text={o.text} /></label>
                {at(i) === j && <p className="tp-because" role="status"><b>{o.right ? 'Right.' : 'Not this one.'}</b> <Words text={o.why} /></p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
    </div>
  )
}

/** Questions an examiner may ask. The sample answer opens once the student has written at least a line; nothing is graded.
 *  `early`: the step has not passed yet. */
export function Defence({ questions, keys, kept, early, onChange }: { questions: DefenceQuestion[]; /** what each answer is kept by: the question as the file has it, whatever language is shown */ keys: string[]; kept: StepProgress['defence']; early?: boolean; onChange: (d: NonNullable<StepProgress['defence']>) => void }) {
  // the text as typed, so a slow store never moves the cursor
  const [mine, setMine] = useState(() => kept ?? {})
  const put = (question: string, v: { text: string; open?: boolean; more?: boolean }) => {
    const next = { ...mine, [question]: v }
    setMine(next)
    onChange(next)
  }
  const written = keys.filter((k) => mine[k]?.text.trim()).length
  return (
    <section className="mk-card" data-testid="project-defence">
      <details className="tp-defend">
      <summary><h3 className="mk-h3">Defend it aloud</h3> <span className="mk-muted">{written} of {questions.length} written</span></summary>
      <p className="mk-muted tp-lead">Say the answer, then write it in a line or two. The sample answer opens after that. Nothing here is graded.</p>
      {early && <p className="mk-muted tp-lead" data-testid="defence-early">Best after your own Check passes.</p>}
      <ol className="tp-defence">
        {questions.map((q, i) => {
          const at = keys[i]
          const m = mine[at] ?? { text: '' }
          const ready = m.text.trim() !== ''
          return (
            <li key={at}>
              <label htmlFor={`tp-defence-${i}`}><b><Words text={q.question} /></b></label>
              <textarea id={`tp-defence-${i}`} rows={2} value={m.text} onChange={(e) => put(at, { ...m, text: e.target.value })} />
              {!m.open ? (
                <button type="button" className="mk-btn" disabled={!ready} title={ready ? undefined : 'Write your own answer first'} onClick={() => put(at, { ...m, open: true })}>Show the sample answer</button>
              ) : !q.short ? (
                <p className="tp-sample"><b>Sample answer.</b> <Words text={q.answer} /></p>
              ) : (
                <>
                  <p className="tp-sample" data-testid="defence-short"><b>Short answer.</b> <Words text={q.short} /></p>
                  <button type="button" className="mk-link" aria-expanded={!!m.more} onClick={() => put(at, { ...m, more: !m.more })}>{m.more ? 'Less' : 'More'}</button>
                  {m.more && <p className="tp-sample" data-testid="defence-full"><b>Full answer.</b> <Words text={q.answer} /></p>}
                </>
              )}
            </li>
          )
        })}
      </ol>
      </details>
    </section>
  )
}
