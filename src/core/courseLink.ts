// The address of a course study page: `#course=dm`, and on a topic `&topic=<topic id>` (`#course=dm&topic=kmeans-01`), and `&q=<n>` for the n-th question of that topic.
// The topic id is a bank topic id of that course (src/data/examBanks/<course>.bank.json). Only `dm` has a page so far.
export interface CourseRoute {
  course: string
  /** null: the list of parts */
  topic: string | null
  /** 1-based question number inside the topic; null: where the learner left off */
  q: number | null
}

export const COURSE_PAGES = ['dm']

export function courseFromHash(hash: string): CourseRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const course = p.get('course')?.toLowerCase() ?? ''
  if (!COURSE_PAGES.includes(course)) return null
  const topic = p.get('topic') ?? ''
  const q = /^[1-9][0-9]{0,2}$/.test(p.get('q') ?? '') ? Number(p.get('q')) : null
  const okTopic = /^[a-z0-9-]{1,40}$/i.test(topic) ? topic : null
  return { course, topic: okTopic, q: okTopic ? q : null }
}

export function courseHash(r: { course: string; topic?: string | null; q?: number | null }): string {
  const p = new URLSearchParams()
  p.set('course', r.course)
  if (r.topic) p.set('topic', r.topic)
  if (r.topic && r.q && r.q > 0) p.set('q', String(Math.floor(r.q)))
  return '#' + p.toString()
}
