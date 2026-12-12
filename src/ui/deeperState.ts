// "Go deeper" on the exam prep page: which blocks are open and at which step, kept for the life of the page (the cards
// of a section come and go as the learner moves between tasks; the block must stay as it was). A hard section opens on
// the first visit, remembered in localStorage (src/core/deeper.ts); a task's "Read why" asks for a step through here.
import { create } from 'zustand'

interface DeeperState {
  /** per section: open or folded; missing until the section's block is first shown */
  open: Record<string, boolean>
  /** per section: the step on show, 0-based */
  at: Record<string, number>
  /** the last "Read why": the block of that section brings itself into sight */
  focus: { sectionId: string; nonce: number } | null
  setOpen: (sectionId: string, open: boolean) => void
  setAt: (sectionId: string, index: number) => void
  /** open the block at a step and ask for it to be brought into sight */
  request: (sectionId: string, index: number) => void
}

export const useDeeper = create<DeeperState>((set) => ({
  open: {},
  at: {},
  focus: null,
  setOpen: (sectionId, open) => set((s) => (s.open[sectionId] === open ? s : { open: { ...s.open, [sectionId]: open } })),
  setAt: (sectionId, index) => set((s) => (s.at[sectionId] === index ? s : { at: { ...s.at, [sectionId]: index } })),
  request: (sectionId, index) =>
    set((s) => ({ open: { ...s.open, [sectionId]: true }, at: { ...s.at, [sectionId]: index }, focus: { sectionId, nonce: (s.focus?.nonce ?? 0) + 1 } })),
}))
