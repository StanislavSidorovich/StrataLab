// Where "Exit lesson" goes: the address this tab showed just before a lesson address opened (the exam page `#practice=exam`, a
// practice page, a dataset), kept for this tab in sessionStorage so a reload in the middle of the lesson keeps it. None known: the workbench.
import { lessonFromHash } from '../core/lesson'

const KEY = 'stratalab.lessonFrom'

const store = (): Storage | null => {
  try {
    return sessionStorage
  } catch {
    return null
  }
}

/** Called on every hash change: entering a lesson from a non-lesson address remembers that address. */
export function noteHashChange(oldHash: string, newHash: string): void {
  if (!lessonFromHash(newHash) || lessonFromHash(oldHash)) return
  try {
    store()?.setItem(KEY, oldHash)
  } catch {
    /* storage unavailable: Exit goes to the workbench */
  }
}

/** The hash to return to ('' = the workbench) and forget it. */
export function takeLessonOrigin(): string {
  try {
    const s = store()
    const h = s?.getItem(KEY) ?? ''
    s?.removeItem(KEY)
    return h && !lessonFromHash(h) ? h : ''
  } catch {
    return ''
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', (e) => {
    const hashOf = (u: string) => {
      const i = u.indexOf('#')
      return i < 0 ? '' : u.slice(i)
    }
    noteHashChange(hashOf(e.oldURL), hashOf(e.newURL))
  })
}
