// Homework test (hidden: no menu links to it). Three addresses, see src/core/homeLink.ts:
//   #home=new&set=basics   the lecturer makes a test (HomeCreate.tsx)
//   #home=K7M2P            a student's test (HomeStudent.tsx)
//   #home=K7M2P&key=<uuid> the lecturer's page: a placeholder until part 2 (live statistics, common mistakes, scores, CSV, closing)
// The page covers the workbench like the lesson pages; a new fragment in a window that is already open is taken without a reload.
import { useEffect, useState } from 'react'
import { homeFromHash, homeUrl } from '../core/homeLink'
import { CopyButton } from './HomeParts'
import { CreateTest } from './HomeCreate'
import { StudentTest } from './HomeStudent'
import { useLab } from './store'
import './homework.css'

const base = () => location.origin + location.pathname

export function HomeworkPage() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const route = homeFromHash(hash)
  const open = !!route
  // the first-visit welcome never covers a homework link (it is not marked as seen)
  useEffect(() => {
    if (open) useLab.setState({ welcomeOpen: false })
  }, [open])
  if (!route) return null

  let body
  if (route.kind === 'bad')
    body = (
      <div className="hw-narrow">
        <div className="hw-card">
          <h1>This link does not look right</h1>
          <p>The test code or key in the address is damaged, maybe cut off when the link was copied. Ask for the link again, or copy it whole.</p>
          <p><a className="hw-link" href={base()}>Open Quaera Lab</a></p>
        </div>
      </div>
    )
  else if (route.kind === 'new') body = <CreateTest key={route.set ?? 'basics'} setId={route.set} />
  else if (route.key)
    body = (
      <div className="hw-narrow">
        <div className="hw-card">
          <span className="hw-tag">Lecturer</span>
          <h1 style={{ marginTop: 8 }}>Teacher view: coming next</h1>
          <p>The statistics page (live counts, common mistakes, score distribution, CSV, closing the test) is the next piece of work. Your key is valid and already works with the server; nothing is lost.</p>
          <p>Students' link:</p>
          <div className="hw-links"><div><code>{homeUrl(base(), route.code)}</code><div className="hw-row"><CopyButton text={homeUrl(base(), route.code)} label="Copy students' link" /></div></div></div>
        </div>
      </div>
    )
  else body = <StudentTest key={route.code} code={route.code} />

  return (
    <div className="hw-root" data-testid="homework">
      <header className="hw-top">
        <a href={base()} className="hw-brand">Quaera Lab</a>
        <span className="hw-muted">Homework test</span>
      </header>
      {body}
    </div>
  )
}
