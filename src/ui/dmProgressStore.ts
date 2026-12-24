// The course page's progress as a small store: read from localStorage once, kept in memory, written on every change. With no
// localStorage (private mode, blocked) the progress lives in memory until the page closes and nothing throws.
import { useSyncExternalStore } from 'react'
import { DM_LAST_KEY, DM_PROGRESS_KEY, parseLast, parseProgress, recordAnswer, type DmLast, type DmProgress } from '../core/dmProgress'
import { DM_MOCKS_KEY, applyMock, parseMocks, withMock, type MockItems } from '../core/dmMistakes'

function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

let state: DmProgress = parseProgress(load(DM_PROGRESS_KEY))
const subs = new Set<() => void>()

// a refused write (storage full or blocked): what is in memory is ahead of what is saved, so it is not read over it
let unsaved = false

/** The saved progress, read fresh (the menu asks when it opens; another tab may have moved it). */
export function readProgress(): DmProgress {
  const raw = unsaved ? null : load(DM_PROGRESS_KEY)
  if (raw !== null) state = parseProgress(raw)
  return state
}

function commit(next: DmProgress) {
  state = next
  try {
    localStorage.setItem(DM_PROGRESS_KEY, JSON.stringify(state))
    unsaved = false
  } catch {
    unsaved = true /* in memory only */
  }
  subs.forEach((f) => f())
}

// each record starts from what is saved now: a second tab's answers are not written over
export function recordDm(id: string, right: boolean) {
  const was = readProgress()
  const next = recordAnswer(was, id, right)
  if (next !== was) commit(next)
}

let mocks: string[] = []
/** A finished mock exam, once per attempt (`key`): a reload of its result page records nothing again. */
export function recordDmMock(key: string, items: MockItems, retry: boolean) {
  const seen = [...parseMocks(load(DM_MOCKS_KEY)), ...mocks]
  if (seen.includes(key)) return
  mocks = withMock(seen, key)
  try {
    localStorage.setItem(DM_MOCKS_KEY, JSON.stringify(mocks))
  } catch {
    /* in memory only */
  }
  const was = readProgress()
  const next = applyMock(was, items, retry)
  if (next !== was) commit(next)
}

// another tab moved the progress: what is on screen follows
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== DM_PROGRESS_KEY && e.key !== null) return
    unsaved = false
    state = parseProgress(load(DM_PROGRESS_KEY))
    subs.forEach((f) => f())
  })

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
