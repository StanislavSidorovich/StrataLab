// The Exam sprint's state as a tiny external store: it survives leaving the screen even when localStorage is blocked.
import { useSyncExternalStore } from 'react'
import { readSprint, writeSprint, type SprintState } from '../core/dmSprint'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

let value = readSprint(storage())
let saved = writeSprint(storage(), value)
const listeners = new Set<() => void>()

export function updateSprint(change: (s: SprintState) => SprintState) {
  // read again first: another tab may have moved on
  value = change(saved ? readSprint(storage()) : value)
  saved = writeSprint(storage(), value)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const useSprint = (): SprintState => useSyncExternalStore(subscribe, () => value, () => value)
export const sprintSaved = () => saved
