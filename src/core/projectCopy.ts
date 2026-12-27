// "Save a copy": one file that opens already filled in. For a project opened from a file it is that project with the progress in
// it (a field `progress`, in the shape of a progress file; a Lab that does not know the field opens the project alone). For a
// project of Lab's own it is the progress file. Pure.
import { progressFile, readProgressFile, type RawProgress } from './projectProgress'

export const COPY_FIELD = 'progress'

export function projectCopy(projectText: string, projectId: string, raw: RawProgress, at: Date): string {
  const file = JSON.parse(projectText.replace(/^\uFEFF/, '')) as Record<string, unknown>
  return JSON.stringify({ ...file, [COPY_FIELD]: JSON.parse(progressFile(projectId, raw, at)) })
}

export const copyFileName = (projectId: string, at: Date, withProject: boolean) => {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${projectId}-${withProject ? 'copy' : 'progress'}-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}${withProject ? '.project' : ''}.json`
}

export interface CopyParts {
  /** the project alone, as it is kept in this browser */
  project: string
  progress: { raw: RawProgress; savedAt: string | null } | null
  /** why the progress in the file was not taken */
  problem: string | null
}

/** A project file's text taken apart. A text that is not JSON is given back as it is, for the reader of project files to say so. */
export function splitCopy(text: string, projectId: (file: unknown) => string | null): CopyParts {
  const whole: CopyParts = { project: text, progress: null, problem: null }
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return whole
  }
  if (!data || typeof data !== 'object' || !(COPY_FIELD in data)) return whole
  const { [COPY_FIELD]: progress, ...rest } = data as Record<string, unknown>
  const id = projectId(rest)
  if (!id) return { ...whole, project: JSON.stringify(rest) }
  const read = readProgressFile(JSON.stringify(progress), id)
  return { project: JSON.stringify(rest), progress: read.ok ? { raw: read.raw, savedAt: read.savedAt } : null, problem: read.ok ? null : read.error }
}
