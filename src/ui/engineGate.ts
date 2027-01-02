// On a page that is only read (src/core/readingAddress.ts) the engine and the offline copy of the site wait until the page's own
// text is on screen: on a slow link their megabytes would compete with it. Anything that needs the engine before that starts it
// at once: another address, or a call to getEngine (F5, a dropped file). Everywhere else nothing waits.
import { useEffect } from 'react'
import { isReadingAddress } from '../core/readingAddress'
import { holdsDatabase, onEngineWanted } from '../db/engine'
import { useLab } from './store'

/** A page that never says it is shown (its chunk did not load) still gets an engine and an offline copy. */
const LATEST_MS = 90_000

let shown: (() => void) | null = null

export function startWhenRead(start: () => void) {
  // a tab that had the saved database takes it back at once, before other tabs do (src/core/dbLock.ts)
  if (!isReadingAddress(location.hash) || holdsDatabase()) return start()
  let done = false
  const go = () => {
    if (done) return
    done = true
    shown = null
    clearTimeout(timer)
    window.removeEventListener('hashchange', left)
    window.removeEventListener('popstate', left)
    stop()
    onEngineWanted(null)
    start()
  }
  const left = () => {
    if (!isReadingAddress(location.hash)) go()
  }
  const timer = setTimeout(go, LATEST_MS)
  window.addEventListener('hashchange', left)
  window.addEventListener('popstate', left)
  // some ways out change the address without either event, and then the store
  const stop = useLab.subscribe(left)
  onEngineWanted(go)
  // a moment for the browser to paint what has just been rendered
  shown = () => setTimeout(go, 50)
}

/** A reading page calls this; `ready`: its text is on screen. */
export function usePageShown(ready = true) {
  useEffect(() => {
    if (ready) shown?.()
  }, [ready])
}
