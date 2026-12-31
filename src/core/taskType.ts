// What a practice task asks for, read from its data: pick one option, repair a broken query, or write it from scratch.
// A task with both `choice` and `start` is pick-one: that is the screen it gets.

export type TaskType = 'write' | 'fix' | 'choose'

export const TASK_TYPE_NAMES: Record<TaskType, string> = { write: 'Write', fix: 'Fix', choose: 'Choose' }

export const TASK_TYPE_HELP: Record<TaskType, string> = {
  write: 'Write: the query from scratch',
  fix: 'Fix: repair a query that has a mistake',
  choose: 'Choose: pick one option',
}

/** Starter code that only sets the data up and ends in "# write your code below" (Python): there is nothing in it to fix. */
const BLANK_TO_WRITE = /^[ \t]*#[ \t]*write your code\b/im

export function taskType(task: { choice?: readonly unknown[]; start?: string }): TaskType {
  if (task.choice) return 'choose'
  if (task.start != null && !BLANK_TO_WRITE.test(task.start)) return 'fix'
  return 'write'
}

/**
 * What a task shows as its expected result before Run: `given` (written by hand in the task), `computed` (a Fix task: the rows of its
 * solution, run by the page), `skip` (a Fix task checked by table state or printed messages: nothing to show), `none` (not a Fix task).
 */
export type ExpectedKind = 'given' | 'computed' | 'skip' | 'none'

export function expectedKind(task: { choice?: readonly unknown[]; start?: string; expected?: unknown; then?: unknown; writes?: unknown; prints?: unknown }): ExpectedKind {
  if (taskType(task) !== 'fix') return 'none'
  if (task.expected) return 'given'
  if (task.then || task.writes || task.prints) return 'skip'
  return 'computed'
}
