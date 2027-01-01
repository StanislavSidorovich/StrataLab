// `#courses`: the page with the five courses. A small shell in the main bundle; the page, the chapters and the banks it counts
// come in only when the address asks for them. The shell also keeps the last course page visited, for the "Continue" strip.
import { lazy, Suspense, useEffect, useState } from 'react'
import { isCoursesHash } from '../core/courses'
import { recordCoursePlace } from './courseHashes'
import { useLab } from './store'
import './mockExam.css'

const CoursesPage = lazy(() => import('./CoursesPage'))

export function CoursesHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => {
      setHash(location.hash)
      recordCoursePlace()
    }
    f()
    window.addEventListener('hashchange', f)
    // the practice page changes the address without a hashchange: the DBMS pages are on it
    const stop = useLab.subscribe((s, was) => s.practiceBook !== was.practiceBook && recordCoursePlace())
    return () => {
      window.removeEventListener('hashchange', f)
      stop()
    }
  }, [])
  if (!isCoursesHash(hash)) return null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="courses-loading"><p className="mk-wrap">Loading the courses…</p></div>}>
      <CoursesPage />
    </Suspense>
  )
}
