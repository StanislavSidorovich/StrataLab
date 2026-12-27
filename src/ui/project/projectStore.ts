// What the project page keeps between visits (localStorage): drafts, passed code, hints opened, the Guess first and quiz answers.
// One store per project. Without localStorage (a private window, blocked storage) it lasts until the page is closed, and the page
// says so. Every write reads the kept text again and changes only the step at hand, and another tab's write is taken over, so two
// open tabs do not write over each other (src/core/projectProgress.ts).
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { loadedRaw, mergeStep, parseRaw, readRaw, type RawProgress } from '../../core/projectProgress'
import { type Progress, type StepProgress } from '../../core/triggerProject'

export const PROJECT_KEY = 'stratalab.project-kayaks.v1'

interface ProjectState {
  progress: Progress
  /** false: this browser keeps nothing */
  saved: boolean
  /** goes up when the progress changed from outside this page's own editing: another tab, or a loaded file */
  outside: number
  patch: (step: string, p: Partial<StepProgress>) => void
  /** changes what `change` says, from the progress as it is kept now; steps it leaves alone are not written */
  update: (change: (fresh: Progress) => Progress) => void
  /** the progress as kept, with every id and field */
  raw: () => RawProgress
  /** takes the progress of a file in place of this one */
  load: (file: RawProgress) => void
}

export type ProjectStore = UseBoundStore<StoreApi<ProjectState>>

function open(key: string, ids: readonly string[]): { progress: Progress; saved: boolean } {
  try {
    const text = localStorage.getItem(key)
    localStorage.setItem(key, text ?? '{}')
    return { progress: readRaw(parseRaw(text), ids), saved: true }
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
    /** the kept text when this browser keeps nothing */
    let memory: RawProgress = {}
    const read = (): RawProgress => {
      try {
        const text = localStorage.getItem(key)
        return text === null ? memory : parseRaw(text)
      } catch {
        return memory
      }
    }
    store = create<ProjectState>((set, get) => {
      const write = (raw: RawProgress, more: Partial<ProjectState> = {}) => {
        memory = raw
        let saved = true
        try {
          localStorage.setItem(key, JSON.stringify(raw))
        } catch {
          saved = false
        }
        set({ ...more, progress: readRaw(raw, stepIds), saved })
      }
      return {
        ...open(key, stepIds),
        outside: 0,
        patch: (step, p) => write(mergeStep(get().saved ? read() : memory, step, p)),
        update: (change) => {
          let raw = get().saved ? read() : memory
          const before = readRaw(raw, stepIds)
          const after = change(before)
          for (const [id, step] of Object.entries(after)) if (JSON.stringify(step) !== JSON.stringify(before[id])) raw = mergeStep(raw, id, step)
          write(raw)
        },
        raw: () => (get().saved ? read() : memory),
        load: (file) => write(loadedRaw(get().saved ? read() : memory, file, stepIds), { outside: get().outside + 1 }),
      }
    })
    stores.set(at, store)
    if (typeof window !== 'undefined') {
      const mine = store
      window.addEventListener('storage', (e) => {
        if (stores.get(at) !== mine || e.key !== key) return
        const raw = parseRaw(e.newValue)
        memory = raw
        mine.setState({ progress: readRaw(raw, stepIds), outside: mine.getState().outside + 1 })
      })
    }
  }
  return store
}
