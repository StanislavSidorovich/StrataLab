// The course page's progress as a small store: read from localStorage once, kept in memory, written on every change. With no
// localStorage (private mode, blocked) the progress lives in memory until the page closes and nothing throws.
import { useSyncExternalStore } from 'react'
import { DM_LAST_KEY, DM_PROGRESS_KEY, parseLast, parseProgress, recordAnswer, type DmLast, type DmProgress } from '../core/dmProgress'

function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

let state: DmProgress = parseProgress(load(DM_PROGRESS_KEY))
const subs = new Set<() => void>()

/** The saved progress, read fresh (the menu asks when it opens; another tab may have moved it). */
export function readProgress(): DmProgress {
  const raw = load(DM_PROGRESS_KEY)
  if (raw !== null) state = parseProgress(raw)
  return state
}

export function recordDm(id: string, right: boolean) {
  const next = recordAnswer(state, id, right)
  if (next === state) return
  state = next
  try {
    localStorage.setItem(DM_PROGRESS_KEY, JSON.stringify(state))
  } catch {
    /* in memory only */
  }
  subs.forEach((f) => f())
}

export function useDmProgress(): DmProgress {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => void subs.delete(f)
    },
    () => state,
  )
}

export const readLast = (): DmLast | null => parseLast(load(DM_LAST_KEY))
export function writeLast(last: DmLast) {
  try {
    localStorage.setItem(DM_LAST_KEY, JSON.stringify(last))
  } catch {
    /* not remembered */
  }
}
