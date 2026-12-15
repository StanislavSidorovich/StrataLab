// Opens a course study page (`#course=dm[&topic=]`) from a menu: the practice book, pipeline and build pages underneath are closed,
// as for the mock exam, so the page is the only one on screen.
import { courseHash } from '../core/courseLink'
import { useLab } from './store'

export function openCoursePage(course: 'dm', topic?: string | null, gen?: string | null) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = courseHash({ course, topic, gen })
}
