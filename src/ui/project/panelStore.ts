// The "Data" panel of a project step: open or not, its tab and width (kept in this browser; where it keeps nothing they last as
// long as the page), and the rows of the time line the student is looking at now.
import { create } from 'zustand'

export type PanelTab = 'data' | 'rule' | 'recipes'
export const PANEL_MIN = 360
export const PANEL_MAX = 760
const KEY = 'stratalab.project-panel.v1'

interface Kept {
  open: boolean
  tab: PanelTab
  width: number
}

const clamp = (w: number) => Math.min(PANEL_MAX, Math.max(PANEL_MIN, Math.round(w)))

function load(): Kept {
  const first: Kept = { open: false, tab: 'data', width: 480 }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Kept> | null
    return {
      open: saved?.open === true,
      tab: saved?.tab === 'rule' || saved?.tab === 'recipes' ? saved.tab : first.tab,
      width: typeof saved?.width === 'number' ? clamp(saved.width) : first.width,
    }
  } catch {
    return first
  }
}

interface Panel extends Kept {
  focus: string[]
  set: (part: Partial<Kept>) => void
  look: (refs: string[]) => void
}

export const useDataPanel = create<Panel>((set, get) => ({
  ...load(),
  focus: [],
  set: (part) => {
    set(part.width === undefined ? part : { ...part, width: clamp(part.width) })
    const { open, tab, width } = get()
    try {
      localStorage.setItem(KEY, JSON.stringify({ open, tab, width }))
    } catch {
      /* not kept */
    }
  },
  look: (refs) => {
    if (refs.join() !== get().focus.join()) set({ focus: refs })
  },
}))
