// The answer key of a new test: made in the lecturer's browser from a set's definition. choice: the right letter; tap / type: the
// accepted spellings of each gap; write: the hash of the reference query's normalised result (the browser runs the query: `hashOf`).
import type { HomeSet, WriteQuestion } from '../data/homework/types'
import type { HomeKey } from './homeApi'

export const LETTERS = ['A', 'B', 'C', 'D'] as const

export async function buildAnswerKey(set: HomeSet, hashOf: (q: WriteQuestion) => Promise<string>): Promise<{ key: Record<string, HomeKey>; scored: string[] }> {
  const key: Record<string, HomeKey> = {}
  for (const q of set.questions) {
    if (q.kind === 'choice') key[q.key] = { kind: 'choice', right: LETTERS[q.right] }
    else if (q.kind === 'write') key[q.key] = { kind: 'write', hash: await hashOf(q) }
    else key[q.key] = { kind: q.kind, accept: q.accept.map((g) => [...g]) }
  }
  return { key, scored: set.questions.filter((q) => q.scored).map((q) => q.key) }
}
