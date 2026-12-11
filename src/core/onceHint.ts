// Hints shown once in a browser. Without localStorage (private mode, blocked) they just come back next visit.

export type HintId = 'auto-tsql' | 'text-size' | 'exam-tables' | 'practice-gate'

export const hintKey = (id: HintId) => `stratalab.hint.${id}`

export function hintSeen(id: HintId): boolean {
  try {
    return localStorage.getItem(hintKey(id)) === '1'
  } catch {
    return false
  }
}

export function markHintSeen(id: HintId) {
  try {
    localStorage.setItem(hintKey(id), '1')
  } catch {
    /* shown again next visit */
  }
}
