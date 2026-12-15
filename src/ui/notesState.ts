// "Hide notes" of annotated code (src/core/annotated.ts): one choice for every block, remembered in localStorage when it exists.
import { create } from 'zustand'
import { readHideNotes, writeHideNotes } from '../core/annotated'

interface NotesState {
  hidden: boolean
  setHidden: (hidden: boolean) => void
}

export const useNotes = create<NotesState>((set) => ({
  hidden: readHideNotes(),
  setHidden: (hidden) => {
    writeHideNotes(hidden)
    set({ hidden })
  },
}))
