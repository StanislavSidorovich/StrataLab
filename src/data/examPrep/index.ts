// The sections of the exam prep page (`#practice=exam`), in page order: the topics of a database course, on the made-up
// library of schema.ts. tests/examPrep.test.ts runs every answer, trap and option.
import { sectionTasks, type PracticeSection } from '../practiceBook'
import { expandSubsections } from './subsections'
import { LIBRARY } from './s00-library'
import { SELECT_NULL } from './s01-select-null'
import { JOINS } from './s02-joins'
import { SUBQUERIES } from './s03-subqueries'
import { GROUP_BY } from './s04-group-by'
import { CHANGE } from './s05-change'
import { CONSTRAINTS } from './s06-constraints'
import { PROCEDURES } from './s07-procedures'
import { TRIGGERS_VIEWS } from './s08-triggers-views'

export const SECTIONS: PracticeSection[] = [LIBRARY, SELECT_NULL, JOINS, SUBQUERIES, GROUP_BY, CHANGE, CONSTRAINTS, PROCEDURES, TRIGGERS_VIEWS]

export const SECTION_TASKS = sectionTasks(SECTIONS)

/** What the page shows: the same sections, a long one as its parts (7.1, 7.2 …). Task ids, levels and progress are the same. */
export const PAGE_SECTIONS: PracticeSection[] = expandSubsections(SECTIONS)

export const PAGE_TASKS = PAGE_SECTIONS.map((s) => ({ id: s.id, taskIds: sectionTasks([s])[0].taskIds, ...(s.parent ? { parent: s.parent } : {}) }))
