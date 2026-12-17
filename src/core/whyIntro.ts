// "Why this topic" card (src/ui/WhyCard.tsx): where a section's fold state is kept. Pure rules, tested in tests/whyCard.test.ts.
// The learner's choice is stored per section ("hidden" or "shown"); with no choice, or with storage that does not work
// (blocked, full, private mode), the card is open, or folded where the page asks for that (the class page).
import type { PracticeSection } from '../data/practiceBook'

/** The key a section's choice is kept under. A part of a long section (7.3) shares its section's card, so its section's key. */
export const whyKey = (s: Pick<PracticeSection, 'id' | 'parent'>) => `why.${s.parent ?? s.id}`

type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'setItem'>

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** true: the learner folded it; false: the learner opened it; null: no choice yet (or storage does not work). */
export function readWhyHidden(key: string, storage: Reader | null = safeStorage()): boolean | null {
  try {
    const v = storage?.getItem(key)
    return v === 'hidden' ? true : v === 'shown' ? false : null
  } catch {
    return null
  }
}

export function writeWhyHidden(key: string, hidden: boolean, storage: Writer | null = safeStorage()): void {
  try {
    storage?.setItem(key, hidden ? 'hidden' : 'shown')
  } catch {
    /* storage blocked or full: the card keeps its state for this visit only */
  }
}

// ------------------------------------------------------------------ time and count on the title line

/** Minutes a task takes by its level: one idea, ideas put together, the obvious answer is wrong. A task with no level counts as Core. */
export const MINUTES_PER_LEVEL = { basic: 3, core: 5, exam: 8 } as const

/** "≈ 25 min · 11 tasks": the sum of the levels, rounded to the nearest 5 (never under 5), and how many tasks there are. */
export function whyEstimate(levels: readonly (string | undefined)[]): { minutes: number; tasks: number } {
  const sum = levels.reduce<number>((s, l) => s + (l && Object.hasOwn(MINUTES_PER_LEVEL, l) ? MINUTES_PER_LEVEL[l as keyof typeof MINUTES_PER_LEVEL] : MINUTES_PER_LEVEL.core), 0)
  return { minutes: levels.length === 0 ? 0 : Math.max(5, Math.round(sum / 5) * 5), tasks: levels.length }
}

/** The line itself, or null for a section with no task. */
export const whyEstimateText = (levels: readonly (string | undefined)[]): string | null => {
  const e = whyEstimate(levels)
  return e.tasks === 0 ? null : `≈ ${e.minutes} min · ${e.tasks} ${e.tasks === 1 ? 'task' : 'tasks'}`
}

// ------------------------------------------------------------------ "Inside" as links, and "I know this"

/**
 * The first task of the part each "Inside" item stands for. A long section is cut into parts (subsectionDefs.ts) and its Inside list
 * has one item per part, in order; any other section (or a list that does not match) has no links: every entry is undefined.
 */
export function insideTargets(inside: readonly string[], parts: readonly { taskIds: readonly string[] }[] | undefined): (string | undefined)[] {
  if (!parts || parts.length !== inside.length) return inside.map(() => undefined)
  return parts.map((p) => p.taskIds[0])
}

/** Where "I know this" sends: both right → the first Exam+ task (the last task when there is none); otherwise task 1. */
export function skipTarget(tasks: readonly { id: string; level?: string }[], bothRight: boolean): string | undefined {
  if (tasks.length === 0) return undefined
  if (!bothRight) return tasks[0].id
  return (tasks.find((t) => t.level === 'exam') ?? tasks[tasks.length - 1]).id
}
