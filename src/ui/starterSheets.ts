// Free-practice starter sheets on the workbench (text: src/core/starterSheets.ts, tasks: src/data/starterSheets.ts): opens the
// sheet's T-SQL tab, loading its tables first; a second open focuses the tab already there; Reset puts the original text back.
import { SHEETS, type SheetId } from '../data/starterSheets'
import { sheetText } from '../core/starterSheets'
import { addTab, ensureDemo, leavePracticeForCanvas, useLab } from './store'
import { ensureExam, restoreExam } from './examRun'
import { setActiveText } from './SqlEditor'

const say = (notice: string | null) => useLab.setState({ notice })
const message = (e: unknown) => String(e instanceof Error ? e.message : e).split('\n')[0]

/** One open at a time per sheet: a double click waits for the first instead of starting a second tab. */
const opening = new Map<SheetId, Promise<void>>()

const tabOf = (id: SheetId) => useLab.getState().tabs.find((t) => t.sheet === id)

/**
 * Opens a sheet's tab, or focuses the one already open (whatever the learner has written in it). The tables come first:
 * the library is made as the T-SQL practice page makes it, the demo shop is loaded if it is not there. If they cannot be
 * made the tab still opens, with the reason in the notice.
 */
export function openSheet(id: SheetId): Promise<void> {
  const open = tabOf(id)
  if (open) {
    leavePracticeForCanvas()
    useLab.setState({ activeTab: open.id })
    return Promise.resolve()
  }
  const running = opening.get(id)
  if (running) return running
  const job = (async () => {
    leavePracticeForCanvas()
    const sheet = SHEETS[id]
    say(id === 'library' ? 'Preparing the library tables…' : 'Loading the demo shop…')
    let problem: string | null = null
    try {
      await (id === 'library' ? ensureExam() : ensureDemo())
    } catch (e) {
      problem = `${sheet.title}: the tables could not be made (${message(e)}). The sheet is open anyway.`
    }
    // the same sheet may have been opened by another route while the tables were loading
    const again = tabOf(id)
    if (again) useLab.setState({ activeTab: again.id })
    else {
      const tab = addTab(sheetText(id), sheet.title, 'tsql')
      useLab.setState((s) => ({ tabs: s.tabs.map((t) => (t.id === tab ? { ...t, sheet: id } : t)) }))
    }
    say(problem)
  })().finally(() => opening.delete(id))
  opening.set(id, job)
  return job
}

/** Practice > Reset this sheet: the active tab, if it is a sheet, goes back to the original text (asks first when it differs). */
export function resetSheet() {
  const { tabs, activeTab } = useLab.getState()
  const tab = tabs.find((t) => t.id === activeTab)
  if (!tab?.sheet) return say('The active tab is not a free-practice sheet. Open one from Practice > Free practice on the workbench, then reset it.')
  const original = sheetText(tab.sheet)
  if (tab.sql !== original && !confirm('Put the original text of this sheet back? What you wrote in this tab is lost.')) return
  setActiveText(original)
}

/** Practice > Restore library tables: the library as it was, for the sheet's tasks that change it. */
export async function restoreLibraryTables() {
  say('Restoring the library tables…')
  try {
    await restoreExam()
    say('The library tables are back as they were (procedures, functions and triggers you made are dropped too).')
  } catch (e) {
    say(`The library could not be restored: ${message(e)}`)
  }
}
