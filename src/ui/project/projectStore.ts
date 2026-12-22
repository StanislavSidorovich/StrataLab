// What the project page keeps between visits (localStorage): drafts, passed code, hints opened, the Guess first and quiz answers.
// One store per project. Without localStorage (a private window, blocked storage) it lasts until the page is closed, and the page
// says so.
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { readProgress, type Progress, type StepProgress } from '../../core/triggerProject'

export const PROJECT_KEY = 'stratalab.project-kayaks.v1'

interface ProjectState {
  progress: Progress
  /** false: this browser keeps nothing */
  saved: boolean
  put: (progress: Progress) => void
  patch: (step: string, p: Partial<StepProgress>) => void
}

export type ProjectStore = UseBoundStore<StoreApi<ProjectState>>

function load(key: string, ids: readonly string[]): { progress: Progress; saved: boolean } {
  try {
    const text = localStorage.getItem(key)
    localStorage.setItem(key, text ?? '{}')
    return { progress: readProgress(text, ids), saved: true }
  } catch {
    return { progress: {}, saved: false }
  }
}

const stores = new Map<string, ProjectStore>()

export function projectStore(key: string, stepIds: readonly string[]): ProjectStore {
  const at = `${key} ${stepIds.join(' ')}`
  let store = stores.get(at)
  if (!store) {
    // another set of steps under the same key (an updated file): read what was saved again
    for (const k of stores.keys()) if (k.startsWith(`${key} `)) stores.delete(k)
    store = create<ProjectState>((set, get) => ({
      ...load(key, stepIds),
      put: (progress) => {
        let saved = true
        try {
          localStorage.setItem(key, JSON.stringify(progress))
        } catch {
          saved = false
        }
        set({ progress, saved })
      },
      patch: (step, p) => get().put({ ...get().progress, [step]: { ...get().progress[step], ...p } }),
    }))
    stores.set(at, store)
  }
  return store
}
