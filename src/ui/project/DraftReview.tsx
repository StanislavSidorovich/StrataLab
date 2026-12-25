// "Review my draft" on Blank: what is ready first, then at most three notes at a time, each opened one step at a time (the place,
// a question, the shape of the line, the line). Rules: src/core/draftReview.ts. Nothing here runs the code; Check has the last word.
import { Check, CircleDashed, Eye, EyeOff, TriangleAlert } from 'lucide-react'
import type { NoteKind, PartState, Review, ReviewNote } from '../../core/draftReview'
import { Words } from './Words'
import { SqlPre } from './Sql'
import { hintName, Pager, usePage } from './Pager'

/** How far a note is opened: 0 the place, 1 the question, 2 the shape, 3 the line. */
export type Rungs = Record<string, number>
export const NOTES_AT_ONCE = 3

const STATE: Record<PartState, string> = { ready: 'ready', differs: 'something differs', missing: 'not written' }
const KIND: Record<NoteKind, string> = { wrong: 'To fix', differs: 'Differs from the sample', missing: 'Not there yet' }
const NEXT = ['Ask me a question', 'Show the shape of the line', 'Show the line']

export const placeOf = (n: ReviewNote) => (n.line !== null ? `Line ${n.line}` : n.after ? `Missing, after line ${n.after}` : 'Missing, at the top')

interface Props {
  review: Review
  /** Check passed on exactly this text: there is nothing to review */
  passed: boolean
  rungs: Rungs
  all: boolean
  peek: number | null
  onRung: (note: ReviewNote, rung: number) => void
  onAll: () => void
  onPeek: (part: number | null) => void
}

/** The newest rung of a note: a question, the shape of the code, the code. */
function NoteHint({ note, rung }: { note: ReviewNote; rung: number }) {
  const [at, setAt] = usePage(Math.min(rung, 3))
  return (
    <div role="status">
      <Pager at={at} count={Math.min(rung, 3)} name={hintName(at, 2)} onAt={setAt} />
      {at === 0 && <p data-testid="note-question"><Words text={note.question} /></p>}
      {at === 1 && <div data-testid="note-ghost"><SqlPre code={note.ghost} /></div>}
      {at === 2 && <div data-testid="note-answer"><SqlPre code={note.answer} /></div>}
    </div>
  )
}

export function DraftReview({ review, passed, rungs, all, peek, onRung, onAll, onPeek }: Props) {
  const { parts, notes } = review
  const ready = parts.filter((p) => p.state === 'ready')
  const shown = all ? notes : notes.slice(0, NOTES_AT_ONCE)
  const peeked = parts.find((p) => p.key === peek)
  return (
    <section className="tp-review" aria-label="Review of your draft" data-testid="draft-review">
      <h4 className="tp-h4">Review of your draft</h4>
      {review.status === 'long' ? (
        <p role="status">{review.aside ?? 'This text is too long to review.'}</p>
      ) : passed ? (
        <p role="status" data-testid="review-passed"><b>Check passed on this code.</b> There is nothing to review.</p>
      ) : (
        <>
          <p role="status" data-testid="review-summary">
            {review.status === 'empty' ? 'The editor is empty. Write the first part, or peek at it.' : ready.length ? <><b>Already right:</b> {ready.length} of {parts.length} parts.</> : 'No part is complete yet.'}
          </p>
          {review.aside && <p className="mk-muted">{review.aside}</p>}
        </>
      )}
      {review.status !== 'long' && (
        <ul className="tp-parts" data-testid="review-parts">
          {parts.map((p) => {
            const state = passed ? 'ready' : p.state
            return (
              <li key={p.key} data-state={state}>
                {state === 'ready' ? <Check size={14} aria-hidden="true" /> : state === 'differs' ? <TriangleAlert size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}
                <span className="tp-part-t"><Words text={p.title} /> <span className="mk-muted">{STATE[state]}</span></span>
                <button type="button" className="mk-link" aria-expanded={peek === p.key} onClick={() => onPeek(peek === p.key ? null : p.key)}>
                  {peek === p.key ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />} {peek === p.key ? 'Close' : 'Peek'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {peeked && (
        <div className="tp-peek" data-testid="review-peek">
          <p className="mk-muted">The sample of this part. It closes when you type: write it from memory.</p>
          <SqlPre code={peeked.sample} />
        </div>
      )}
      {!passed && review.status === 'done' && (
        <>
          {notes.length === 0 ? (
            <p data-testid="review-clean">Nothing differs from the sample that this review can see. Press Check: it has the last word.</p>
          ) : (
            <ol className="tp-notes" data-testid="review-notes">
              {shown.map((n) => {
                const rung = rungs[n.id] ?? 0
                return (
                  <li key={n.id} data-kind={n.kind} data-testid="review-note">
                    <p className="tp-note-h"><b>{placeOf(n)}</b> <span className="tp-kind">{KIND[n.kind]}</span> <span className="mk-muted"><Words text={parts[n.part]?.title ?? ''} /></span></p>
                    {rung >= 1 && <NoteHint key={n.id} note={n} rung={rung} />}
                    {rung < 3 && <button type="button" className="mk-link" onClick={() => onRung(n, rung + 1)}>{NEXT[rung]}</button>}
                  </li>
                )
              })}
            </ol>
          )}
          {notes.length > NOTES_AT_ONCE && <button type="button" className="mk-btn" onClick={onAll} data-testid="review-more">{all ? 'Show only three' : `Show more (${notes.length - NOTES_AT_ONCE})`}</button>}
          {notes.length > 0 && <p className="mk-muted tp-lead">This compares your text with one sample. Another way of writing it can be right too: Check has the last word.</p>}
        </>
      )}
    </section>
  )
}
