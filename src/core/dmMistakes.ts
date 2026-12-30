// "My mistakes" of the Data Mining course: the questions marked 'w' (wrong, not put right yet), and how a finished mock exam
// writes into the same marks. Pure TypeScript; tests/dmMistakes.test.ts. The page: src/ui/DmMistakes.tsx.
import { recordAnswer, type DmProgress } from './dmProgress'

/** The address of the screen. */
export const MISTAKES_HASH = '#course=dm&mistakes=1'

/**
 * The questions still wrong, grouped by topic: the topic with most of them first (a tie keeps the course order), inside a
 * topic the bank's order. A saved id the bank no longer has is not listed.
 */
export function mistakeIds(p: DmProgress, topics: readonly { ids: readonly string[] }[]): string[] {
  return topics
    .map((t) => t.ids.filter((id) => p[id] === 'w'))
    .sort((a, b) => b.length - a.length) // stable: ties stay in course order
    .flat()
}

/** One finished mock attempt: how each of its questions went (the states of `scorePaper`). */
export type MockItems = readonly { id: string; state: string }[]

/**
 * The marks after a finished mock. Wrong: 'w', even where the course had it right. Right: the course's own rule (a 'w' becomes
 * 'c', a new question 'r'). Blank, skipped and essays are not answers. A "Retry wrong only" (`retry`) repeats questions the
 * learner has just been told the answers of: it can put one right but never marks one wrong.
 */
export function applyMock(p: DmProgress, items: MockItems, retry = false): DmProgress {
  let next = p
  for (const it of items) {
    if (it.state === 'right') next = recordAnswer(next, it.id, true)
    else if ((it.state === 'wrong' || it.state === 'partial') && !retry && next[it.id] !== 'w') next = { ...next, [it.id]: 'w' }
  }
  return next
}

/** How many recorded attempts are remembered, so that a reloaded result page is not recorded again. */
export const MOCKS_KEPT = 100
export const DM_MOCKS_KEY = 'stratalab.dm-mocks'

export const mockKey = (a: { examId: string; seed: number; startedAt: number }) => `${a.examId}:${a.seed}:${a.startedAt}`

export function parseMocks(raw: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const withMock = (seen: readonly string[], key: string): string[] => [...seen.filter((k) => k !== key), key].slice(-MOCKS_KEPT)
