// Opening and closing the "Checked against SQL Server 2025" page (`#sqlserver=check`). Opened from a page of the workbench it
// remembers where it came from, and closing goes back there (the browser's Back does the same); opened by its address, closing
// leaves to the workbench.
import { SQLSERVER_HASH } from '../core/sqlserverLink'

const FROM = 'sqlserverFrom'

export function openSqlServerCheck() {
  history.pushState({ [FROM]: true }, '', location.pathname + location.search + SQLSERVER_HASH)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function closeSqlServerCheck() {
  if (history.state?.[FROM]) {
    history.back() // the entry before is the page it was opened from; its address brings that page back
    return
  }
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
