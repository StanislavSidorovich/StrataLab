// The end of a homework test, for the student: the score, the topics to practise and the link that opens the student's own queries
// in Lab. Pure.
import type { HomeQuestion, HomeSet } from '../data/homework/types'
import type { HomeLocal } from './homeLocal'
import { encodeShare } from './shareLink'

export interface HomeScore {
  /** right on the answer that counts, among the scored questions */
  score: number
  total: number
  /** questions with no answer that counts yet (self-checks included) */
  open: HomeQuestion[]
}

export function scoreOf(set: HomeSet, l: HomeLocal): HomeScore {
  const scored = set.questions.filter((q) => q.scored)
  return { score: scored.filter((q) => l.first[q.key] === true).length, total: scored.length, open: set.questions.filter((q) => l.first[q.key] === undefined) }
}

export interface Topic {
  topic: string
  practiceAt: string
}

/** Topics of the questions whose counted answer was wrong, once each, in question order. */
export function topicsToPractise(set: HomeSet, l: HomeLocal): Topic[] {
  const out: Topic[] = []
  for (const q of set.questions) if (l.first[q.key] === false && !out.some((t) => t.topic === q.topic)) out.push({ topic: q.topic, practiceAt: q.practiceAt })
  return out
}

export const practiceHash = (at?: string): string => `#practice=sql${at ? `&at=${at}` : ''}`

/** `#s=…` that opens Lab on the demo shop with the student's own queries in tabs (T-SQL, as typed). null when there are none. */
export async function labQueriesHash(set: HomeSet, l: HomeLocal): Promise<string | null> {
  const tabs = set.questions.flatMap((q, i) => (l.answers[q.key]?.sql.trim() ? [{ title: `${i + 1}. ${q.topic}`, sql: l.answers[q.key].sql, dialect: 'tsql' as const }] : []))
  if (tabs.length === 0) return null
  return '#s=' + (await encodeShare({ datasets: [], demo: true, tabs }))
}
