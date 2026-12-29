// The read marks of a "Theory in short" section under one localStorage key.
import { useSyncExternalStore } from 'react'
import { markSeen, parseSeen, type ShortSeen } from '../core/dmShort'

export function seenStore(key: string) {
  const read = (): ShortSeen => {
    try {
      return parseSeen(localStorage.getItem(key))
    } catch {
      return {}
    }
  }
  let value = read()
  const listeners = new Set<() => void>()
  return {
    see(chapter: string, tab: string) {
      // what another tab of the browser saved is kept
      const next = markSeen({ ...value, ...read() }, chapter, tab)
      if (JSON.stringify(next) === JSON.stringify(value)) return
      value = next
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        /* no storage: the marks hold until the page closes */
      }
      listeners.forEach((l) => l())
    },
    useSeen: (): ShortSeen =>
      useSyncExternalStore(
        (l) => {
          listeners.add(l)
          return () => void listeners.delete(l)
        },
        () => value,
        () => value,
      ),
  }
}
