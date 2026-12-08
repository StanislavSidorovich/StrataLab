// The class's answer times (src/core/lessonTiming.ts), kept for this browser tab so a reload keeps them. Never sent anywhere.
import { TIMING_KEY, readTiming, type Timing } from '../core/lessonTiming'

let memory: string | null = null // where sessionStorage is not available: kept while the page is open

export function loadTiming(): Timing {
  try {
    return readTiming(sessionStorage.getItem(TIMING_KEY))
  } catch {
    return readTiming(memory)
  }
}

export function keepTiming(change: (t: Timing) => Timing): void {
  const before = loadTiming()
  const next = change(before)
  if (next === before) return
  memory = JSON.stringify(next)
  try {
    sessionStorage.setItem(TIMING_KEY, memory)
  } catch {
    /* kept in memory */
  }
}
