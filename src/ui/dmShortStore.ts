// Which tabs of "Theory in short" have been on screen, kept in this browser (in memory when it does not let the page save).
import { useSyncExternalStore } from 'react'
import { markSeen, parseSeen, SHORT_KEY, type ShortSeen } from '../core/dmShort'

function read(): ShortSeen {
  try {
    return parseSeen(localStorage.getItem(SHORT_KEY))
  } catch {
    return {}
  }
}

let value = read()
const listeners = new Set<() => void>()

export function seeTab(chapter: string, tab: string) {
  // what another tab of the browser saved is kept
  const next = markSeen({ ...value, ...read() }, chapter, tab)
  if (JSON.stringify(next) === JSON.stringify(value)) return
  value = next
  try {
    localStorage.setItem(SHORT_KEY, JSON.stringify(value))
  } catch {
    /* no storage: the marks hold until the page closes */
  }
  listeners.forEach((l) => l())
}

export const useShortSeen = (): ShortSeen =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => value,
    () => value,
  )
