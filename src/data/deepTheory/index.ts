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

export type { DeepSection, DeepStep, DeepTable, DeepExample, DeepMistake, DeepCell, DeepFlow, DeepQuiz } from './types'

export const DEEP_THEORY: DeepSection[] = [DEEP_SELECT_NULL, DEEP_JOINS, DEEP_SUBQUERIES, DEEP_GROUP_BY, DEEP_CHANGE, DEEP_CONSTRAINTS, DEEP_PROCEDURES, DEEP_TRIGGERS_VIEWS]

/** The block of a section, or undefined (the library section has none). */
export const deepTheoryOf = (sectionId: string): DeepSection | undefined => DEEP_THEORY.find((s) => s.sectionId === sectionId)

/** A step by its id, for a task's "see step" link. */
export const deepStepById = (stepId: string): { section: DeepSection; step: DeepStep } | undefined => {
  for (const section of DEEP_THEORY) {
    const step = section.steps.find((s) => s.id === stepId)
    if (step) return { section, step }
  }
  return undefined
}
