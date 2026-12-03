// Homework test (hidden: no menu links to it). Three addresses, see src/core/homeLink.ts:
//   #home=new[&set=joins]  the lecturer makes a test (HomeCreate.tsx)
//   #home=K7M2P            a student's test (HomeStudent.tsx)
//   #home=K7M2P&key=<uuid> the lecturer's page: live statistics, common mistakes, scores, CSV, closing (HomeTeacher.tsx)
// The page covers the workbench like the lesson pages; a new fragment in a window that is already open is taken without a reload.
// The header has a text size (A, A+, A++, on top of Lab's own Aa size) and the light / dark theme (Lab's own theme, the same switch).
import { useEffect, useState, type CSSProperties } from 'react'
import { homeFromHash } from '../core/homeLink'
import { pageZoom, parseSize, SIZE_KEY, SIZE_STEPS, totalZoom, widthClass } from '../core/homeSize'
import { safeStore } from '../core/voteStorage'
import { TeacherView } from './HomeTeacher'
import { CreateTest } from './HomeCreate'
import { StudentTest } from './HomeStudent'
import { toggleTheme, useLab } from './store'
import { useFittedZoom } from './useTextZoom'
import './homework.css'

const base = () => location.origin + location.pathname
const store = safeStore(() => localStorage)

function useWidth(): number {
  const [w, setW] = useState(() => window.innerWidth)
  useEffect(() => {
    const f = () => setW(window.innerWidth)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return w
}

const Sun = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)
const Moon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
)

export function HomeworkPage() {
  const [hash, setHash] = useState(location.hash)
  const theme = useLab((s) => s.theme)
  const [step, setStep] = useState(() => parseSize(store.get(SIZE_KEY)))
  const aa = useFittedZoom() // the root's zoom (App.tsx), lowered in a narrow window
  const screen = useWidth()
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

  // seen at `zoom`; the workbench's root already zooms by Aa, so the page itself adds only `own`
  const zoom = totalZoom(step, aa)
  const own = pageZoom(step, aa)
  const pick = (i: number) => {
    setStep(i)
    store.set(SIZE_KEY, String(i)) // a browser that will not keep it still gets the new size for this visit
  }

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
  else if (route.kind === 'new') body = <CreateTest key={route.set ?? 'new'} setId={route.set} />
  else if (route.key) body = <TeacherView key={route.code + route.key} code={route.code} secret={route.key} />
  else body = <StudentTest key={route.code} code={route.code} />

  return (
    <div className="hw-root" data-testid="homework" data-w={widthClass(screen, zoom)}>
      <div className="hw-zoom" style={{ zoom: own, '--hw-seen': zoom } as CSSProperties} data-zoom={zoom}>
        <header className="hw-top">
          <a href={base()} className="hw-brand">Quaera Lab</a>
          <span className="hw-muted">Homework test</span>
          <span className="hw-tools">
            <span className="hw-sizes" role="group" aria-label="Text size">
              {SIZE_STEPS.map((s, i) => (
                <button key={s.label} type="button" className="hw-tool" aria-pressed={step === i} title={s.title} onClick={() => pick(i)}>{s.label}</button>
              ))}
            </span>
            <button type="button" className="hw-tool hw-theme" data-testid="theme" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'}>
              {theme === 'dark' ? <Sun /> : <Moon />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </span>
        </header>
        {body}
      </div>
    </div>
  )
}
