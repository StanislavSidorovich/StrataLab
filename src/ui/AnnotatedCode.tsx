// Code with a note to the right of each line that has one (src/core/annotated.ts). Wide: code left, note right in a muted
// column. Narrow (the container under 44rem, e.g. the topic column): the note goes under its line. Notes are plain text in
// the page, not tooltips, so keyboard and screen readers get them in reading order; they are not selectable, so selecting
// the code copies the code only, and the Copy button gives the plain code too. "Hide notes" is one choice for all blocks.
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import { notesOf, type LineNotes } from '../core/annotated'
import { hangingIndent } from '../core/hangingIndent'
import { useNotes } from './notesState'
import { Prose } from './Prose'
import './annotatedCode.css'

/** The "Hide notes / Show notes" switch; it is the same one everywhere. */
export function NotesToggle() {
  const hidden = useNotes((s) => s.hidden)
  const setHidden = useNotes((s) => s.setHidden)
  return (
    <button type="button" className="ac-btn" aria-pressed={hidden} onClick={() => setHidden(!hidden)} data-testid="notes-toggle">
      {hidden ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
      {hidden ? 'Show notes' : 'Hide notes'}
    </button>
  )
}

function CopyButton({ code }: { code: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="ac-btn"
      onClick={() => {
        void navigator.clipboard?.writeText(code).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        }, () => {})
      }}
      data-testid="annotated-copy"
    >
      {done ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      {done ? 'Copied' : 'Copy code'}
    </button>
  )
}

/** Read-only code with notes. Without notes (or with the notes hidden) it is the plain block, as before. `heads`: something to
 *  show above a line (the key is the line, from 1); it stays when the notes are hidden. */
export function AnnotatedCode({ code, notes, className = '', copy = true, heads, colour }: { code: string; notes?: LineNotes; className?: string; copy?: boolean; heads?: Record<number, ReactNode>; /** the code coloured, one node per line */ colour?: (code: string) => ReactNode[] }) {
  const hidden = useNotes((s) => s.hidden)
  const fit = notesOf(code, notes)
  const lines = code.split('\n')
  const drawn: ReactNode[] = colour ? colour(code) : lines
  const whole = colour ? drawn.map((l, i) => <Fragment key={i}>{i > 0 && '\n'}{l}</Fragment>) : code
  if (!fit) return <pre className={`mono gd-code ${className}`}>{whole}</pre>
  return (
    <div className={`ac ${className}`} data-testid="annotated-code">
      <div className="ac-bar">
        <span className="ac-hint">{hidden ? 'Notes are hidden' : 'Each note explains the line next to it'}</span>
        {copy && <CopyButton code={code} />}
        <NotesToggle />
      </div>
      {hidden && !heads ? (
        <pre className="mono gd-code">{whole}</pre>
      ) : (
        <div className="ac-grid" role="group" aria-label="Code with a note beside each line">
          {lines.map((line, i) => (
            <Fragment key={i}>
              {heads?.[i + 1]}
              <div className="ac-row" data-noted={fit[i] && !hidden ? '' : undefined}>
                <code className="ac-code mono" style={{ '--hang': `${hangingIndent(line)}ch` } as CSSProperties}>{line ? drawn[i] : '\u00a0'}</code>
                {fit[i] && !hidden && (
                  <span className="ac-note">
                    <span className="sr-only">Note: </span>
                    <Prose text={fit[i]!} />
                  </span>
                )}
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
