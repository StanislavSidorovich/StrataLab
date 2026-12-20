// "Theory only" on the Data Mining topic page: the tasks column is hidden on every topic (reading before a class, a phone).
// Remembered in this browser; default off. A blocked or full storage never throws: the choice then lives in memory until the page closes.
export const THEORY_ONLY_KEY = 'stratalab.dm-theory-only.v1'

type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'setItem' | 'removeItem'>

/** Only the exact saved "1" turns it on: anything else (nothing, junk, a throwing storage) is off. */
export function readTheoryOnly(storage: Reader | null): boolean {
  try {
    return storage?.getItem(THEORY_ONLY_KEY) === '1'
  } catch {
    return false
  }
}

/** True when it was saved; false when the storage refused (the caller keeps the choice in memory). */
export function writeTheoryOnly(storage: Writer | null, on: boolean): boolean {
  try {
    if (!storage) return false
    if (on) storage.setItem(THEORY_ONLY_KEY, '1')
    else storage.removeItem(THEORY_ONLY_KEY)
    return true
  } catch {
    return false
  }
}
