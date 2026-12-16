// Where "Exit lesson" goes from a section test's (or the class test's) class quiz: back to that section of `#practice=exam`, not to
// the lesson plan page. "Run as class quiz" notes it for its pack; a quiz link opened with nothing noted goes to the exam page.
import { CLASS_TEST_PREFIX, SECTION_TEST_PREFIX } from '../core/sectionTest'
import type { PlanItem } from '../core/lesson'

const KEY = 'stratalab.quizReturn.'
const memory = new Map<string, string>() // where sessionStorage is not available

export function rememberQuizReturn(packId: string, hash: string): void {
  memory.set(packId, hash)
  try {
    sessionStorage.setItem(KEY + packId, hash)
  } catch {
    /* kept in memory */
  }
}

/** The address to leave a running plan for when it is a test's class quiz; null for any other plan. */
export function quizReturnFor(items: readonly PlanItem[]): string | null {
  const packs = new Set(items.flatMap((i) => (i.kind === 'p' ? [i.pack] : [])))
  const [id] = packs
  if (packs.size !== 1 || items.some((i) => i.kind !== 'p' && i.kind !== 'r')) return null
  if (!id.startsWith(SECTION_TEST_PREFIX) && !id.startsWith(CLASS_TEST_PREFIX)) return null
  try {
    return sessionStorage.getItem(KEY + id) ?? memory.get(id) ?? '#practice=exam'
  } catch {
    return memory.get(id) ?? '#practice=exam'
  }
}
