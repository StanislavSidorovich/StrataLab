// An Exam sprint's state as a tiny external store, one per course: it survives leaving the screen even when localStorage is blocked.
import { useSyncExternalStore } from 'react'
import { readSprint, sprintKey, writeSprint, type SprintState } from '../core/sprint'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function sprintStore(course: string) {
  const key = sprintKey(course)
  let value = readSprint(storage(), key)
  let saved = writeSprint(storage(), key, value)
  const listeners = new Set<() => void>()
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  }
  return {
    update(change: (s: SprintState) => SprintState) {
      // read again first: another tab may have moved on
      value = change(saved ? readSprint(storage(), key) : value)
      saved = writeSprint(storage(), key, value)
      listeners.forEach((l) => l())
    },
    useSprint: (): SprintState => useSyncExternalStore(subscribe, () => value, () => value),
    saved: () => saved,
  }
}
