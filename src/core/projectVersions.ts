// "Earlier versions" of the code of a step: what was there before it was thrown away (Start again, a loaded file, a large
// deletion, the solution put in the editor). The last ten of a step, kept beside the progress under a key of their own, so that
// nothing of the progress changes and they are the first to go when the storage is full. Pure.
import type { StepProgress } from './triggerProject'

export const VERSIONS_PER_STEP = 10

export type VersionWhy = 'start-again' | 'load' | 'delete' | 'solution' | 'restore'
export const WHY_TEXT: Record<VersionWhy, string> = {
  'start-again': 'before Start again',
  load: 'before loading a file',
  delete: 'before a large deletion',
  solution: 'before the solution was put in',
  restore: 'before an earlier version was put back',
}

/** What of a step is kept: the editor's text and the answers typed on the levels. */
export type Snapshot = Pick<StepProgress, 'draft' | 'levels'>
export interface Version extends Snapshot {
  at: number
  why: VersionWhy
}
export type Versions = Record<string, Version[]>

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

export function parseVersions(text: string | null): Versions {
  const out: Versions = {}
  let saved: unknown
  try {
    saved = JSON.parse(text ?? '{}')
  } catch {
    return out
  }
  if (!isObj(saved)) return out
  for (const [step, list] of Object.entries(saved)) {
    if (!Array.isArray(list)) continue
    const good = list.filter((v): v is Version => isObj(v) && typeof v.at === 'number' && typeof v.why === 'string' && v.why in WHY_TEXT && (v.draft === undefined || typeof v.draft === 'string') && (v.levels === undefined || isObj(v.levels)))
    if (good.length) out[step] = good.slice(0, VERSIONS_PER_STEP)
  }
  return out
}

const answersOf = (s: Snapshot) => Object.fromEntries(Object.entries(s.levels ?? {}).map(([l, w]) => [l, w?.answers ?? {}]).filter(([, a]) => Object.values(a as Record<string, string>).some((x) => x.trim())))

/** Nothing of the learner's own in it. */
export const emptySnapshot = (s: Snapshot) => !s.draft?.trim() && !Object.keys(answersOf(s)).length
const same = (a: Snapshot, b: Snapshot) => (a.draft ?? '') === (b.draft ?? '') && JSON.stringify(answersOf(a)) === JSON.stringify(answersOf(b))

/** The list with the new version first; an empty one, or one equal to the newest, adds nothing. */
export function addVersion(list: readonly Version[], v: Version): Version[] {
  if (emptySnapshot(v) || (list[0] && same(list[0], v))) return [...list]
  return [v, ...list].slice(0, VERSIONS_PER_STEP)
}

/** A large deletion: the text has lost half of what it had at its longest, and that was not little. */
export const lostMuch = (longest: string, now: string) => longest.trim().length >= 80 && now.trim().length < longest.trim().length / 2

/** "14:32" today, "26 Dec, 14:32" on another day; empty for a time that is none. */
export function whenText(at: number, now: number): string {
  const d = new Date(at)
  if (!Number.isFinite(at) || Number.isNaN(d.getTime())) return ''
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === new Date(now).toDateString() ? time : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`
}
