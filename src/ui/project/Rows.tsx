// The small table of the project page's rows: cases, examples, the rows of a rule.
export function Rows({ columns, rows, other, label }: { columns: string[]; rows: readonly (readonly (string | number | null)[])[]; /** rows to compare with: the ones not among them are marked */ other?: readonly (readonly (string | number | null)[])[]; label: string }) {
  if (!rows.length) return <span className="tp-none">no rows</span>
  const key = (r: readonly (string | number | null)[]) => r.map((v) => (v === null ? 'NULL' : String(v))).join('|')
  const left = other?.map(key)
  return (
    <div className="mk-tablewrap tp-rows">
      <table className="mk-table mono" aria-label={label}>
        <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const at = left ? left.indexOf(key(r)) : 0
            if (left && at >= 0) left.splice(at, 1)
            return <tr key={i} data-odd={at < 0 || undefined}>{r.map((v, j) => <td key={j} className={v === null ? 'mk-null' : undefined}>{v === null ? 'NULL' : v}</td>)}</tr>
          })}
        </tbody>
      </table>
    </div>
  )
}
