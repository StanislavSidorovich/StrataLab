// The practice the learner opened last, for the first row of the Practice menu ("Continue: ..."). Which book and which section
// only; the progress itself is each book's own. With no localStorage (private mode, blocked) nothing is remembered and the menu
// has no Continue row.

export type PracticeKindName = 'sql' | 'exam' | 'python' | 'powerbi' | 'dm'

/** How the menu names each practice. */
export const PRACTICE_NAMES: Record<PracticeKindName, string> = {
  sql: 'SQL for Analysis',
  exam: 'Database Development (T-SQL)',
  python: 'Python (Kaiyo Trading)',
  powerbi: 'Power BI (Kaiyo Trading)',
  dm: 'Data Mining',
}

export const PRACTICE_LAST_KEY = 'stratalab.practice-last'

export interface LastPractice {
  kind: PracticeKindName
  /** the section it was left in; null for the overview or a book without sections */
  at: string | null
}

export function readLastPractice(): LastPractice | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PRACTICE_LAST_KEY) ?? 'null')
    if (!v || typeof v !== 'object') return null
    const { kind, at } = v as { kind?: unknown; at?: unknown }
    if (typeof kind !== 'string' || !(kind in PRACTICE_NAMES)) return null
    return { kind: kind as PracticeKindName, at: typeof at === 'string' && at ? at : null }
  } catch {
    return null
  }
}

export function writeLastPractice(kind: PracticeKindName, at: string | null) {
  try {
    localStorage.setItem(PRACTICE_LAST_KEY, JSON.stringify({ kind, at }))
  } catch {
    /* not remembered */
  }
}
