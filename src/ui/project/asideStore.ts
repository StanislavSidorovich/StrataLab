// What stands beside the code while it is written: the tables of the rule (nothing chosen) or the skeleton of a trigger.
// Kept in this browser; where it keeps nothing it lasts as long as the page.
import { create } from 'zustand'

export type Aside = 'skeleton' | null
const KEY = 'stratalab.project-aside.v1'

const load = (): Aside => {
  try {
    return localStorage.getItem(KEY) === 'skeleton' ? 'skeleton' : null
  } catch {
    return null
  }
}

export const useAside = create<{ aside: Aside; toggle: (a: Exclude<Aside, null>) => void }>((set, get) => ({
  aside: load(),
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
