// The "Theory only" switch as a tiny external store (read by the topic page and its header button).
import { useSyncExternalStore } from 'react'
import { readTheoryOnly, writeTheoryOnly } from '../core/dmTheoryOnly'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

let value = readTheoryOnly(storage())
const listeners = new Set<() => void>()

export function setTheoryOnly(on: boolean) {
  value = on
  writeTheoryOnly(storage(), on)
  listeners.forEach((l) => l())
}

export const useTheoryOnly = (): boolean =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => value,
    () => false,
  )
