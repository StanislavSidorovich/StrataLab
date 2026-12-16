// Class mode on the exam prep page (`#practice=exam&class=1`, reached by lab.quaera.app/class): only the tasks of the lesson's
// parts, the easiest first, the theory folded. The page is src/ui/ClassPage.tsx, the lesson is src/data/examPrep/classLesson.ts.
import { stepsOf } from './practiceSteps'

/** `&class=1` on an exam practice address. */
export const classFromHash = (hash: string): boolean => /(?:^#|&)practice=exam(?:&|$)/i.test(hash) && /(?:^#|&)class=1(?:&|$)/.test(hash)

/** `&t=3`: the step asked for, from 1; null when there is none. */
export function classTaskFromHash(hash: string): number | null {
  const t = /(?:^#|&)t=(\d+)(?:&|$)/.exec(hash)?.[1]
  return t ? Number(t) : null
}

/** The address of the class page on its n-th task (the number of tasks + 1 is the card after the last one). */
export const classHash = (n: number): string => `#practice=exam&class=1&t=${n}`


export interface ClassStep<S> {
  /** the part the task lives in: its number, theory and "Go deeper" stay the part's */
  section: S
  /** the task's place in the part's blocks */
  task: number
  /** the notes and examples to read for it */
  theory: number[]
}

const RANK: Record<string, number> = { basic: 0, core: 1, exam: 2 }

/** The tasks of the lesson's parts as steps: Basic, then Core, then Exam+, in the parts' order within a level. A part the page lacks is skipped, one named twice counts once. */
export function classSteps<S extends { id: string; blocks: readonly { kind: string }[] }>(parts: readonly string[], sections: readonly S[]): ClassStep<S>[] {
  const steps = [...new Set(parts)].flatMap((id) => {
    const section = sections.find((s) => s.id === id)
    return section ? stepsOf(section.blocks).map((s) => ({ section, ...s })) : []
  })
  const rank = (s: ClassStep<S>) => RANK[(s.section.blocks[s.task] as { level?: string }).level ?? 'core'] ?? 1
  return steps.sort((a, b) => rank(a) - rank(b)) // stable
}
