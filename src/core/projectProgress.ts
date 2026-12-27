// The progress of a trigger project beyond this browser: the file of "Save progress" / "Load progress", and the change of one step
// in what is kept, so that a second tab never writes over another one. Ids this Lab does not know are carried along. Pure.
import { readProgress, stepDone, type Progress, type StepProgress } from './triggerProject'
import { started } from './projectSteps'
import type { ProjectStep } from '../data/triggerProject/types'

export const PROGRESS_FORMAT = 'quaera-trigger-progress'
export const PROGRESS_VERSION = 1
export const PROGRESS_MAX_BYTES = 2_000_000

/** What is kept, as it is: every step id, with every field. */
export type RawProgress = Record<string, Record<string, unknown>>

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const entries = (v: unknown): RawProgress => (isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, Record<string, unknown>] => isObj(e[1]))) : {})

/** The kept text as an object; anything broken is empty. */
export function parseRaw(text: string | null): RawProgress {
  try {
    return entries(JSON.parse(text ?? '{}'))
  } catch {
    return {}
  }
}

/** `raw` with one step changed: a field given as undefined goes, the rest of the step and every other step stay. */
export function mergeStep(raw: RawProgress, step: string, patch: Partial<StepProgress>): RawProgress {
  const next: Record<string, unknown> = { ...raw[step], ...patch }
  for (const [k, v] of Object.entries(next)) if (v === undefined) delete next[k]
  return { ...raw, [step]: next }
}

export function progressFile(project: string, raw: RawProgress, at: Date): string {
  return JSON.stringify({ format: PROGRESS_FORMAT, version: PROGRESS_VERSION, project, savedAt: at.toISOString(), progress: raw }, null, 1)
}

export const progressFileName = (project: string, at: Date) => {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${project}-progress-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}.json`
}

export type ProgressRead = { ok: true; raw: RawProgress; savedAt: string | null } | { ok: false; error: string }

/** A progress file of the project `project`, or why it is not taken. */
export function readProgressFile(source: string, project: string): ProgressRead {
  const no = (error: string): ProgressRead => ({ ok: false, error })
  const body = source.replace(/^\uFEFF/, '')
  if (!body.trim()) return no('This file is empty.')
  if (body.length > PROGRESS_MAX_BYTES) return no(`This file is too large: a progress file holds at most ${PROGRESS_MAX_BYTES / 1_000_000} MB.`)
  let data: unknown
  try {
    data = JSON.parse(body)
  } catch {
    return no('This file is not readable as a progress file: it is not JSON.')
  }
  if (!isObj(data) || data.format !== PROGRESS_FORMAT) return no('This is not a progress file of a trigger project. Make one with "Save progress".')
  if (typeof data.version === 'number' && data.version > PROGRESS_VERSION) return no(`This file was saved by a newer Lab (version ${data.version}). Reload Lab to update it.`)
  if (data.version !== PROGRESS_VERSION || !isObj(data.progress)) return no('This progress file is broken: its version or its progress is missing.')
  if (data.project !== project) return no(`This progress is of another project ("${String(data.project).slice(0, 40)}"), not of this one ("${project}").`)
  const savedAt = typeof data.savedAt === 'string' && !Number.isNaN(Date.parse(data.savedAt)) ? data.savedAt : null
  return { ok: true, raw: entries(data.progress), savedAt }
}

export interface ProgressSum {
  passed: number
  /** steps with something of the learner's own that are not passed */
  started: number
  rules: number
}

export function progressSum(steps: readonly ProjectStep[], progress: Progress): ProgressSum {
  const rules = steps.filter((s) => !s.read)
  const passed = rules.filter((s) => stepDone(s, progress[s.id])).length
  return { passed, started: rules.filter((s) => !stepDone(s, progress[s.id]) && started(progress[s.id])).length, rules: rules.length }
}

export const sumText = (s: ProgressSum) => `${s.passed} of ${s.rules} rules passed${s.started ? `, ${s.started} more started` : ''}`

/** The raw progress as the page reads it. */
export const readRaw = (raw: RawProgress, ids: readonly string[]): Progress => readProgress(JSON.stringify(raw), ids)

/** After a load: the file's steps, and those of the current progress whose ids the file does not have and this Lab does not know. */
export function loadedRaw(current: RawProgress, file: RawProgress, ids: readonly string[]): RawProgress {
  const unknown = Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id)))
  return { ...unknown, ...file }
}
