// What the project page keeps between visits (localStorage): drafts, passed code, hints opened, the Guess first and quiz answers.
// One store per project. Without localStorage (a private window, blocked storage) it lasts until the page is closed, and the page
// says so. Every write reads the kept text again and changes only the step at hand, and another tab's write is taken over, so two
// open tabs do not write over each other (src/core/projectProgress.ts).
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { loadedRaw, mergeStep, parseRaw, readRaw, type RawProgress } from '../../core/projectProgress'
import { type Progress, type StepProgress } from '../../core/triggerProject'
import { addVersion, parseVersions, type Snapshot, type Versions, type VersionWhy } from '../../core/projectVersions'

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
  /** takes the progress of a file in place of this one; what it throws away goes to the earlier versions */
  load: (file: RawProgress) => void
  /** when the progress was last written, null before the first time */
  savedAt: number | null
  versions: Versions
  /** keeps `was` (else what the step holds now) as an earlier version of the step */
  keep: (step: string, why: VersionWhy, was?: Snapshot) => void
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
    const versionsKey = `${key}.versions`
    const savedKey = `${key}.saved-at`
    const kept = <T,>(k: string, read: (text: string | null) => T): T => {
      try {
        return read(localStorage.getItem(k))
      } catch {
        return read(null)
      }
    }
    store = create<ProjectState>((set, get) => {
      const write = (raw: RawProgress, more: Partial<ProjectState> = {}) => {
        memory = raw
        let saved = true
        const at = Date.now()
        const put = () => {
          localStorage.setItem(key, JSON.stringify(raw))
          localStorage.setItem(savedKey, String(at))
        }
        try {
          put()
        } catch {
          // no room: the earlier versions go first, never the progress
          try {
            localStorage.removeItem(versionsKey)
            put()
            set({ versions: {} })
          } catch {
            saved = false
          }
        }
        set({ ...more, progress: readRaw(raw, stepIds), saved, ...(saved ? { savedAt: at } : {}) })
      }
      const keep = (step: string, why: VersionWhy, was?: Snapshot) => {
        const now = readRaw(get().saved ? read() : memory, stepIds)[step]
        const all = get().saved ? kept(versionsKey, parseVersions) : get().versions
        const snapshot = was ?? { draft: now?.draft, levels: now?.levels }
        const list = addVersion(all[step] ?? [], { at: Date.now(), why, ...snapshot })
        const next = { ...all, [step]: list }
        try {
          localStorage.setItem(versionsKey, JSON.stringify(next))
        } catch {
          /* held for this page only */
        }
        set({ versions: next })
      }
      return {
        ...open(key, stepIds),
        outside: 0,
        savedAt: kept(savedKey, (t) => (Number(t) > 0 ? Number(t) : null)),
        versions: kept(versionsKey, parseVersions),
        keep,
        patch: (step, p) => write(mergeStep(get().saved ? read() : memory, step, p)),
        update: (change) => {
          let raw = get().saved ? read() : memory
          const before = readRaw(raw, stepIds)
          const after = change(before)
          for (const [id, step] of Object.entries(after)) if (JSON.stringify(step) !== JSON.stringify(before[id])) raw = mergeStep(raw, id, step)
          write(raw)
        },
        raw: () => (get().saved ? read() : memory),
        load: (file) => {
          const current = get().saved ? read() : memory
          const next = loadedRaw(current, file, stepIds)
          const [was, will] = [readRaw(current, stepIds), readRaw(next, stepIds)]
          for (const id of stepIds) {
            const [a, b] = [was[id], will[id]]
            if (a && JSON.stringify([a.draft, a.levels]) !== JSON.stringify([b?.draft, b?.levels])) keep(id, 'load')
          }
          write(next, { outside: get().outside + 1 })
        },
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
