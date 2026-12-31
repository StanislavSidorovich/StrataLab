// What the short tests of a course keep. The marks of its questions (right, wrong, put right) live in localStorage, one key per
// course, written by the tests and by a finished mock exam; the test in progress lives in sessionStorage, so a reload keeps it.
// Without either storage everything stays in memory until the page closes and nothing throws.
import { useSyncExternalStore } from 'react'
import { parseProgress, recordAnswer, type DmProgress } from '../core/dmProgress'
import { applyMock, parseMocks, withMock, type MockItems } from '../core/dmMistakes'
import { parseRun, type CourseRun, type TheoryCourse } from '../core/courseTest'
import type { ExamBank } from '../core/examBank'

export const progressKey = (course: TheoryCourse) => `stratalab.${course}-progress`
const mocksKey = (course: TheoryCourse) => `stratalab.${course}-mocks`
const runKey = (course: TheoryCourse, test: string) => `stratalab.course-run:${course}:${test}`

function marks(course: TheoryCourse) {
  const key = progressKey(course)
  const load = () => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  let state: DmProgress = parseProgress(load())
  let unsaved = false
  let mocks: string[] = []
  const subs = new Set<() => void>()
  // read fresh: another tab may have moved it
  const read = () => {
    const raw = unsaved ? null : load()
    if (raw !== null) state = parseProgress(raw)
    return state
  }
  const commit = (next: DmProgress) => {
    state = next
    try {
      localStorage.setItem(key, JSON.stringify(next))
      unsaved = false
    } catch {
      unsaved = true
    }
    subs.forEach((f) => f())
  }
  if (typeof window !== 'undefined')
    window.addEventListener('storage', (e) => {
      if (e.key !== key && e.key !== null) return
      unsaved = false
      state = parseProgress(load())
      subs.forEach((f) => f())
    })
  return {
    read,
    record(id: string, right: boolean) {
      const was = read()
      const next = recordAnswer(was, id, right)
      if (next !== was) commit(next)
    },
    /** A finished mock exam of the course's own bank, once per attempt. */
    recordMock(attempt: string, items: MockItems, retry: boolean) {
      let saved: string[] = []
      try {
        saved = parseMocks(localStorage.getItem(mocksKey(course)))
      } catch {
        /* in memory only */
      }
      const seen = [...saved, ...mocks]
      if (seen.includes(attempt)) return
      mocks = withMock(seen, attempt)
      try {
        localStorage.setItem(mocksKey(course), JSON.stringify(mocks))
      } catch {
        /* in memory only */
      }
      const was = read()
      const next = applyMock(was, items, retry)
      if (next !== was) commit(next)
    },
    useMarks: (): DmProgress =>
      useSyncExternalStore(
        (f) => {
          subs.add(f)
          return () => void subs.delete(f)
        },
        () => state,
      ),
  }
}

export const courseMarks: Record<TheoryCourse, ReturnType<typeof marks>> = { bpm: marks('bpm'), dg: marks('dg'), bi: marks('bi') }

const runs = new Map<string, CourseRun>()

export function readRun(course: TheoryCourse, test: string, bank: ExamBank): CourseRun | null {
  const key = runKey(course, test)
  let raw: string | null = null
  const mem = runs.get(key)
  if (mem) raw = JSON.stringify(mem)
  else
    try {
      raw = sessionStorage.getItem(key)
    } catch {
      /* none */
    }
  return parseRun(raw, bank)
}

export function writeRun(course: TheoryCourse, test: string, run: CourseRun) {
  const key = runKey(course, test)
  runs.set(key, run)
  try {
    sessionStorage.setItem(key, JSON.stringify(run))
  } catch {
    /* in memory only */
  }
}

export function dropRun(course: TheoryCourse, test: string) {
  const key = runKey(course, test)
  runs.delete(key)
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* it was in memory */
  }
}
