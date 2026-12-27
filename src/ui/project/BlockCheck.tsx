// Blank: the code is checked block by block, so that mistakes do not pile up. Nothing is run here: each block is compared with the
// sample by the rules of "Review my draft", and a block of another form is never called wrong. Check by the cases has the last word.
import { useState } from 'react'
import { Check, CircleDashed, TriangleAlert } from 'lucide-react'
import type { CodeBlock } from '../../data/triggerProject/types'
import { brokenShape } from '../../core/codeSlips'
import { reviewDraft, type ReviewInput } from '../../core/draftReview'
import { Words } from './Words'

interface Said {
  block: number
  /** the draft it was said of */
  of: string
  state: 'ready' | 'differs' | 'missing' | 'shape'
  notes: string[]
}

export function BlockCheck({ blocks, draft, input }: { blocks: CodeBlock[]; draft: string; input: (draft: string) => ReviewInput }) {
  const [said, setSaid] = useState<Said | null>(null)
  return (
    <div className="tp-blockcheck" data-testid="block-check">
      <p className="mk-muted">Check one block at a time as you write it (compared with the sample, not run):</p>
      <div className="mk-row" role="group" aria-label="Check a block">
        {blocks.map((b, i) => (
          <button key={b.from} type="button" className="mk-btn" data-testid={`check-block-${i + 1}`} aria-pressed={said?.block === i} title={b.question} onClick={() => ask(i)}>{i + 1}</button>
        ))}
      </div>
      {said && (
        <div role="status" className="tp-blocksaid" data-testid="block-said" data-state={said.state}>
          <p>
            {said.state === 'ready' ? <Check size={14} aria-hidden="true" /> : said.state === 'missing' ? <CircleDashed size={14} aria-hidden="true" /> : <TriangleAlert size={14} aria-hidden="true" />}{' '}
            <b>Block {said.block + 1}.</b> <Words text={blocks[said.block].question} />{' '}
            {said.state === 'ready' ? 'It is in your code.' : said.state === 'missing' ? 'Not written yet.' : said.state === 'shape' ? 'First close what is open:' : 'Not the same as the sample yet. Another form can also be right: Check decides.'}
          </p>
          {said.notes.length > 0 && <ul>{said.notes.map((n) => <li key={n}><Words text={n} /></li>)}</ul>}
          {said.of !== draft && <p className="mk-muted">The code has changed since. Press the number again.</p>}
        </div>
      )}
    </div>
  )

  function ask(i: number) {
    const now = draft
    const shape = brokenShape(now)
    if (shape) return setSaid({ block: i, of: now, state: 'shape', notes: [shape.message] })
    const review = reviewDraft(input(now))
    const part = review.parts[i]
    const notes = review.notes.filter((n) => n.part === i).slice(0, 1).map((n) => (n.line !== null ? `Line ${n.line}: ${n.question}` : n.question))
    setSaid({ block: i, of: now, state: part?.state === 'ready' && !notes.length ? 'ready' : part?.state === 'missing' || !part ? 'missing' : 'differs', notes })
  }
}
