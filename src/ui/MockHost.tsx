// `#mock=<course>`: the mock exam page. A small shell in the main bundle; the page, the bank and its checker's rules come
// in only when the address asks for them (a bank of a few hundred questions is a few hundred KB).
import { lazy, Suspense, useEffect, useState } from 'react'
import { mockFromHash } from '../core/mockLink'
import './mockExam.css'

const MockExam = lazy(() => import('./MockExam'))

export function MockHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = mockFromHash(hash)
  if (!route) return null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="mock-loading"><p className="mk-wrap">Loading the mock exam…</p></div>}>
      <MockExam route={route} />
    </Suspense>
  )
}
