// The last course page visited, for the "Continue" strip of the Courses page (`#courses`).
import { COURSE_LAST_KEY, placeOfHash } from '../core/courses'

/** Keeps the page on screen as the last course page, when it is one. With no storage nothing is kept. */
export function recordCoursePlace() {
  const place = placeOfHash(location.hash)
  if (!place) return
  try {
    localStorage.setItem(COURSE_LAST_KEY, JSON.stringify({ hash: place.hash }))
  } catch {
    /* not remembered */
  }
}

export function readCourseLast(): string | null {
  try {
    return localStorage.getItem(COURSE_LAST_KEY)
  } catch {
    return null
  }
}
