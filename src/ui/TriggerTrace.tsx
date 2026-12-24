import { useState } from 'react'
import { ChevronDown, ChevronRight, Zap } from 'lucide-react'
import { byStatement, cutLine, firingLine, TRACE_SHOWN, type TraceTable, type TriggerFiring, type TriggerTrace as Trace } from '../core/triggerTrace'

/** More firings than this start folded. */
const OPEN_UP_TO = 3

/** One of the two tables of a firing: the first TRACE_SHOWN rows, then "+N more". */
function Snapshot({ name, t }: { name: string; t: TraceTable }) {
  const shown = t.rows.slice(0, TRACE_SHOWN)
  const more = t.total - shown.length
  return (
    <div className="min-w-0" data-testid={`trace-${name}`}>
      <div style={{ color: 'var(--muted)', fontSize: 11 }}>
        {name} · {t.total.toLocaleString('en-US')} row{t.total === 1 ? '' : 's'}
      </div>
      {t.columns.length === 0 ? (
        <div style={{ color: 'var(--muted)' }}>no columns</div>
      ) : (
        <div className="overflow-x-auto" style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 4 }}>
          <table className="mono" style={{ borderCollapse: 'collapse', fontSize: 11.5 }}>
            <thead>
              <tr>
                {t.columns.map((c, i) => (
                  <th key={i} className="text-left px-2 py-0.5" style={{ background: 'var(--panel-2)', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr>
                  <td colSpan={t.columns.length} className="px-2 py-0.5" style={{ color: 'var(--muted)', fontStyle: 'italic' }}>
                    empty
                  </td>
                </tr>
              )}
              {shown.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j} className="px-2 py-0.5" style={{ borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap', color: v === null ? 'var(--muted)' : undefined, fontStyle: v === null ? 'italic' : undefined }}>
                      {v === null ? 'NULL' : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more > 0 && <div style={{ color: 'var(--muted)', fontSize: 11 }}>+{more.toLocaleString('en-US')} more</div>}
    </div>
  )
}

function Firing({ f }: { f: TriggerFiring }) {
  const [open, setOpen] = useState(false)
  const bad = f.rolledBack || f.failed
  return (
    <div style={{ marginLeft: (f.level - 1) * 18 }} data-testid="trace-firing" data-level={f.level}>
      <button
        type="button"
        className="flex items-start gap-1.5 text-left w-full rounded px-1 py-0.5"
        style={{ color: bad ? 'var(--danger)' : 'var(--text)' }}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={open ? 'Hide inserted and deleted' : 'Show the rows of inserted and deleted'}
      >
        {open ? <ChevronDown size={13} className="shrink-0 mt-0.5" /> : <ChevronRight size={13} className="shrink-0 mt-0.5" />}
        <Zap size={12} className="shrink-0 mt-0.5" style={{ color: bad ? 'var(--danger)' : 'var(--accent)' }} aria-hidden />
        <span className="min-w-0 break-words">{firingLine(f)}</span>
      </button>
      {open && (
        <div className="grid gap-3 pl-6 py-1" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, max-content))' }}>
          <Snapshot name="inserted" t={f.inserted} />
          <Snapshot name="deleted" t={f.deleted} />
        </div>
      )}
    </div>
  )
}

/**
 * What the triggers did in a run: one line per firing, in order, nested ones indented by level; a click shows the
 * `inserted` and `deleted` tables of that firing. Nothing when no trigger fired. Folded when there are more than three, or
 * from the start with `folded` (a page that shows many of them).
 */
export function TriggerTrace({ trace, folded = false }: { trace?: Trace | null; folded?: boolean }) {
  const [open, setOpen] = useState<boolean | null>(null)
  if (!trace || trace.firings.length === 0) return null
  const n = trace.total
  const shown = open ?? (!folded && n <= OPEN_UP_TO)
  const groups = byStatement(trace)
  const named = groups.length > 1
  return (
    <div className="mono" style={{ fontSize: 12, borderTop: '1px solid var(--line)', padding: '4px 12px' }} role="region" aria-label="Triggers that fired" data-testid="trigger-trace">
      <button type="button" className="flex items-center gap-1.5" style={{ color: 'var(--muted)', fontSize: 11 }} aria-expanded={shown} onClick={() => setOpen(!shown)}>
        {shown ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Zap size={12} aria-hidden /> Triggers that fired ({n.toLocaleString('en-US')})
      </button>
      {shown && (
        <div className="mt-0.5">
          {groups.map((g) => (
            <div key={g.statement}>
              {named && (
                <div style={{ color: 'var(--muted)', fontSize: 11, marginTop: 4 }} data-testid="trace-statement">
                  Statement {g.statement}
                </div>
              )}
              {g.firings.map((f, i) => (
                <Firing key={i} f={f} />
              ))}
            </div>
          ))}
          {trace.cut && (
            <div style={{ color: 'var(--warn-text, var(--muted))', marginTop: 4 }} data-testid="trace-cut">
              {cutLine(trace)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
