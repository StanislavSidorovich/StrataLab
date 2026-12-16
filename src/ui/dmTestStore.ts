// What a test on the Data Mining page has been answered so far, and the best score of each test. A run lives in memory and in
// sessionStorage (so a reload or a look at a topic keeps it); best scores in localStorage. Without either nothing throws.
import { DM_BESTS_KEY, betterBest, parseTestBests, type DmBest } from '../core/dmTest'

export interface DmRun {
  answers: Record<string, number | boolean>
  index: number
  done: boolean
}

const RUN_KEY = 'stratalab.dm-run:'
const runs = new Map<string, DmRun>()
let bests: Record<string, DmBest> | null = null

export function readRun(key: string): DmRun {
  const mem = runs.get(key)
  if (mem) return mem
  try {
    const v = JSON.parse(sessionStorage.getItem(RUN_KEY + key) ?? 'null') as Partial<DmRun> | null
    if (v && typeof v === 'object' && v.answers && typeof v.answers === 'object') {
      return { answers: v.answers, index: Number.isInteger(v.index) && v.index! >= 0 ? v.index! : 0, done: v.done === true }
    }
  } catch {
    /* a fresh run */
  }
  return { answers: {}, index: 0, done: false }
}

export function writeRun(key: string, run: DmRun) {
  runs.set(key, run)
  try {
    sessionStorage.setItem(RUN_KEY + key, JSON.stringify(run))
  } catch {
    /* in memory only */
  }
}

export function readBests(): Record<string, DmBest> {
  if (bests) return bests
  try {
    bests = parseTestBests(localStorage.getItem(DM_BESTS_KEY))
  } catch {
    bests = {}
  }
  return bests
}

export function recordBest(key: string, score: number, max: number) {
  const was = readBests()
  const next = betterBest(was, key, score, max)
  if (next === was) return
  bests = next
  try {
    localStorage.setItem(DM_BESTS_KEY, JSON.stringify(next))
  } catch {
    /* in memory only */
  }
}
