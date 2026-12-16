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

const levelOf = <S extends { blocks: readonly { kind: string }[] }>(s: ClassStep<S>) => (s.section.blocks[s.task] as { level?: string }).level ?? 'core'

/** The steps of each part: the ones of `levels` (all without it, or when the part has none of them), and the ones left out. */
function cutByLevel<S extends { id: string; blocks: readonly { kind: string }[] }>(parts: readonly string[], sections: readonly S[], levels?: readonly string[]) {
  return [...new Set(parts)].flatMap((id) => {
    const section = sections.find((s) => s.id === id)
    if (!section) return []
    const all: ClassStep<S>[] = stepsOf(section.blocks).map((s) => ({ section, ...s }))
    const some = levels ? all.filter((s) => levels.includes(levelOf(s))) : all
    const shown = some.length ? some : all
    return [{ section, shown, hidden: all.filter((s) => !shown.includes(s)) }]
  })
}

/** The tasks of the lesson's parts as steps: Basic, then Core, then Exam+, in the parts' order within a level. A part the page lacks is skipped, one named twice counts once. `levels` keeps only those. */
export function classSteps<S extends { id: string; blocks: readonly { kind: string }[] }>(parts: readonly string[], sections: readonly S[], levels?: readonly string[]): ClassStep<S>[] {
  const steps = cutByLevel(parts, sections, levels).flatMap((p) => p.shown)
  const rank = (s: ClassStep<S>) => RANK[levelOf(s)] ?? 1
  return steps.sort((a, b) => rank(a) - rank(b)) // stable
}

/** What `levels` leaves for home: per part, how many tasks; `examOnly` says they are all Exam+. */
export function classHomework<S extends { id: string; blocks: readonly { kind: string }[] }>(parts: readonly string[], sections: readonly S[], levels: readonly string[]) {
  const cut = cutByLevel(parts, sections, levels).filter((p) => p.hidden.length)
  return { examOnly: cut.every((p) => p.hidden.every((s) => levelOf(s) === 'exam')), parts: cut.map((p) => ({ section: p.section, count: p.hidden.length })) }
}

/** A note or an example of the class's theory card: the part it is in and its place there. */
export interface ClassBlock<S> {
  section: S
  index: number
}

/**
 * The theory card of a step: its own notes and examples. A step with neither a note nor a worked example of its own gets the
 * lesson's first card that has an example, in front, so the opened card is never only half a page.
 */
export function classTheory<S extends { blocks: readonly { kind: string }[] }>(steps: readonly ClassStep<S>[], n: number): ClassBlock<S>[] {
  const step = steps[n]
  if (!step) return []
  const of = (s: ClassStep<S>): ClassBlock<S>[] => s.theory.map((index) => ({ section: s.section, index }))
  const worked = (s: ClassStep<S>) => s.theory.some((i) => s.section.blocks[i].kind === 'example')
  if (worked(step) || step.theory.some((i) => step.section.blocks[i].kind === 'note')) return of(step)
  const main = steps.find(worked)
  return main ? [...of(main), ...of(step)] : of(step)
}
