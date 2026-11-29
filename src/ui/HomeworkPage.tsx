// Homework test (hidden: no menu links to it). Three addresses, see src/core/homeLink.ts:
//   #home=new&set=basics   the lecturer makes a test (HomeCreate.tsx)
//   #home=K7M2P            a student's test (HomeStudent.tsx)
//   #home=K7M2P&key=<uuid> the lecturer's page: live statistics, common mistakes, scores, CSV, closing (HomeTeacher.tsx)
// The page covers the workbench like the lesson pages; a new fragment in a window that is already open is taken without a reload.
import { useEffect, useState } from 'react'
import { homeFromHash } from '../core/homeLink'
import { TeacherView } from './HomeTeacher'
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
  else if (route.key) body = <TeacherView key={route.code + route.key} code={route.code} secret={route.key} />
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
