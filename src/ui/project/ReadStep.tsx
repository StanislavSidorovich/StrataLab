// The parts of a project page that are words, not code: a step that is only read (tables, rows, questions) and the questions of the
// oral defence after a step is passed. Texts come from the project's file.
import { useState } from 'react'
import type { Question, ReadBlock } from '../../data/triggerProject/types'
import type { StepProgress } from '../../core/triggerProject'
import { AnnotatedCode } from '../AnnotatedCode'
import { Prose } from '../Prose'
import { DiagramView } from './Diagram'
import { StageTag } from './Stages'
import { sqlNodes } from './Sql'

const Paragraphs = ({ text }: { text?: string[] }) => <>{text?.map((p, i) => <p key={i}><Prose text={p} /></p>)}</>

export function ReadCard({ block: b }: { block: ReadBlock }) {
  return (
    <section className="mk-card" data-testid="read-block">
      <h3 className="mk-h3">{b.title}</h3>
      <Paragraphs text={b.text} />
      {b.schema && (
        <div className="tp-schema">
          {b.schema.map((t) => (
            <div key={t.name} className="tp-entity">
              <b className="mono">{t.name}</b>
              {t.about && <p className="mk-muted">{t.about}</p>}
              <ul>
                {t.columns.map((c) => (
                  <li key={c.name} data-key={c.key}><span className="tp-key">{c.key}</span><code className="mono">{c.name}</code>{c.note && <span className="tp-col-note"><Prose text={c.note} /></span>}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {b.table && (
        <div className="mk-tablewrap tp-read-table" tabIndex={0} role="group" aria-label={b.title}>
          <table className="mk-table">
            <thead><tr>{b.table.columns.map((c) => <th key={c}><Prose text={c} /></th>)}</tr></thead>
            <tbody>{b.table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'mk-null' : undefined}>{v === null ? 'NULL' : <Prose text={v} />}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {b.diagram && <DiagramView diagram={b.diagram} label={b.title} />}
      {b.code && <AnnotatedCode code={b.code} notes={b.notes} colour={sqlNodes} />}
      <Paragraphs text={b.after} />
    </section>
  )
}

/** Multiple choice with a reason for every option; `picked` holds the option of each question, -1 for none. */
export function Questions({ name, quiz, picked, onPick }: { name: string; quiz: Question[]; picked: number[] | undefined; onPick: (picked: number[]) => void }) {
  const at = (q: number) => picked?.[q] ?? -1
  return (
    <div className="tp-quizbox">
    <div className="tp-quiz">
      {quiz.map((q, i) => (
        <div key={i}>
          <p><b><Prose text={q.question} /></b></p>
          <ul className="tp-guess">
            {q.options.map((o, j) => (
              <li key={j} data-right={at(i) === j ? o.right : undefined}>
                <label><input type="radio" name={`quiz-${name}-${i}`} checked={at(i) === j} onChange={() => onPick(quiz.map((_, k) => (k === i ? j : at(k))))} /> <Prose text={o.text} /></label>
                {at(i) === j && <p className="tp-because" role="status"><b>{o.right ? 'Right.' : 'Not this one.'}</b> <Prose text={o.why} /></p>}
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
export function Defence({ questions, kept, early, onChange }: { questions: { question: string; answer: string }[]; kept: StepProgress['defence']; early?: boolean; onChange: (d: NonNullable<StepProgress['defence']>) => void }) {
  // the text as typed, so a slow store never moves the cursor
  const [mine, setMine] = useState(() => kept ?? {})
  const put = (question: string, v: { text: string; open?: boolean }) => {
    const next = { ...mine, [question]: v }
    setMine(next)
    onChange(next)
  }
  const written = questions.filter((q) => mine[q.question]?.text.trim()).length
  return (
    <section className="mk-card" data-testid="project-defence" data-stage={6}>
      <StageTag n={6} />
      <details className="tp-defend">
      <summary><h3 className="mk-h3">Defend it aloud</h3> <span className="mk-muted">{written} of {questions.length} written</span></summary>
      <p className="mk-muted tp-lead">Say the answer, then write it in a line or two. The sample answer opens after that. Nothing here is graded.</p>
      {early && <p className="mk-muted tp-lead" data-testid="defence-early">Best after your own Check passes.</p>}
      <ol className="tp-defence">
        {questions.map((q, i) => {
          const m = mine[q.question] ?? { text: '' }
          const ready = m.text.trim() !== ''
          return (
            <li key={q.question}>
              <label htmlFor={`tp-defence-${i}`}><b><Prose text={q.question} /></b></label>
              <textarea id={`tp-defence-${i}`} rows={2} value={m.text} onChange={(e) => put(q.question, { ...m, text: e.target.value })} />
              {m.open
                ? <p className="tp-sample"><b>Sample answer.</b> <Prose text={q.answer} /></p>
                : <button type="button" className="mk-btn" disabled={!ready} title={ready ? undefined : 'Write your own answer first'} onClick={() => put(q.question, { ...m, open: true })}>Show the sample answer</button>}
            </li>
          )
        })}
      </ol>
      </details>
    </section>
  )
}
