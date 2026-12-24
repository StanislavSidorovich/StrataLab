// `#project=kayaks[&step=<id>]`: a trigger project. A small shell in the main bundle; the page comes in only when the address asks
// for it (the same way as the mock exam, src/ui/MockHost.tsx).
import { lazy, Suspense, useEffect, useState } from 'react'
import { projectFromHash } from '../../core/triggerProject'
import '../mockExam.css'

const ProjectPage = lazy(() => import('./ProjectPage'))

export function ProjectHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = projectFromHash(hash)
  if (!route) return null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="project-loading"><p className="mk-wrap">Loading the project…</p></div>}>
      <ProjectPage project={route.project} step={route.step} />
    </Suspense>
  )
}
