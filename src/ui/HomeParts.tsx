// Small pieces of the homework pages: highlighted SQL, a result table, the demo tables next to a question, a copy button.
import { useState, type ReactNode } from 'react'
import type { HomeCell } from '../core/homeNormalize'
import type { HomeSet } from '../data/homework/types'

const KW = 'SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LEFT JOIN|INNER JOIN|RIGHT JOIN|FULL JOIN|JOIN|ON|AND|OR|NOT IN|NOT EXISTS|NOT|IN|IS|NULL|NULLIF|AS|COUNT|SUM|AVG|MAX|MIN|DISTINCT|DESC|ASC|EXISTS|ANY'
const KWRE = new RegExp(`('[^']*')|\\b(${KW})\\b|\\b(\\d+)\\b`, 'g')

/** SQL text with keywords, strings and numbers coloured (React nodes: nothing is inserted as HTML). */
export function SqlText({ text }: { text: string }) {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(KWRE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      <span key={n++} className={m[1] ? 'hw-str' : m[2] ? 'hw-kw' : 'hw-num'}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  out.push(text.slice(last))
  return <>{out}</>
}

export const SqlBlock = ({ text }: { text: string }) => (
  <div className="hw-code">
    <pre>
      <SqlText text={text} />
    </pre>
  </div>
)

const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`

export function ResultTable({ header, rows, more, shown = 10 }: { header: readonly string[]; rows: readonly (readonly HomeCell[])[]; more?: boolean; shown?: number }) {
  if (rows.length === 0) return <div className="hw-empty"><b>0 rows.</b> The query ran without an error; no row matched.</div>
  const part = rows.slice(0, shown)
  return (
    <>
      <div className="hw-tw">
        <table className="hw-table">
          <thead>
            <tr>{header.map((h, i) => <th key={i}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {part.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (v === null || v === undefined ? <td key={j}><i>NULL</i></td> : typeof v === 'number' ? <td key={j} className="n">{v}</td> : <td key={j}>{String(v)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > part.length && <div className="hw-more">+ {(rows.length - part.length).toLocaleString('en-US')} more rows (showing the first {part.length})</div>}
      </div>
      <div className="hw-cap">{more ? `${plural(rows.length, 'row')} or more` : plural(rows.length, 'row')}</div>
    </>
  )
}

export function TableCard({ set, name }: { set: HomeSet; name: string }) {
  const t = set.tables[name]
  if (!t) return null
  return (
    <div className="hw-tbl">
      <h4>{set.schema}.{t.name}</h4>
      <div className="hw-cnt">{t.rows.toLocaleString('en-US')} rows</div>
      <div className="hw-cols">
        {t.cols.map((c) => (
          <div key={c.name}>
            <span>{c.name}</span>
            <em>{c.type}</em>
            {c.pk && <b>PK</b>}
            {c.fk && <b className="fk">FK → {c.fk}</b>}
          </div>
        ))}
      </div>
      <table className="hw-table hw-mini">
        <thead>
          <tr>{t.cols.map((c) => <th key={c.name}>{c.name}</th>)}</tr>
        </thead>
        <tbody>
          {t.sample.map((r, i) => (
            <tr key={i}>{r.map((v, j) => (typeof v === 'number' ? <td key={j} className="n">{v}</td> : <td key={j}>{v}</td>))}</tr>
          ))}
        </tbody>
      </table>
      <div className="hw-cap" style={{ margin: '4px 0 0' }}>first {t.sample.length} rows</div>
    </div>
  )
}

export function TablesFor({ set, names }: { set: HomeSet; names: readonly string[] }) {
  return (
    <>
      {names.map((n) => (
        <TableCard key={n} set={set} name={n} />
      ))}
    </>
  )
}

/** Copies a text; says so for two seconds. When the browser refuses, it selects nothing and says "Select and copy". */
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')
  return (
    <button
      type="button"
      className="hw-btn"
      onClick={() => {
        void (async () => {
          try {
            await navigator.clipboard.writeText(text)
            setState('done')
          } catch {
            setState('failed')
          }
          setTimeout(() => setState('idle'), 2500)
        })()
      }}
    >
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Select and copy it by hand' : label}
    </button>
  )
}
