// "Go deeper" on the exam prep page (`#practice=exam`): the rules that need no React. Content: src/data/deepTheory/;
// the block itself: src/ui/GoDeeper.tsx; what is open, per section: src/ui/deeperState.ts.
import { DEEP_THEORY, deepTheoryOf, type DeepSection } from '../data/deepTheory'

/** The sections whose block has been shown once, in this browser. Without localStorage nothing is remembered. */
export const DEEPER_SEEN_KEY = 'stratalab.deeper-seen'

export function readDeeperSeen(storage: Pick<Storage, 'getItem'> | null = safeStorage()): string[] {
  try {
    const raw = storage?.getItem(DEEPER_SEEN_KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function markDeeperSeen(sectionId: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()) {
  try {
    const seen = readDeeperSeen(storage)
    if (!seen.includes(sectionId)) storage?.setItem(DEEPER_SEEN_KEY, JSON.stringify([...seen, sectionId]))
  } catch {
    /* shown open again next visit */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** A hard section's block is open on the first visit to it; every other block, and a hard one seen before, starts folded. */
export const opensFirst = (section: Pick<DeepSection, 'sectionId' | 'hard'>, seen: string[]) => section.hard && !seen.includes(section.sectionId)

/** The step that explains a task's trap: the one in the task's own section whose `mistakes` list the task. */
export function deepStepForTask(taskId: string, ownSectionId: string): { section: DeepSection; index: number } | undefined {
  const section = deepTheoryOf(ownSectionId)
  const index = section ? section.steps.findIndex((s) => s.mistakes?.some((m) => m.taskIds.includes(taskId))) : -1
  return section && index >= 0 ? { section, index } : undefined
}

/** "6 steps · 9 min" */
export const deepSummary = (section: Pick<DeepSection, 'steps' | 'minutes'>) => `${section.steps.length} steps · ${section.minutes} min`

/** The block of every section, to look one up by section id. */
export const deepSections = (): DeepSection[] => DEEP_THEORY
