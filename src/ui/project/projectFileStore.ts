// The project file the user opened (`#project=file`): its text in localStorage, so a reload keeps it; without storage it stays in
// memory until the page is closed. Read and checked by src/core/projectFile.ts. Nothing is sent anywhere.
import { create } from 'zustand'
import { openedWhen, PROJECT_FILE_KEY, PROJECT_MAX_BYTES, projectTooLarge, readProjectFile, type ProjectBundle } from '../../core/projectFile'
import { splitCopy } from '../../core/projectCopy'
import { PROGRESS_FORMAT, readProgressFile, type RawProgress } from '../../core/projectProgress'
import { KAYAKS } from '../../data/triggerProject/kayaks'

/** Progress that came with a file and waits for the page of its project. */
export interface Incoming {
  route: string
  project: string
  raw: RawProgress
  savedAt: string | null
  name: string
}

interface FileState {
  bundle: ProjectBundle | null
  /** grows with every file opened or closed: the page is made again */
  revision: number
  /** why the last file did not open */
  errors: string[]
  /** the file is not kept: `full` when the browser's storage has no room for it */
  memoryOnly: false | 'full' | 'none'
  /** when the file in use was picked: the browser keeps a copy, and the file on the disk may have changed since */
  opened: string
  /** the text of the open project file, without any progress: what "Save a copy" adds the progress to */
  source: string | null
  incoming: Incoming | null
}

const OPENED_KEY = 'stratalab.project-file-opened.v1'

function keptOpened(): string {
  try {
    return openedWhen(localStorage.getItem(OPENED_KEY))
  } catch {
    return ''
  }
}

function kept(): { bundle: ProjectBundle | null; source: string | null } {
  try {
    const text = localStorage.getItem(PROJECT_FILE_KEY)
    const read = text ? readProjectFile(text) : null
    return read?.ok ? { bundle: read.bundle, source: text } : { bundle: null, source: null }
  } catch {
    return { bundle: null, source: null }
  }
}

export const useProjectFile = create<FileState>(() => ({ ...kept(), revision: 0, errors: [], memoryOnly: false, opened: keptOpened(), incoming: null }))

const idOf = (file: unknown) => {
  const id = (file as { project?: { id?: unknown } } | null)?.project?.id
  return typeof id === 'string' ? id : null
}

/** A progress file picked with "Open project file…": it goes to the project it is of, when that is one the page has. */
function takeProgress(text: string, name: string): 'kayaks' | 'file' | 'refused' | null {
  let project: unknown
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, '')) as { format?: unknown; project?: unknown }
    if (data?.format !== PROGRESS_FORMAT) return null
    project = data.project
  } catch {
    return null
  }
  const route = project === KAYAKS.id ? 'kayaks' : project === useProjectFile.getState().bundle?.project.id ? 'file' : null
  const read = route ? readProgressFile(text, project as string) : null
  if (!route || !read?.ok) {
    useProjectFile.setState({ errors: [read && !read.ok ? read.error : 'This is the progress of a project that is not open here. Open that project first, then pick this file.'] })
    return 'refused'
  }
  useProjectFile.setState({ errors: [], incoming: { route, project: project as string, raw: read.raw, savedAt: read.savedAt, name } })
  return route
}

/** Opens a picked or dropped file; the route of its page when it did. A file with problems leaves the open project as it is. */
export async function openProjectFile(file: File): Promise<'kayaks' | 'file' | null> {
  const fail = (errors: string[]) => (useProjectFile.setState({ errors }), null)
  // a saved copy holds the project and the progress, so it may be twice as large as a project
  if (file.size > 2 * PROJECT_MAX_BYTES) return fail([projectTooLarge(file.size)!])
  let whole: string
  try {
    whole = await file.text()
  } catch {
    return fail(['This file could not be read.'])
  }
  const progressOnly = takeProgress(whole, file.name)
  if (progressOnly) return progressOnly === 'refused' ? null : progressOnly
  const copy = splitCopy(whole, idOf)
  const text = copy.project
  const read = readProjectFile(text)
  if (!read.ok) return fail(read.errors)
  let memoryOnly: FileState['memoryOnly'] = false
  try {
    localStorage.setItem(PROJECT_FILE_KEY, text)
  } catch (e) {
    memoryOnly = e instanceof DOMException && /quota/i.test(e.name) ? 'full' : 'none'
    try {
      localStorage.removeItem(PROJECT_FILE_KEY) // never leave the file before in its place
    } catch {
      /* no storage at all */
    }
  }
  const now = Date.now()
  try {
    localStorage.setItem(OPENED_KEY, String(now))
  } catch {
    /* said for this page only */
  }
  const incoming: Incoming | null = copy.progress && { route: 'file', project: read.bundle.project.id, raw: copy.progress.raw, savedAt: copy.progress.savedAt, name: file.name }
  const errors = copy.problem ? [`The project opened, but the progress in the file was not taken. ${copy.problem}`] : []
  useProjectFile.setState((s) => ({ bundle: read.bundle, source: text, incoming, errors, memoryOnly, opened: openedWhen(now), revision: s.revision + 1 }))
  return 'file'
}

/** "Close this project": the file is forgotten; the progress stays for the next time it is opened. */
export function forgetProjectFile() {
  try {
    localStorage.removeItem(PROJECT_FILE_KEY)
    localStorage.removeItem(OPENED_KEY)
  } catch {
    /* no storage */
  }
  useProjectFile.setState((s) => ({ bundle: null, source: null, incoming: null, errors: [], memoryOnly: false, revision: s.revision + 1 }))
}
