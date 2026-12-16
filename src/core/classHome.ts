// "In class" and "At home" on the exam page, one task per screen: Basic and Core tasks are done in class (the easiest first), Exam+
// tasks at home. The rule, not a list by hand. Only the order of walking and of the numbers changes: a task keeps its number
// (`&t=N`, "Task 1.3"). Pure.
import type { PracticeLevel } from '../data/practiceBook'

const RANK: Record<PracticeLevel, number> = { basic: 0, core: 1, exam: 2 }

export interface ClassHomeOrder {
  /** places of the tasks in the section (0-based), in the order they are walked: in class first, then at home */
  order: number[]
  /** how many of `order` are done in class */
  inClass: number
}

/** A task with no level counts as Core. Tasks of one level keep the section's order. */
export function classHomeOrder(levels: readonly (PracticeLevel | undefined)[]): ClassHomeOrder {
  const rank = levels.map((l) => RANK[l ?? 'core'])
  const order = rank.map((_, i) => i).sort((a, b) => rank[a] - rank[b] || a - b)
  return { order, inClass: rank.filter((r) => r < RANK.exam).length }
}

/** The ids in walking order. */
export function classHomeIds(tasks: readonly { id: string; level?: PracticeLevel }[]): string[] {
  return classHomeOrder(tasks.map((t) => t.level)).order.map((i) => tasks[i].id)
}
