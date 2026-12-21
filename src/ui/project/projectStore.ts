// What the project page keeps between visits (localStorage): drafts, passed code, hints opened, the Guess first answers. Without
// localStorage (a private window, blocked storage) it lasts until the page is closed, and the page says so.
import { create } from 'zustand'
import { KAYAKS } from '../../data/triggerProject/kayaks'
import { readProgress, type Progress, type StepProgress } from '../../core/triggerProject'

export const PROJECT_KEY = 'stratalab.project-kayaks.v1'

function load(): { progress: Progress; saved: boolean } {
  try {
    const text = localStorage.getItem(PROJECT_KEY)
    localStorage.setItem(PROJECT_KEY, text ?? '{}')
    return { progress: readProgress(text, KAYAKS.steps.map((s) => s.id)), saved: true }
  } catch {
    return { progress: {}, saved: false }
  }
}

interface ProjectState {
  progress: Progress
  /** false: this browser keeps nothing */
  saved: boolean
  put: (progress: Progress) => void
  patch: (step: string, p: Partial<StepProgress>) => void
}

export const useProject = create<ProjectState>((set, get) => ({
  ...load(),
  put: (progress) => {
    let saved = true
    try {
      localStorage.setItem(PROJECT_KEY, JSON.stringify(progress))
    } catch {
      saved = false
    }
    set({ progress, saved })
  },
  patch: (step, p) => get().put({ ...get().progress, [step]: { ...get().progress[step], ...p } }),
}))
