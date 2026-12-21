// The texts of the steps of River Kayaks. A step that is not here shows as "coming soon". To add one: write lessons/<step id>.ts and
// put it in this list; tests/triggerProject.test.ts then runs its example and its Guess first (docs/trigger-project-format.md).
import type { StepLesson } from '../types'
import { ONLY_IN } from './only-in'

export const KAYAK_LESSONS: Partial<Record<string, StepLesson>> = {
  'only-in': ONLY_IN,
}
