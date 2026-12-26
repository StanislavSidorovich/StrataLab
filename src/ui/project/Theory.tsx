// The theory of a step: a long one in two columns on a wide window, and its outline (the points marked `outline`), which stands
// beside the code on the levels where the code is written.
import { ListChecks, ListTree } from 'lucide-react'
import type { TheoryPoint } from '../../data/triggerProject/types'
import { Words } from './Words'
import { SqlPre } from './Sql'

type Entry = string | TheoryPoint

function Point({ point: p }: { point: Entry }) {
  if (typeof p === 'string') return <p><Words text={p} /></p>
  return (
    <div className="tp-point">
      <p><Words text={p.text} /></p>
      {p.code && <SqlPre code={p.code} />}
      {p.table && <div className="mk-tablewrap"><table className="mk-table"><thead><tr>{p.table.columns.map((c, j) => <th key={j}><Words text={c} /></th>)}</tr></thead><tbody>{p.table.rows.map((row, j) => <tr key={j}>{row.map((v, k) => <td key={k}><Words text={v} /></td>)}</tr>)}</tbody></table></div>}
    </div>
  )
}

/** Much enough to read that two columns help. */
const long = (theory: Entry[]) => theory.length >= 3 && theory.reduce((n, p) => n + (typeof p === 'string' ? p.length : p.text.length + (p.code?.length ?? 0)), 0) > 900

export function TheoryText({ theory }: { theory: Entry[] }) {
  return (
    <div className="tp-theorybox">
      <div className="tp-theorytext" data-long={long(theory) || undefined}>
        {theory.map((p, i) => <div key={i} className="tp-entry"><Point point={p} /></div>)}
      </div>
    </div>
  )
}

/** Nothing without a point marked `outline`. */
export function Outline({ theory }: { theory: Entry[] | undefined }) {
  const points = theory?.filter((p): p is TheoryPoint => typeof p !== 'string' && !!p.outline) ?? []
  if (!points.length) return null
  return (
    <details className="tp-outline" data-testid="project-outline">
      <summary><ListTree size={14} aria-hidden="true" /> Outline</summary>
      <div>{points.map((p, i) => <Point key={i} point={p} />)}</div>
    </details>
  )
}

/** The same five questions for every project, to ask of the code before Check. */
const ASK = [
  'Is every bracket closed, and where it should be?',
  'Does every query inside have `SELECT 1 FROM` and a table?',
  'Is every table inside linked to the new row `i`?',
  'Does every `OR` stand in brackets of its own?',
  'Have you read each comparison with numbers, the border too: a minute before, exactly on it, the start and the end of the day?',
]

export function SelfCheck() {
  return (
    <details className="tp-outline" data-testid="self-check">
      <summary><ListChecks size={14} aria-hidden="true" /> Check yourself</summary>
      <ol>{ASK.map((q) => <li key={q}><Words text={q} /></li>)}</ol>
    </details>
  )
}
