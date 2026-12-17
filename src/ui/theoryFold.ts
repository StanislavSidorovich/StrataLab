// "Hide theory" on the exam practice page (one task per screen): the left column folds into a rail. One localStorage key for the page;
// when storage is unavailable the theory stays open (the choice then lives only until the page is closed).
import { useSyncExternalStore } from 'react'

export const THEORY_HIDDEN_KEY = 'lab.practice.theoryHidden'

let hidden = false
try {
  hidden = localStorage.getItem(THEORY_HIDDEN_KEY) === '1'
} catch {
  hidden = false
}
const listeners = new Set<() => void>()

export function setTheoryHidden(v: boolean) {
  hidden = v
  try {
    localStorage.setItem(THEORY_HIDDEN_KEY, v ? '1' : '0')
  } catch {
    /* storage unavailable: kept in memory only */
  }
  listeners.forEach((l) => l())
}

export function useTheoryHidden(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => hidden,
  )
}
