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

/** A note or an example of the class's theory card: the part it is in and its place there. */
export interface ClassBlock<S> {
  section: S
  index: number
}

/**
 * The theory card of a step: its own notes and examples. A step with no worked example (most of "Trigger rules") gets the
 * lesson's first card that has one, in front, so the opened card always starts with a note and an example.
 */
export function classTheory<S extends { blocks: readonly { kind: string }[] }>(steps: readonly ClassStep<S>[], n: number): ClassBlock<S>[] {
  const step = steps[n]
  if (!step) return []
  const of = (s: ClassStep<S>): ClassBlock<S>[] => s.theory.map((index) => ({ section: s.section, index }))
  const worked = (s: ClassStep<S>) => s.theory.some((i) => s.section.blocks[i].kind === 'example')
  if (worked(step)) return of(step)
  const main = steps.find(worked)
  return main ? [...of(main), ...of(step)] : of(step)
}
