// `#course=dm[&topic=<id>]`: a course's study page. A small shell in the main bundle; the page, its cards and the bank come in only
// when the address asks for them (the same way as the mock exam, src/ui/MockHost.tsx).
import { lazy, Suspense, useEffect, useState } from 'react'
import { courseFromHash } from '../core/courseLink'
import './mockExam.css'
import './dmCourse.css'

const DmCourse = lazy(() => import('./DmCourse'))

export function CourseHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = courseFromHash(hash)
  if (!route) return null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="course-loading"><p className="mk-wrap">Loading the course…</p></div>}>
      <DmCourse route={route} />
    </Suspense>
  )
}
