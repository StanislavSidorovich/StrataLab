// "I know this" on the Why card: two questions from the section's own test (src/core/sectionTest.ts), nothing new to write and
// nothing stored. Pure: the card loads the bank and passes it in.
import { drawPaper, type BankTable, type ExamBank } from './examBank'
import { sectionTest } from './sectionTest'

export interface QuickOption {
  text: string
  code: boolean
  right: boolean
  why: string
}
export interface QuickQuestion {
  id: string
  stem: string
  code?: string
  table?: BankTable
  /** in the order shown (the seed shuffles them) */
  options: QuickOption[]
}

/**
 * `n` pick-one questions of a section's test, from different topics where it can. Null when the section has no test, or the banks
 * hold fewer than `n` such questions: the card then says so instead of asking.
 */
export function quickCheck(bank: ExamBank, sectionId: string, seed = 1, n = 2): QuickQuestion[] | null {
  const { exam } = sectionTest(bank, sectionId)
  if (!exam) return null
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  const paper = drawPaper(bank, exam, seed)
  const pool = paper.items.flatMap((item) => {
    const q = byId.get(item.id)
    return q && q.kind === 'mcq' && q.options?.some((o) => o.right) ? [{ q, item }] : []
  })
  const picked: typeof pool = []
  for (const p of pool) if (picked.length < n && !picked.some((x) => x.q.topic === p.q.topic)) picked.push(p)
  for (const p of pool) if (picked.length < n && !picked.includes(p)) picked.push(p)
  if (picked.length < n) return null
  return picked.map(({ q, item }) => ({
    id: q.id,
    stem: q.stem,
    ...(q.code ? { code: q.code } : {}),
    ...(q.table ? { table: q.table } : {}),
    options: item.order.map((i) => ({ text: q.options![i].text, code: q.options![i].code === true, right: q.options![i].right === true, why: q.options![i].why })),
  }))
}

/** Both answered right (an unanswered question is wrong). */
export const bothRight = (qs: readonly QuickQuestion[], picks: readonly (number | undefined)[]): boolean => qs.length > 0 && qs.every((q, i) => picks[i] !== undefined && q.options[picks[i]!]?.right === true)
