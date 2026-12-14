// The address of a course study page: `#course=dm`, and on a topic `&topic=<topic id>` (`#course=dm&topic=kmeans-01`).
// The topic id is a bank topic id of that course (src/data/examBanks/<course>.bank.json). Only `dm` has a page so far.
export interface CourseRoute {
  course: string
  /** null: the list of parts */
  topic: string | null
}

export const COURSE_PAGES = ['dm']

export function courseFromHash(hash: string): CourseRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const course = p.get('course')?.toLowerCase() ?? ''
  if (!COURSE_PAGES.includes(course)) return null
  const topic = p.get('topic') ?? ''
  return { course, topic: /^[a-z0-9-]{1,40}$/i.test(topic) ? topic : null }
}

export function courseHash(r: { course: string; topic?: string | null }): string {
  const p = new URLSearchParams()
  p.set('course', r.course)
  if (r.topic) p.set('topic', r.topic)
  return '#' + p.toString()
}
