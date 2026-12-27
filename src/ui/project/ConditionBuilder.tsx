// "Build the condition" (src/core/projectCondition.ts): column, sign, column for every line of an EXISTS, before the code. Closed
// until asked for, so the editor stays in sight; the picks stay with the step.
import { useState } from 'react'
import { complete, conditionCode, lineRight, NO_PICK, OPS, options, packPick, unary, unpackPick, whyWrong, type Pick } from '../../core/projectCondition'
import type { ConditionBuild } from '../../data/triggerProject/types'
import { langOf } from '../../core/projectTranslation'
import { SqlPre } from './Sql'
import { Words } from './Words'

export interface ConditionWork {
  /** per exercise (its number) the packed pick of each line */
  picks?: Record<string, string[]>
  open?: boolean
}

function Exercise({ c, at, picks, onPicks }: { c: ConditionBuild; at: number; picks: string[] | undefined; onPicks: (p: string[]) => void }) {
  const chosen = c.lines.map((_, i) => unpackPick(picks?.[i]))
  const [marked, setMarked] = useState(() => chosen.every(complete) && c.lines.every((l, i) => lineRight(l, chosen[i])))
  const [missing, setMissing] = useState(false)
  const opts = options(c)
  const set = (i: number, part: Partial<Pick>) => {
    const next = c.lines.map((_, j) => packPick(j === i ? { ...chosen[j] ?? NO_PICK, ...part } : chosen[j]))
    setMarked(false)
    setMissing(false)
    onPicks(next)
  }
  const check = () => {
    if (!chosen.every(complete)) return setMissing(true)
    setMissing(false)
    setMarked(true)
  }
  const right = c.lines.map((l, i) => lineRight(l, chosen[i]))
  const all = marked && right.every(Boolean)
  const select = (i: number, part: keyof Pick, list: readonly string[], name: string) => (
    <select value={chosen[i][part]} onChange={(e) => set(i, { [part]: e.target.value })} aria-label={`Line ${i + 1}: ${name}`} data-testid={`cond-${at}-${i}-${part}`} className="mono">
      <option value="">{name}…</option>
      {list.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  )
  return (
    <div className="tp-cond" data-testid={`condition-${at}`} data-right={all || undefined}>
      <p><b lang={langOf(c.title)}><Words text={c.title} /></b></p>
      <p lang={langOf(c.intro)}><Words text={c.intro} /></p>
      {c.table && (
        <div className="mk-tablewrap tp-rows"><table className="mk-table mono" aria-label="Example rows">
          <thead><tr>{c.table.columns.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{c.table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'mk-null' : undefined}>{v ?? 'NULL'}</td>)}</tr>)}</tbody>
        </table></div>
      )}
      <p className="mk-muted mono tp-cond-from">{c.not ? 'NOT ' : ''}EXISTS ( {c.from} WHERE …)</p>
      <ol className="tp-cond-lines">
        {c.lines.map((l, i) => (
          <li key={i} data-right={marked ? right[i] : undefined}>
            <span className="tp-cond-ask" lang={langOf(l.ask)}><Words text={l.ask} /></span>
            <span className="tp-cond-pick">
              {select(i, 'left', opts.left, 'column')}
              {select(i, 'op', OPS, 'sign')}
              {!unary(chosen[i].op) && select(i, 'right', opts.right, 'column')}
              {marked && <b className="tp-cond-mark" data-ok={right[i]}><span aria-hidden="true">{right[i] ? '✓' : '✗'}</span><span className="tp-sr">{right[i] ? 'right' : 'not right'}</span></b>}
            </span>
            {marked && !right[i] && <p className="tp-cond-why" role="status" lang={langOf(l.why)}><Words text={whyWrong(l, chosen[i])} /></p>}
          </li>
        ))}
      </ol>
      <div className="mk-row"><button type="button" className="mk-btn" onClick={check} data-testid={`cond-check-${at}`}>Check these lines</button></div>
      {missing && <p className="tp-err" role="status">Pick a column, a sign and a column on every line first.</p>}
      {all && (
        <div data-testid={`cond-code-${at}`}>
          <p role="status"><b>That is the condition.</b> As code:</p>
          <SqlPre code={conditionCode(c)} />
        </div>
      )}
    </div>
  )
}

/** Looking for a neighbour or for the same row before the change: the id is compared the other way round. */
function Difference({ looks }: { looks: Set<ConditionBuild['looks']> }) {
  return (
    <dl className="tp-cond-diff" data-testid="cond-difference">
      <div data-on={looks.has('other') || undefined}><dt>Another row (a neighbour)</dt><dd>The id is <code className="mono">&lt;&gt;</code>: not the row itself.</dd></div>
      <div data-on={looks.has('same') || undefined}><dt>The same row before the change (<code className="mono">deleted</code>)</dt><dd>The id is <code className="mono">=</code>: that very row.</dd></div>
    </dl>
  )
}

export function ConditionBuilder({ conditions, exists, work, onWork }: { conditions: ConditionBuild[]; /** the rule is solved with EXISTS */ exists: boolean; work: ConditionWork | undefined; onWork: (w: ConditionWork) => void }) {
  const open = !!work?.open
  return (
    <section className="tp-condbox" data-testid="condition-builder">
      <div className="tp-cond-head">
        <button type="button" className={open ? 'mk-link' : 'mk-btn'} aria-expanded={open} onClick={() => onWork({ ...work, open: !open })} data-testid="cond-toggle">
          {open ? 'Skip: go straight to the code' : 'Build the condition first'}
        </button>
        {!open && <span className="mk-muted">{exists ? 'Stuck on EXISTS?' : 'Not sure about the condition?'} Pick each line in words first.</span>}
      </div>
      {open && (
        <div>
          <h4 className="tp-h4">Build the condition, before the code</h4>
          <Difference looks={new Set(conditions.map((c) => c.looks))} />
          {conditions.map((c, i) => (
            <Exercise key={i} c={c} at={i} picks={work?.picks?.[i]} onPicks={(p) => onWork({ ...work, picks: { ...work?.picks, [i]: p } })} />
          ))}
        </div>
      )}
    </section>
  )
}
