// Calculation practice of the Data Mining course: `#course=dm&gen=all` lists the generators, `#course=dm&gen=<id>&seed=<n>` is one task
// with its numbers from the seed (kept in the address, so a reload or a shared link shows the same task). Rules and maths: src/core/dmGen.ts.
import { useMemo, useState } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import { courseHash } from '../core/courseLink'
import { GENERATORS, checkField, fix, generate, generatorById, newSeed, toleranceText, type FieldVerdict } from '../core/dmGen'

const VERDICT_TEXT: Record<FieldVerdict, string> = { empty: 'Type a number.', nan: 'That is not a number.', right: 'Right.', wrong: 'Not quite.' }

export function GeneratorList({ topicTitle }: { topicTitle: (id: string) => string }) {
  return (
    <>
      <h1 className="mk-h1">Calculation practice</h1>
      <p className="mk-muted">The same kind of calculation as on the exam, with new numbers every time. Type your answer, then read the worked solution step by step. Each task has a seed in its address: send the link and a classmate gets the same numbers.</p>
      <ul className="dc-topics" data-testid="gen-list">
        {GENERATORS.map((g) => (
          <li key={g.id}>
            <a className="dc-topic" href={courseHash({ course: 'dm', gen: g.id })} data-gen={g.id}>
              <span className="dc-ttitle">{g.title}<span className="mk-muted dc-gsum"> {g.summary}</span></span>
              <span className="dc-tmeta"><span className="mk-muted">{g.topics.map(topicTitle).slice(0, 2).join(' · ')}</span><ArrowRight size={14} /></span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

export function GeneratorTask({ id, seed: seedIn, topicTitle, topic = null }: { id: string; seed: number | null; topicTitle: (id: string) => string; /** shown as a task of this topic's page: no page heading, and the address keeps the topic */ topic?: string | null }) {
  const g = generatorById(id)
  const [seed, setSeed] = useState(() => {
    const s = seedIn ?? newSeed()
    // a link without a seed gets one in the address at once, so a reload shows the same task
    if (g) history.replaceState(null, '', courseHash({ course: 'dm', topic, gen: id, seed: s }))
    return s
  })
  const [draft, setDraft] = useState(String(seed))
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState<Record<string, FieldVerdict> | null>(null)
  const [solution, setSolution] = useState(false)
  const gen = useMemo(() => generate(id, seed), [id, seed])

  if (!g || !gen) {
    return (
      <>
        <p className="mk-warn" data-testid="gen-unknown">There is no calculation “{id}”. <a href={courseHash({ course: 'dm', gen: 'all' })}>See all calculations</a>.</p>
      </>
    )
  }
  const p = gen.problem
  const go = (s: number) => {
    history.replaceState(null, '', courseHash({ course: 'dm', topic, gen: id, seed: s }))
    setSeed(s)
    setDraft(String(s))
    setTyped({})
    setChecked(null)
    setSolution(false)
  }
  const useSeed = () => {
    const s = /^[0-9]{1,9}$/.test(draft.trim()) ? Number(draft.trim()) : 0
    if (s > 0) go(s)
  }
  const check = () => {
    const r: Record<string, FieldVerdict> = {}
    for (const f of p.fields) r[f.id] = checkField(f, typed[f.id] ?? '')
    setChecked(r)
  }
  const allRight = checked && p.fields.every((f) => checked[f.id] === 'right')
  return (
    <div data-testid="gen-task" data-gen={id} data-seed={seed}>
      {topic ? (
        <h3 className="mk-h3 dc-gtitle">{g.title}</h3>
      ) : (
        <>
          <p className="dc-crumbs"><a href={courseHash({ course: 'dm', gen: 'all' })}>All calculations</a></p>
          <h1 className="mk-h1">{g.title}</h1>
          <p className="mk-muted">Practises: {g.topics.map((t) => <span key={t}><a href={courseHash({ course: 'dm', topic: t })}>{topicTitle(t)}</a>{' · '}</span>)}</p>
        </>
      )}

      <div className="dc-seedrow">
        <span className="mk-muted">Seed <b data-testid="gen-seed">{seed}</b></span>
        <button type="button" className="btn btn-primary" onClick={() => go(newSeed())} data-testid="gen-new">New numbers</button>
        <label className="dc-seedin">
          <span className="mk-muted">Use seed</span>
          <input value={draft} inputMode="numeric" autoComplete="off" aria-label="Seed" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && useSeed()} data-testid="gen-seed-input" />
        </label>
        <button type="button" className="btn btn-ghost" onClick={useSeed}>Go</button>
      </div>

      <div className="mk-card dc-gtask">
        {p.statement.map((l, i) => <p key={i} className="mk-stem">{l}</p>)}
        {p.tables.map((t, ti) => (
          <div className="mk-tablewrap" key={ti}>
            <table className="mk-table" data-testid="gen-table">
              {t.caption && <caption>{t.caption}</caption>}
              <thead><tr>{t.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === 'missing' ? 'mk-null' : undefined}>{String(v)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ))}

        <div className="dc-fields">
          {p.fields.map((f) => {
            const v = checked?.[f.id]
            return (
              <label key={f.id} className="dc-field" data-verdict={v}>
                <span>{f.label}</span>
                <input
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={typed[f.id] ?? ''}
                  data-testid={`gen-input-${f.id}`}
                  onChange={(e) => { setTyped({ ...typed, [f.id]: e.target.value }); setChecked(null) }}
                  onKeyDown={(e) => e.key === 'Enter' && check()}
                />
                <span className="mk-muted dc-tol">{toleranceText(f)}</span>
                {v && <span className={`dc-fv ${v === 'right' ? 'right' : 'wrong'}`} data-testid={`gen-verdict-${f.id}`}>{v === 'right' ? <Check size={13} /> : <X size={13} />} {VERDICT_TEXT[v]}</span>}
              </label>
            )
          })}
        </div>
        <p className="mk-muted dc-tol">Commas work as decimal points (12,50), spaces are ignored, negative answers are fine.</p>
        <div className="task-actions dc-actions">
          <button type="button" className="btn btn-primary" onClick={check} data-testid="gen-check">Check</button>
          <button type="button" className="btn" onClick={() => setSolution(!solution)} aria-expanded={solution} data-testid="gen-solution-btn">{solution ? 'Hide the solution' : 'Show the worked solution'}</button>
          {allRight && <span className="dc-verdict right" role="status" data-testid="gen-allright"><Check size={14} /> All right.</span>}
        </div>
      </div>

      {solution && (
        <div className="mk-card dc-gtask" data-testid="gen-solution">
          <h3 className="mk-h3">Worked solution</h3>
          <ol className="dc-gsteps">
            {p.steps.map((s, i) => (
              <li key={i}>
                <b>{s.title}</b>
                <ul className="dc-steps">{s.lines.map((l, j) => <li key={j} className="dc-step">{l}</li>)}</ul>
              </li>
            ))}
          </ol>
          <p className="mk-muted dc-tol">Steps before the answer lines work on the unrounded numbers (shown with up to 6 decimals); the only rounding is in the “Answer” line.</p>
          <p className="dc-answers" data-testid="gen-answers"><b>Answers:</b> {p.fields.map((f) => `${f.label} = ${fix(f.answer, f.decimals)}`).join('; ')}</p>
        </div>
      )}
    </div>
  )
}
