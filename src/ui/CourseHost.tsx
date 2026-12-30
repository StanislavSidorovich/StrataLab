// `#course=dm[&topic=<id>]`: a course's study page. A small shell in the main bundle; the page, its cards and the bank come in only
// when the address asks for them (the same way as the mock exam, src/ui/MockHost.tsx).
import { lazy, Suspense, useEffect, useState } from 'react'
import { courseFromHash, THEORY_COURSES } from '../core/courseLink'
import { dmClassFromHash } from '../core/dmClass'
import './mockExam.css'
import './dmCourse.css'

const DmCourse = lazy(() => import('./DmCourse'))
const DmClass = lazy(() => import('./DmClass'))
const CourseTheory = lazy(() => import('./CourseTheory'))

export function CourseHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = courseFromHash(hash)
  if (!route) return null
  const classRoute = route.course === 'dm' ? dmClassFromHash(hash) : null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="course-loading"><p className="mk-wrap">Loading the course…</p></div>}>
      {THEORY_COURSES.includes(route.course) ? <CourseTheory route={route} /> : classRoute ? <DmClass route={classRoute} /> : <DmCourse route={route} />}
    </Suspense>
  )
}
