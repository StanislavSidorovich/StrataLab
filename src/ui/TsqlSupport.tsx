// "What works in Lab's T-SQL": the list in src/data/tsqlSupport.ts shown three ways: a panel that opens and closes on
// the T-SQL practice pages (remembered in localStorage), a dialog from the T-SQL tab, Help and About (also by the link
// https://lab.quaera.app/#guide=tsql), and a link under an error Lab gave because it does not run that statement.
import { useState } from 'react'
import { create } from 'zustand'
import { ChevronDown, ChevronRight, Info, X } from 'lucide-react'
import { MAYBE_UNSUPPORTED_LINK, TSQL_FEEDBACK_LABEL, TSQL_FEEDBACK_URL, TSQL_REFERENCE, TSQL_SUPPORT, TSQL_SUPPORT_SUMMARY, TSQL_SUPPORT_TITLE, TSQL_WHERE_NOTE, UNSUPPORTED_LINK } from '../data/tsqlSupport'
import { unsupportedIn } from '../core/unsupported'
import { SqlServerLinks } from './SqlServerNote'

const OPEN_KEY = 'stratalab.tsqlSupport.open'

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    return false
  }
}
function writeOpen(open: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, open ? '1' : '0')
  } catch {
    // no storage (private mode, blocked): the panel still opens and closes, it just isn't remembered
  }
}

const MARK: Record<string, { sign: string; color: string }> = {
  works: { sign: '✓', color: 'var(--accent)' },
  differs: { sign: '≈', color: 'var(--warn-text)' },
  'not-yet': { sign: '✗', color: 'var(--danger)' },
}

/** The three groups and the reference line; `where` adds where procedures and triggers run. */
function SupportBody({ where }: { where?: boolean }) {
  return (
    <div className="space-y-3" style={{ lineHeight: 1.45 }}>
      <div className="grid gap-3 md:grid-cols-3">
        {TSQL_SUPPORT.map((g) => (
          <section key={g.id} data-testid={`tsql-support-${g.id}`} className="min-w-0">
            <div className="font-semibold mb-1" style={{ color: MARK[g.id].color }}>
              {MARK[g.id].sign} {g.title}
            </div>
            <ul className="m-0 pl-4 space-y-1" style={{ fontSize: 13 }}>
              {g.items.map((t) => (
                <li key={t} className="break-words">
                  {t}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {where && <p className="m-0" style={{ fontSize: 13, color: 'var(--muted)' }}>{TSQL_WHERE_NOTE}</p>}
      <p className="m-0 font-semibold" style={{ fontSize: 13 }}>
        {TSQL_REFERENCE}{' '}
        <a href={TSQL_FEEDBACK_URL} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>
          {TSQL_FEEDBACK_LABEL}
        </a>
        .
      </p>
      <p className="m-0" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
        <SqlServerLinks />
      </p>
    </div>
  )
}

/** On the T-SQL practice pages: a panel that opens and closes, closed until the learner opens it once. */
export function TsqlSupportPanel({ where }: { where?: boolean }) {
  const [open, setOpen] = useState(readOpen)
  const toggle = () => {
    setOpen(!open)
    writeOpen(!open)
  }
  return (
    <div className="rounded-lg" style={{ background: 'var(--warn-soft)', color: 'var(--text)', border: '1px solid var(--line)' }} data-testid="tsql-support">
      <button type="button" className="w-full text-left flex items-start gap-2 px-3 py-2" onClick={toggle} aria-expanded={open} data-testid="tsql-support-toggle">
        {open ? <ChevronDown size={16} className="shrink-0 mt-0.5" /> : <ChevronRight size={16} className="shrink-0 mt-0.5" />}
        <span className="min-w-0">
          <span className="font-semibold" style={{ color: 'var(--warn-text)' }}>{TSQL_SUPPORT_TITLE}</span>
          <span className="block" style={{ fontSize: 13, color: 'var(--muted)' }}>
            {TSQL_SUPPORT_SUMMARY} {open ? '' : 'Open to see the list.'}
          </span>
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3">
          <SupportBody where={where} />
        </div>
      )}
    </div>
  )
}

const useDialog = create<{ open: boolean }>(() => ({ open: false }))
export const openTsqlSupport = (open = true) => useDialog.setState({ open })

/** The same list as a dialog: the T-SQL tab's "What works", Help, About, and the link under an unsupported error. */
export function TsqlSupportDialog() {
  const open = useDialog((s) => s.open)
  if (!open) return null
  const close = () => openTsqlSupport(false)
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ background: 'rgba(10,14,20,0.55)' }}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      <div role="dialog" aria-label={TSQL_SUPPORT_TITLE} data-testid="tsql-support-dialog" className="w-full max-w-5xl max-h-full flex flex-col rounded-xl shadow-2xl" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
        <div className="flex items-start gap-3 px-4 sm:px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
          <Info size={20} style={{ color: 'var(--accent)' }} className="mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[16px]">{TSQL_SUPPORT_TITLE}</div>
            <div style={{ color: 'var(--muted)' }}>{TSQL_SUPPORT_SUMMARY}</div>
          </div>
          <button className="btn btn-ghost" onClick={close} aria-label="Close" autoFocus>
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-5 py-4">
          <SupportBody where />
        </div>
      </div>
    </div>
  )
}

/** Under an error: a link to the list when Lab refused the statement, or when DuckDB's syntax error may be a missing feature. */
export function UnsupportedLink({ texts }: { texts: string[] }) {
  const kind = unsupportedIn(texts)
  if (!kind) return null
  return (
    <button type="button" className="underline text-left mt-1" style={{ color: 'var(--accent)', fontSize: 12.5, fontFamily: 'var(--font-sans, inherit)' }} onClick={() => openTsqlSupport()} data-testid="unsupported-link">
      {kind === 'refused' ? UNSUPPORTED_LINK : MAYBE_UNSUPPORTED_LINK}
    </button>
  )
}
