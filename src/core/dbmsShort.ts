// "Theory in short" of the DBMS exam prep page: `#practice=exam&theory=<chapter>&tab=<tab>` (`theory=1`: the start).
// The chapters are src/data/dbmsShort/, the moves between them src/core/dmShort.ts (shared with Data Mining).
import { practiceFromHash } from './sqlPractice'

export const DBMS_SHORT_KEY = 'stratalab.dbms-short.v1'

export interface DbmsShortRoute {
  theory: string
  tab?: string
}

/** A value that cannot be an id stays a theory address: the section says that there is no such chapter or tab. */
export function dbmsShortFromHash(hash: string): DbmsShortRoute | null {
  if (practiceFromHash(hash)?.kind !== 'exam') return null
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const theory = p.get('theory')
  if (theory === null) return null
  const word = (v: string) => (/^[a-z0-9-]{1,20}$/.test(v) ? v : 'unknown')
  const tab = p.get('tab')
  return { theory: word(theory), ...(tab ? { tab: word(tab) } : {}) }
}

export function dbmsShortHash(theory: string = '1', tab?: string): string {
  return `#practice=exam&theory=${theory}${tab ? `&tab=${tab}` : ''}`
}
