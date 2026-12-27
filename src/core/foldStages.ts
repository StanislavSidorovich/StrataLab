// Which of stages 1 to 4 fold when the student moves on to a later one: those before it that are still open, except the ones they
// opened by hand. Folding is only done on a move (a press, a tab of the map, the first typing), never on scroll. Pure.
import { FOLDABLE } from './triggerProject'

export function foldOnMove(to: number, folded: readonly number[] = [], opened: readonly number[] = []): number[] | null {
  const more = FOLDABLE.filter((n) => n < to && !folded.includes(n) && !opened.includes(n))
  return more.length ? [...folded, ...more] : null
}

/** A press on the head of a stage: folded by hand, or opened by hand and then left alone. */
export function toggleStage(n: number, folded: readonly number[] = [], opened: readonly number[] = []): { folded: number[]; opened: number[] } {
  return folded.includes(n)
    ? { folded: folded.filter((x) => x !== n), opened: opened.includes(n) ? [...opened] : [...opened, n] }
    : { folded: [...folded, n], opened: opened.filter((x) => x !== n) }
}
