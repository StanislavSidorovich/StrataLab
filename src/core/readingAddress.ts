// Addresses of pages that are only read: nothing on them needs DuckDB until the user goes elsewhere, so the engine's 8 MB waits
// until their text is on screen (src/ui/engineGate.ts). Everything not listed here starts the engine at once.
import { courseFromHash, THEORY_COURSES } from './courseLink'
import { isCoursesHash } from './courses'
import { dbmsShortFromHash } from './dbmsShort'
import { dmClassFromHash } from './dmClass'
import { mockFromHash } from './mockLink'
import { practiceFromHash } from './sqlPractice'

export function isReadingAddress(hash: string): boolean {
  // "Theory in short" of DBMS lives on the exam practice address; any other practice address runs SQL
  if (practiceFromHash(hash)) return dbmsShortFromHash(hash) !== null
  if (isCoursesHash(hash) || mockFromHash(hash)) return true
  const route = courseFromHash(hash)
  if (!route) return false
  if (THEORY_COURSES.includes(route.course)) return true
  // Data Mining has pages that run Python on its tables (the study page, the class page, the project): only its theory waits
  return route.course === 'dm' && route.theory !== undefined && !dmClassFromHash(hash)
}
