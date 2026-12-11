// "One by one" on the practice pages: one task of a section per screen, with the note it needs. The rules of what a
// step holds, where a section opens, and when to suggest staying a little longer. The page is src/ui/PracticeBook.tsx.
import type { PracticeProgress, SectionTasks } from './sqlPractice'

export interface PracticeStep {
  /** the task's place in the section's blocks */
  task: number
  /** the blocks to read before it (notes, examples): the ones since the task before, or, with none, that task's own */
  theory: number[]
}

/** A section's blocks as steps, one per task. Anything after the last task goes with it. */
export function stepsOf(blocks: readonly { kind: string }[]): PracticeStep[] {
  const steps: PracticeStep[] = []
  let fresh: number[] = []
  blocks.forEach((b, i) => {
    if (b.kind !== 'task') return void fresh.push(i)
    steps.push({ task: i, theory: fresh.length ? fresh : (steps[steps.length - 1]?.theory ?? []) })
    fresh = []
  })
  const last = steps[steps.length - 1]
  if (last && fresh.length) last.theory = [...last.theory, ...fresh]
  return steps
}

/** The task a section opens on: the one left earlier in this visit, else the first not solved, else the first. */
export function startTask(taskIds: readonly string[], solved: readonly string[], left?: string): string | null {
  if (left && taskIds.includes(left)) return left
  return taskIds.find((t) => !solved.includes(t)) ?? taskIds[0] ?? null
}

export const solvedIn = (taskIds: readonly string[], solved: readonly string[]) => taskIds.filter((t) => solved.includes(t)).length

/** Tasks to solve in a section before leaving it goes without a word. */
export const LOCK_IN = 2

/**
 * Whether to suggest staying: going from one section to another with fewer than two solved here (all, if it has fewer).
 * Never for a section marked known, towards a section with nothing to solve, or back to one already started.
 */
export function suggestsStaying(from: SectionTasks, to: SectionTasks, p: PracticeProgress): boolean {
  if (from.id === to.id || !to.taskIds.length || p.known.includes(from.id)) return false
  if (solvedIn(from.taskIds, p.solved) >= Math.min(LOCK_IN, from.taskIds.length)) return false
  const started = p.known.includes(to.id) || to.taskIds.some((t) => p.solved.includes(t) || p.drafts[t] !== undefined || p.failedAt[t] !== undefined || p.peeked.includes(t) || !!p.hints[t])
  return !started
}

export type PracticeMode = 'step' | 'list'

const modeKey = (kind: string) => `stratalab.practice-view.${kind}`

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* holds until the page closes */
  }
}

/** How a section is shown until the learner chooses: one by one on the SQL Server book, the list on the others. */
export function readMode(kind: string): PracticeMode {
  const saved = read(modeKey(kind))
  if (saved === 'step' || saved === 'list') return saved
  return kind === 'exam' ? 'step' : 'list'
}

export const saveMode = (kind: string, mode: PracticeMode) => write(modeKey(kind), mode)
