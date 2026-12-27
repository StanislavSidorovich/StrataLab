// "Run this case": the rows the case reads before the statement, the statement, the rows after it, what is expected, and the query
// that reads them. With a WHILE loop in the trigger, its rounds as they ran.
import type { CaseResult } from '../../core/triggerProject'
import { changedColumns, type LoopTrace, type TriggerTrace as Trace } from '../../core/triggerTrace'
import type { ProjectCase } from '../../data/triggerProject/types'
import { expectedRows } from '../../core/triggerProject'
import { SqlPre } from './Sql'
import { Rows } from './Rows'
import { TriggerTrace } from '../TriggerTrace'

export type Ran =
  | { status: 'running'; message: string }
  | { status: 'problem'; title: string; text: string }
  | { status: 'done'; before: (string | number | null)[][]; result: CaseResult; code: string }

function Loop({ loop, n }: { loop: LoopTrace; n: number }) {
  const rounds = loop.rounds.length
  return (
    <div className="tp-loop" data-testid="case-loop">
      <p><b>The loop{n > 0 ? ` ${n + 1}` : ''}, round by round.</b> <code className="mono">WHILE {loop.condition}</code></p>
      {!loop.total && loop.ended === 'condition' && <p data-testid="loop-none">The condition was false the first time: the body never ran.</p>}
      <ol className="tp-rounds">
        {loop.rounds.map((changes, i) => (
          <li key={i} data-testid="loop-round">
            <p><b>Round {i + 1}.</b> The condition was true, so the body ran{changes.length ? ' and changed these rows:' : '; it changed no row.'}</p>
            {changes.map(changedColumns).map((c) => (
              <div key={c.table} className="tp-round-change">
                <span className="mono mk-muted">{c.table}</span>
                <div className="tp-pair">
                  <div className="tp-cell"><span className="tp-lab">Was</span><Rows columns={c.columns} rows={c.before} label={`Round ${i + 1}, ${c.table} before`} /></div>
                  <div className="tp-cell"><span className="tp-lab">Became</span><Rows columns={c.columns} rows={c.after} label={`Round ${i + 1}, ${c.table} after`} /></div>
                </div>
              </div>
            ))}
          </li>
        ))}
      </ol>
      {loop.total > rounds && <p className="mk-muted">+{loop.total - rounds} more rounds, not listed.</p>}
      {loop.total > 0 && <p data-testid="loop-end"><b>Then it stopped:</b> {loop.ended === 'break' ? 'BREAK left the loop.' : loop.ended === 'condition' ? `after round ${loop.total} the condition was false.` : 'an error or Stop ended it.'}</p>}
    </div>
  )
}

const loopsOf = (trace: Trace | undefined) => (trace?.firings ?? []).flatMap((f) => f.loops ?? [])

export function CaseRun({ c, ran, stale, onStop }: { c: ProjectCase; ran: Ran; stale: boolean; onStop: () => void }) {
  if (ran.status === 'running') return <p className="mk-muted" role="status" data-testid={`run-${c.id}`}>{ran.message} <button type="button" className="mk-link" onClick={onStop}>Stop</button></p>
  if (ran.status === 'problem') return <div className="tp-problem" role="alert" data-testid={`run-${c.id}`}><b>{ran.title}</b><p>{ran.text}</p></div>
  const { before, result } = ran
  const want = expectedRows(c.expect)
  const loops = loopsOf(result.trace)
  return (
    <div className="tp-run" data-testid={`run-${c.id}`} data-stale={stale || undefined} data-result={result.ok ? 'pass' : 'fail'}>
      <p role="status"><b>Case {c.id} alone, on fresh tables:</b> {result.ok ? 'it gives the expected rows.' : 'it does not give the expected rows.'}{stale && ' The code has changed since this run.'}</p>
      <div className="tp-cell"><span className="tp-lab">1. Before</span><Rows columns={c.columns} rows={before} label={`Before case ${c.id}`} /></div>
      <div className="tp-cell"><span className="tp-lab">2. The statement</span><SqlPre code={c.do} /></div>
      <div className="tp-pair">
        <div className="tp-cell"><span className="tp-lab">3. After</span><Rows columns={c.columns} rows={result.rows} other={want} label={`After case ${c.id}`} /></div>
        <div className="tp-cell"><span className="tp-lab">Expected{c.fails ? ': refused with an error, and then' : ''}</span><Rows columns={c.columns} rows={want} label={`Expected after case ${c.id}`} /></div>
      </div>
      {result.errors.map((e, i) => <p key={i} className={c.fails && result.ok ? 'tp-none' : 'tp-err'}>{e}</p>)}
      <div className="tp-cell"><span className="tp-lab">The rows are read with this query</span><SqlPre code={c.look} /></div>
      {loops.map((l, i) => <Loop key={i} loop={l} n={i} />)}
      {result.trace && <div className="tp-trace"><TriggerTrace trace={result.trace} /></div>}
    </div>
  )
}
