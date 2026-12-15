// Progress on the Data Mining course page, per question: how the FIRST try went, and whether it was put right later.
// 'r' right at once, 'w' wrong and not put right yet, 'c' wrong first, right on a later try. A question is "answered
// correctly" for r and c. Pure TypeScript; tests/dmProgress.test.ts. The page keeps it in localStorage (src/ui/dmProgressStore.ts).

export type DmMark = 'r' | 'w' | 'c'
export type DmProgress = Record<string, DmMark>

export const DM_PROGRESS_KEY = 'stratalab.dm-progress'
export const DM_LAST_KEY = 'stratalab.dm-last'

export const isRight = (m: DmMark | undefined) => m === 'r' || m === 'c'

/** What was saved, defensively: anything that is not an object of known marks is dropped. */
export function parseProgress(raw: string | null | undefined): DmProgress {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: DmProgress = {}
    for (const [k, m] of Object.entries(v as Record<string, unknown>)) if (m === 'r' || m === 'w' || m === 'c') out[k] = m
    return out
  } catch {
    return {}
  }
}

/**
 * One checked answer. The first try is kept as it was: right stays 'r' whatever follows; a wrong first try is 'w' until a
 * later right one makes it 'c'. Returns the same object when nothing changes (a repeated Check does not count twice).
 */
export function recordAnswer(p: DmProgress, id: string, right: boolean): DmProgress {
  const was = p[id]
  const next: DmMark = !was ? (right ? 'r' : 'w') : was === 'w' && right ? 'c' : was
  return next === was ? p : { ...p, [id]: next }
}

/** Ids of the questions answered correctly. */
export const solvedIds = (p: DmProgress): string[] => Object.keys(p).filter((k) => isRight(p[k]))

export interface DmLast {
  /** the topic left last; null: the overview */
  topic: string | null
  title: string
  /** that topic's question ids, so the menu can say "3/5" without loading the bank */
  ids: string[]
}

export function parseLast(raw: string | null | undefined): DmLast | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<DmLast> | null
    if (!v || typeof v !== 'object') return null
    const topic = typeof v.topic === 'string' && /^[a-z0-9-]{1,40}$/i.test(v.topic) ? v.topic : null
    const ids = Array.isArray(v.ids) ? v.ids.filter((x): x is string => typeof x === 'string') : []
    return { topic, title: typeof v.title === 'string' ? v.title : '', ids }
  } catch {
    return null
  }
}

/** The line in the Practice menu: "Data Mining · K-means 2/5", or just the course when it was left on All topics. */
export function lastLabel(name: string, last: DmLast | null, p: DmProgress): string {
  if (!last?.topic || !last.title) return name
  const done = last.ids.filter((id) => isRight(p[id])).length
  return `${name} · ${last.title}${last.ids.length ? ` ${done}/${last.ids.length}` : ''}`
}

/** The question a topic opens on: the first not answered correctly, else the first (0-based); null for a topic without questions. */
export function startIndex(ids: readonly string[], p: DmProgress): number | null {
  if (!ids.length) return null
  const i = ids.findIndex((id) => !isRight(p[id]))
  return i < 0 ? 0 : i
}
