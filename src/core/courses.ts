// The five exam courses and the addresses of their pages: the Courses page (`#courses`, src/ui/CoursesPage.tsx), the Courses menu,
// the course switcher of the headers, and the last course page visited (the "Continue" strip). Pure; tests/courses.test.ts.
export { dbmsAlias } from './courseAlias'
import { courseFromHash } from './courseLink'
import { dbmsShortFromHash } from './dbmsShort'
import { dmClassFromHash } from './dmClass'
import { isRead, type ShortChapter, type ShortSeen } from './dmShort'
import { mockFromHash } from './mockLink'
import { inlineTestFromHash, inlineTestHash, isClassExam, sectionOfExam } from './sectionTest'
import { classFromHash } from './classLesson'
import { practiceFromHash } from './sqlPractice'

export type CourseId = 'dbms' | 'dm' | 'bpm' | 'dg' | 'bi'

export const COURSE_IDS: readonly CourseId[] = ['dbms', 'dm', 'bpm', 'dg', 'bi']

export const COURSE_NAMES: Record<CourseId, { short: string; name: string }> = {
  dbms: { short: 'DBMS', name: 'Database Management Systems' },
  dm: { short: 'DM', name: 'Data Mining' },
  bpm: { short: 'BPM', name: 'Business Process Management' },
  dg: { short: 'DG', name: 'Data Governance' },
  bi: { short: 'BI', name: 'Business Intelligence' },
}

export const isCourseId = (v: string): v is CourseId => (COURSE_IDS as readonly string[]).includes(v)

export const COURSES_HASH = '#courses'
export const isCoursesHash = (hash: string): boolean => /^#courses(?:&|$)/i.test(hash)

/** The kinds of page every course has, so the switcher can keep the kind. */
export type PageKind = 'theory' | 'tests' | 'mock'

export function theoryHash(course: CourseId): string {
  return course === 'dbms' ? '#practice=exam&theory=1' : `#course=${course}&theory=1`
}

/** The tests of a course. DBMS has no list of tests: `section` is the section whose test opens (the first one without a score). */
export function testsHash(course: CourseId, section = 'select-null'): string {
  if (course === 'dbms') return inlineTestHash(section)
  return course === 'dm' ? '#course=dm&test=pick' : `#course=${course}&tests=1`
}

export const mockExamHash = (course: CourseId): string => `#mock=${course}`

export function pageHash(course: CourseId, kind: PageKind): string {
  return kind === 'mock' ? mockExamHash(course) : kind === 'tests' ? testsHash(course) : theoryHash(course)
}

// ------------------------------------------------------------------ the last course page visited

export const COURSE_LAST_KEY = 'stratalab.course-last.v1'

export interface CoursePlace {
  course: CourseId
  kind: PageKind | 'practice' | 'study' | 'project' | 'build'
  /** theory: the page's chapter id, `1` for the start */
  chapter?: string
  /** the study page of Data Mining: its topic id */
  topic?: string
  /** the address to go back to */
  hash: string
}

/** What course page an address is, or null: not a course page (or a class page, which belongs to a lesson). */
export function placeOfHash(hash: string): CoursePlace | null {
  const mock = mockFromHash(hash)
  if (mock) {
    if (!isCourseId(mock.course) || isClassExam(mock.exam)) return null
    // a section test opened from the practice page is a test, not the mock exam
    if (sectionOfExam(mock.exam)) return { course: mock.course, kind: 'tests', hash }
    // an attempt is not a place: "Continue" opens the start page, which offers to go on with it
    return { course: mock.course, kind: 'mock', hash: mockExamHash(mock.course) }
  }
  if (practiceFromHash(hash)?.kind === 'exam') {
    if (classFromHash(hash)) return null
    const short = dbmsShortFromHash(hash)
    if (short) return { course: 'dbms', kind: 'theory', chapter: short.theory, hash }
    return { course: 'dbms', kind: inlineTestFromHash(hash) ? 'tests' : 'practice', hash }
  }
  const r = courseFromHash(hash)
  if (!r || !isCourseId(r.course) || (r.course === 'dm' && dmClassFromHash(hash))) return null
  const course = r.course
  if (r.theory) return { course, kind: 'theory', chapter: r.theory, hash }
  if (r.tests || r.test || r.mistakes) return { course, kind: 'tests', hash }
  if (r.build) return { course, kind: 'build', hash }
  if (r.project || r.projectHome) return { course, kind: 'project', hash }
  return { course, kind: 'study', ...(r.topic ? { topic: r.topic } : {}), hash }
}

/** The stored place, read back through the same rules: anything unreadable, or no longer a course page, is no place. */
export function parseCourseLast(raw: string | null | undefined): CoursePlace | null {
  try {
    const v: unknown = JSON.parse(raw ?? '')
    const hash = v && typeof v === 'object' ? (v as { hash?: unknown }).hash : null
    return typeof hash === 'string' && hash.length < 300 ? placeOfHash(hash) : null
  } catch {
    return null
  }
}

/** "Continue: Data Governance, chapter 3" and where it goes. A chapter or topic the course no longer has is left out. */
export function continueOf(place: CoursePlace, chapters: readonly ShortChapter[], topics: readonly { id: string; title: string }[] = []): { label: string; href: string } {
  const { name } = COURSE_NAMES[place.course]
  const said = (what: string, href = place.hash) => ({ label: `Continue: ${name}, ${what}`, href })
  switch (place.kind) {
    case 'theory': {
      const i = place.chapter === '1' ? 0 : chapters.findIndex((c) => c.id === place.chapter)
      const c = chapters[i]
      if (!c) return said('theory', theoryHash(place.course))
      return said(c.single ? c.title : `chapter ${c.num ?? i + 1}`)
    }
    case 'study': {
      const t = topics.find((x) => x.id === place.topic)
      if (place.topic && !t) return said('study cards', `#course=${place.course}`)
      return said(t ? t.title.replace(/\$/g, '') : 'study cards')
    }
    case 'tests':
      return said('tests')
    case 'mock':
      return said('mock exam')
    case 'practice': {
      // the section the practice page was left in, when the caller knows it
      const t = topics.find((x) => x.id === place.topic)
      return said(t ? `SQL practice: ${t.title}` : 'SQL practice', t ? `#practice=exam&at=${t.id}` : place.hash)
    }
    case 'project':
      return said('Whole project')
    case 'build':
      return said('Build the pipeline')
  }
}

// ------------------------------------------------------------------ progress: chapters read

/**
 * The one measure on every card: chapters of "Theory in short" read, out of all. A chapter is read when every tab of every part
 * of it has been on screen (BPM 3a and 3b are one chapter); the "Exam sprint" page is not a chapter.
 */
export function chaptersRead(chapters: readonly ShortChapter[], seen: ShortSeen): { read: number; total: number } {
  const parts = new Map<string, boolean>()
  chapters.forEach((c, i) => {
    if (c.single) return
    const key = c.num === undefined ? `#${i}` : String(parseInt(String(c.num), 10))
    parts.set(key, (parts.get(key) ?? true) && isRead(seen, c))
  })
  return { read: [...parts.values()].filter(Boolean).length, total: parts.size }
}

export function progressWords({ read, total }: { read: number; total: number }): string {
  if (!read) return 'No chapter read yet'
  return read >= total ? `All ${total} chapters read` : `${read} of ${total} chapters read`
}
