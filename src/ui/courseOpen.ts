// Opens a course study page (`#course=dm[&topic=]`) from a menu: the practice book, pipeline and build pages underneath are closed,
// as for the mock exam, so the page is the only one on screen.
import { courseHash } from '../core/courseLink'
import { useLab } from './store'

export function openCoursePage(course: 'dm', topic?: string | null, gen?: string | null) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = courseHash({ course, topic, gen })
}

/** "Theory in short" of BPM, Data Governance or Business Intelligence (`#course=bpm&theory=1`). */
export function openCourseTheory(course: 'bpm' | 'dg' | 'bi') {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = courseHash({ course, theory: '1' })
}

/** The Whole project path on its own page (`#project=dm`). Setting the address it already has adds no history entry. */
export function openProjectPage(course: 'dm') {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = courseHash({ course, projectHome: true })
}

/** Goes to a page of a course, or to the Courses page, from wherever the learner is: what is open underneath is closed. */
export function goToCoursePage(hash: string) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null, practiceReturn: null, examClass: false })
  location.hash = hash
}
