// What stands beside the code while it is written: the tables of the rule (nothing chosen) the skeleton of a trigger or the picture of
// the tables, with the box the cursor's alias stands for.
// Kept in this browser; where it keeps nothing it lasts as long as the page.
import { create } from 'zustand'

export type Aside = 'skeleton' | 'tables' | null
/** the box of the picture, and its column, that the cursor in the code points at */
export type Lit = { box: string; column?: string } | null
const KEY = 'stratalab.project-aside.v1'

const load = (): Aside => {
  try {
    const kept = localStorage.getItem(KEY)
    return kept === 'skeleton' || kept === 'tables' ? kept : null
  } catch {
    return null
  }
}

export const useAside = create<{ aside: Aside; lit: Lit; toggle: (a: Exclude<Aside, null>) => void; point: (lit: Lit) => void }>((set, get) => ({
  aside: load(),
  lit: null,
  point: (lit) => {
    if (lit?.box !== get().lit?.box || lit?.column !== get().lit?.column) set({ lit })
  },
  toggle: (a) => {
    const aside = get().aside === a ? null : a
    set({ aside })
    try {
      localStorage.setItem(KEY, aside ?? '')
    } catch {
      /* not kept */
    }
  },
}))
