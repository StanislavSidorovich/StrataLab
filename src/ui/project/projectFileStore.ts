// The project file the user opened (`#project=file`): its text in localStorage, so a reload keeps it; without storage it stays in
// memory until the page is closed. Read and checked by src/core/projectFile.ts. Nothing is sent anywhere.
import { create } from 'zustand'
import { PROJECT_FILE_KEY, projectTooLarge, readProjectFile, type ProjectBundle } from '../../core/projectFile'

interface FileState {
  bundle: ProjectBundle | null
  /** grows with every file opened or closed: the page is made again */
  revision: number
  /** why the last file did not open */
  errors: string[]
  /** the file is not kept: `full` when the browser's storage has no room for it */
  memoryOnly: false | 'full' | 'none'
}

function kept(): ProjectBundle | null {
  try {
    const text = localStorage.getItem(PROJECT_FILE_KEY)
    const read = text ? readProjectFile(text) : null
    return read?.ok ? read.bundle : null
  } catch {
    return null
  }
}

export const useProjectFile = create<FileState>(() => ({ bundle: kept(), revision: 0, errors: [], memoryOnly: false }))

/** Opens a picked or dropped file; true when it did. A file with problems leaves the open project as it is. */
export async function openProjectFile(file: File): Promise<boolean> {
  const fail = (errors: string[]) => (useProjectFile.setState({ errors }), false)
  const big = projectTooLarge(file.size)
  if (big) return fail([big])
  let text: string
  try {
    text = await file.text()
  } catch {
    return fail(['This file could not be read.'])
  }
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
  useProjectFile.setState((s) => ({ bundle: read.bundle, errors: [], memoryOnly, revision: s.revision + 1 }))
  return true
}

/** "Close this project": the file is forgotten; the progress stays for the next time it is opened. */
export function forgetProjectFile() {
  try {
    localStorage.removeItem(PROJECT_FILE_KEY)
  } catch {
    /* no storage */
  }
  useProjectFile.setState((s) => ({ bundle: null, errors: [], memoryOnly: false, revision: s.revision + 1 }))
}
