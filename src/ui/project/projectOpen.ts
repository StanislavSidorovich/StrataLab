// Opens and closes a trigger project (`#project=kayaks`). Like the other full pages it follows the address alone; what was open
// underneath is closed first, so the page is the only one on screen.
import { projectHash } from '../../core/triggerProject'
import { useLab } from '../store'

export function openTriggerProject(project: string) {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = projectHash(project)
}

/** To the workbench. */
export function closeTriggerProject() {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
