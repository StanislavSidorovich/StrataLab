// Two entrances. A phone that scanned the lesson's QR code (`#vote=K7M2P`) gets only the small vote page: no DuckDB, no datasets, no
// Python, no App. Everything else is the workbench (boot.tsx). The choice is made before either is imported.
import './family/fonts.css'
import './family/tokens.css'
import { dbmsAlias } from './core/courseAlias'
import { isVoteHash } from './core/voting'

// `#course=dbms…` becomes the DBMS theory's own address before the app loads and reads it; this listener is the first, so
// the same holds for a link taken later.
const alias = () => {
  const to = dbmsAlias(location.hash)
  if (to) history.replaceState(history.state, '', location.pathname + location.search + to)
}
alias()
window.addEventListener('hashchange', alias)

if (isVoteHash(location.hash)) void import('./voteBoot')
else void import('./boot')
