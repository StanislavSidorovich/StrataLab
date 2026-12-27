import { create } from 'zustand'
import { parseStageLook, type StageLook } from '../../core/stageLook'

const KEY = 'stratalab.project-look.v1'

function load(): StageLook {
  try {
    return parseStageLook(localStorage.getItem(KEY))
  } catch {
    return parseStageLook(null)
  }
}

export const useStageLook = create<StageLook & { set: (part: Partial<StageLook>) => void }>((set, get) => ({
  ...load(),
  set: (part) => {
    set(part)
    const { color, strength, focus } = get()
    try {
      localStorage.setItem(KEY, JSON.stringify({ color, strength, focus }))
    } catch {
      /* not kept */
    }
  },
}))
