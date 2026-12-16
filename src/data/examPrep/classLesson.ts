// What lab.quaera.app/class shows: the parts of `#practice=exam` for the next class (ids from subsectionDefs.ts, or a whole
// section's id when it is not cut). These two lines are all that changes before a class; tests/classLesson.test.ts checks them.
// CLASS_LEVELS: which of the parts' tasks the class page shows; the rest are linked at its end as work for home. The class test
// (src/core/sectionTest.ts) asks only about CLASS_PARTS.
export const CLASS_PARTS: readonly string[] = ['procedures-trigger-basics', 'procedures-trigger-rules']
export const CLASS_LEVELS: readonly string[] = ['basic', 'core']
