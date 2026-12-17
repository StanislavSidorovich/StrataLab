// "Why this topic" card (src/ui/WhyCard.tsx): where a section's fold state is kept. Pure rules, tested in tests/whyCard.test.ts.
// The learner's choice is stored per section ("hidden" or "shown"); with no choice, or with storage that does not work
// (blocked, full, private mode), the card is open, or folded where the page asks for that (the class page).
import type { PracticeSection } from '../data/practiceBook'

/** The key a section's choice is kept under. A part of a long section (7.3) shares its section's card, so its section's key. */
export const whyKey = (s: Pick<PracticeSection, 'id' | 'parent'>) => `why.${s.parent ?? s.id}`

type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'setItem'>

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** true: the learner folded it; false: the learner opened it; null: no choice yet (or storage does not work). */
export function readWhyHidden(key: string, storage: Reader | null = safeStorage()): boolean | null {
  try {
    const v = storage?.getItem(key)
    return v === 'hidden' ? true : v === 'shown' ? false : null
  } catch {
    return null
  }
}

export function writeWhyHidden(key: string, hidden: boolean, storage: Writer | null = safeStorage()): void {
  try {
    storage?.setItem(key, hidden ? 'hidden' : 'shown')
  } catch {
    /* storage blocked or full: the card keeps its state for this visit only */
  }
}
