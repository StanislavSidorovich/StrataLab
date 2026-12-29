// "One by one" on the practice pages: one task of a section per screen, with the note it needs. The rules of what a
// step holds, where a section opens, and the tip about solving a couple before moving on. The page is src/ui/PracticeBook.tsx.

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

export interface ContinueTarget {
  /** start: nothing solved yet; continue: the next unsolved task; review: everything is solved */
  kind: 'start' | 'continue' | 'review'
  /** the section and the task to open (the first section with tasks, its first task, when kind is review) */
  sectionId: string
  taskId: string
  /** 1-based place of the task in its section */
  taskNumber: number
}

/**
 * The big button on All topics. The first unsolved task of the section the learner touched last; with none touched (or that
 * section is solved, gone or has no tasks), of the first section that has unsolved tasks. Sections with no tasks are skipped;
 * a solved id that no task has any more is ignored, because only the sections' own task ids are looked at.
 */
export function continueTarget(sections: readonly { id: string; taskIds: readonly string[]; bonus?: boolean }[], solved: readonly string[], lastAt?: string | null): ContinueTarget | null {
  const withTasks = sections.filter((s) => !s.bonus && s.taskIds.length > 0)
  if (!withTasks.length) return null
  const open = (s: { id: string; taskIds: readonly string[] }) => s.taskIds.some((t) => !solved.includes(t))
  const nothingSolved = !withTasks.some((s) => s.taskIds.some((t) => solved.includes(t)))
  const touched = lastAt && !nothingSolved ? withTasks.find((s) => s.id === lastAt && open(s)) : undefined
  const target = touched ?? withTasks.find(open)
  if (!target) return { kind: 'review', sectionId: withTasks[0].id, taskId: withTasks[0].taskIds[0], taskNumber: 1 }
  const i = target.taskIds.findIndex((t) => !solved.includes(t))
  return { kind: nothingSolved ? 'start' : 'continue', sectionId: target.id, taskId: target.taskIds[i], taskNumber: i + 1 }
}

export const solvedIn = (taskIds: readonly string[], solved: readonly string[]) => taskIds.filter((t) => solved.includes(t)).length

/** Tasks to solve in a section before moving on: the line under the section's title asks for this many. */
export const LOCK_IN = 2

/**
 * The quiet line at the top of a section shown one by one: "Tip: solve 2 here before moving on · 0/2". Null (no line) once
 * enough are solved (two, or all if the section has fewer), for a section marked known, and for one with nothing to solve.
 * It is only a line: nothing here stops the learner from going anywhere.
 */
export function lockInTip(taskIds: readonly string[], solved: readonly string[], known: boolean): { need: number; done: number } | null {
  if (known || !taskIds.length) return null
  const need = Math.min(LOCK_IN, taskIds.length)
  const done = solvedIn(taskIds, solved)
  return done >= need ? null : { need, done }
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
