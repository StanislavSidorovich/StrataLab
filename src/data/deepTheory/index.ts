// "Go deeper" theory for `#practice=exam`: data only (see types.ts). One DeepSection per section of src/data/examPrep.
import type { DeepSection, DeepStep } from './types'
import { DEEP_SELECT_NULL } from './s01-select-null'
import { DEEP_JOINS } from './s02-joins'
import { DEEP_SUBQUERIES } from './s03-subqueries'
import { DEEP_GROUP_BY } from './s04-group-by'
import { DEEP_CHANGE } from './s05-change'
import { DEEP_CONSTRAINTS } from './s06-constraints'
import { DEEP_PROCEDURES } from './s07-procedures'
import { DEEP_TRIGGERS_VIEWS } from './s08-triggers-views'
import { DEEP_BONUS } from './s09-bonus'
import { SUBSECTION_DEFS } from '../examPrep/subsectionDefs'

export type { DeepSection, DeepStep, DeepTable, DeepExample, DeepMistake, DeepCell, DeepFlow, DeepQuiz } from './types'

export const DEEP_THEORY: DeepSection[] = [DEEP_SELECT_NULL, DEEP_JOINS, DEEP_SUBQUERIES, DEEP_GROUP_BY, DEEP_CHANGE, DEEP_CONSTRAINTS, DEEP_PROCEDURES, DEEP_TRIGGERS_VIEWS]

/** The block of each part of a cut section (src/data/examPrep/subsectionDefs.ts): the steps the part names, in the cut's order. */
export const DEEP_PARTS: DeepSection[] = DEEP_THEORY.flatMap((s) =>
  (SUBSECTION_DEFS[s.sectionId] ?? []).map((d): DeepSection => ({
    sectionId: d.id,
    hard: s.hard && d.stepIds.some((id) => s.steps.find((x) => x.id === id)?.hard),
    minutes: d.minutes,
    steps: d.stepIds.flatMap((id) => s.steps.filter((x) => x.id === id)),
  })),
)

export { DEEP_BONUS }

/** The block of a section or of one of its parts, or undefined (the library section has none). */
export const deepTheoryOf = (sectionId: string): DeepSection | undefined => DEEP_THEORY.find((s) => s.sectionId === sectionId) ?? DEEP_PARTS.find((s) => s.sectionId === sectionId) ?? (sectionId === DEEP_BONUS.sectionId ? DEEP_BONUS : undefined)

/** A step by its id, for a task's "see step" link. */
export const deepStepById = (stepId: string): { section: DeepSection; step: DeepStep } | undefined => {
  for (const section of [...DEEP_THEORY, DEEP_BONUS]) {
    const step = section.steps.find((s) => s.id === stepId)
    if (step) return { section, step }
  }
  return undefined
}
