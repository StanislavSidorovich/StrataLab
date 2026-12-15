// `#sqlserver=check`: the "Checked against SQL Server 2025" page. A small shell in the main bundle; the page comes in only when
// the address asks for it (the same way as the mock exam, src/ui/MockHost.tsx).
import { lazy, Suspense, useEffect, useState } from 'react'
import { sqlserverFromHash } from '../core/sqlserverLink'
import './mockExam.css'

const SqlServerCheck = lazy(() => import('./SqlServerCheck'))

export function SqlServerHost() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  if (!sqlserverFromHash(hash)) return null
  return (
    <Suspense fallback={<div className="mk-root" data-testid="sqlserver-loading"><p className="mk-wrap">Loading…</p></div>}>
      <SqlServerCheck />
    </Suspense>
  )
}
