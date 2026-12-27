// The tabs of a project in three groups, and the step the page opens on. A step that is only read is an introduction (or the
// finish, after the last rule); a step with code is a rule. Pure, no React.
import { stepDone, type StepProgress, type Progress } from './triggerProject'
import type { ProjectStep } from '../data/triggerProject/types'

export type GroupId = 'start' | 'rules' | 'finish'
export const GROUP_NAME: Record<GroupId, string> = { start: 'Start here', rules: 'Rules', finish: 'Finish' }

export interface StepGroup {
  id: GroupId
  steps: ProjectStep[]
}

/** In the order of the project; a group with no step is left out. A read step between two rules stays among the rules. */
export function stepGroups(steps: readonly ProjectStep[]): StepGroup[] {
  const first = steps.findIndex((s) => !s.read)
  if (first < 0) return steps.length ? [{ id: 'start', steps: [...steps] }] : []
  let last = steps.length - 1
  while (steps[last].read) last--
  const groups: StepGroup[] = [
    { id: 'start', steps: steps.slice(0, first) },
    { id: 'rules', steps: steps.slice(first, last + 1) },
    { id: 'finish', steps: steps.slice(last + 1) },
  ]
  return groups.filter((g) => g.steps.length)
}

/** The number of a rule, from 1; 0 for a step that is only read. */
export const ruleNumber = (steps: readonly ProjectStep[], step: ProjectStep): number =>
  step.read ? 0 : steps.filter((s) => !s.read).indexOf(step) + 1

/** "1, 2 and 3" */
export const andList = (l: readonly (string | number)[]): string =>
  l.length < 2 ? String(l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`

/** Rules as the student sees them numbered: "Rule 2", "Rules 2, 3, 4 and 5". */
export const ruleNames = (steps: readonly ProjectStep[], list: readonly ProjectStep[]): string =>
  `${list.length === 1 ? 'Rule' : 'Rules'} ${andList(list.map((s) => ruleNumber(steps, s)))}`

/** Something of the learner's own is kept for this step. */
export const started = (p: StepProgress | undefined): boolean =>
  !!p && (!!p.draft || !!p.passed || !!p.levels && Object.keys(p.levels).length > 0 || !!p.hints || !!p.guess?.some(Boolean))

/**
 * Where the page opens without a step in the address. Who has worked on a rule goes back to the rule they were on (`at`),
 * not to an introduction; a first visit starts at the first step that is not done.
 */
export function openingId(steps: readonly ProjectStep[], ready: (s: ProjectStep) => boolean, progress: Progress, at: string | null): string {
  const open = steps.filter(ready)
  const rules = open.filter((s) => !s.read)
  const undone = (s: ProjectStep) => !stepDone(s, progress[s.id])
  // without a kept id (progress from before it was kept): a rule started and not passed, else the first not passed
  const mine = rules.find((s) => s.id === at) ?? (rules.some((s) => started(progress[s.id])) ? rules.find((s) => undone(s) && started(progress[s.id])) ?? rules.find(undone) : undefined)
  return (mine ?? open.find(undone) ?? open[open.length - 1] ?? steps[0]).id
}
