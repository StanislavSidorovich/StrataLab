// Hints are not piled up: one is on screen, the newest, and the arrows go back to an earlier one. Looking back changes nothing
// about what was opened.
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Which of `count` opened pages is on screen: the newest one, until the reader goes back. Opening one more shows that one. */
export function usePage(count: number): [number, (to: number) => void] {
  const [kept, setKept] = useState<{ count: number; at: number } | null>(null)
  return [kept?.count === count ? kept.at : count - 1, (at) => setKept({ count, at })]
}

/** "Hint 1 of 2", "Hint 2 of 2", "Answer". */
export const hintName = (i: number, hints: number) => (i < hints ? `Hint ${i + 1} of ${hints}` : 'Answer')

export function Pager({ at, count, name, onAt }: { at: number; count: number; name: string; onAt: (to: number) => void }) {
  return (
    <span className="tp-pager">
      {count > 1 && <button type="button" aria-label="Previous hint" title="Previous hint" disabled={at === 0} onClick={() => onAt(at - 1)}><ChevronLeft size={13} aria-hidden="true" /></button>}
      <span className="tp-pager-name">{name}</span>
      {count > 1 && <button type="button" aria-label="Next hint" title="Next hint" disabled={at === count - 1} onClick={() => onAt(at + 1)}><ChevronRight size={13} aria-hidden="true" /></button>}
    </span>
  )
}
