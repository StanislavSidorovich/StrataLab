// A long section cut into parts (7.1, 7.2 …): each part is a topic of its own on the exam prep page, with its own card, notes,
// examples, tasks and progress. The cut is in subsectionDefs.ts; this makes the sections the page shows from it.
import { tasksOf, type PracticeBlock, type PracticeSection } from '../practiceBook'
import { SUBSECTION_DEFS, type SubDef } from './subsectionDefs'

/**
 * The sections as the page shows them: a section with a cut is replaced by its parts, in order, the others stay. A part is the
 * section (its number, coverage, heading) with its own id, title and blocks. The first part carries the section's `introduces`.
 * A task the cut does not name stays in the first part, so nothing is lost.
 */
export function expandSubsections(sections: readonly PracticeSection[], defs: Record<string, SubDef[]> = SUBSECTION_DEFS): PracticeSection[] {
  return sections.flatMap((s) => {
    const cut = defs[s.id]
    if (!cut?.length) return [s]
    const owner = new Map<string, number>()
    cut.forEach((d, i) => d.taskIds.forEach((id) => owner.set(id, i)))
    // each block goes with the next task after it (the notes and examples that introduce it); what has no task after it, with the last part
    const part: number[] = []
    let next = cut.length - 1
    for (let i = s.blocks.length - 1; i >= 0; i--) {
      const b = s.blocks[i]
      if (b.kind === 'task') next = owner.get(b.id) ?? 0
      part[i] = next
    }
    return cut.map((d, k): PracticeSection => {
      const { introduces, ...rest } = s
      const blocks: PracticeBlock[] = s.blocks.filter((_, i) => part[i] === k)
      return { ...rest, ...(k === 0 && introduces ? { introduces } : {}), id: d.id, title: d.title, parent: s.id, parentTitle: s.title, sub: k + 1, blocks }
    })
  })
}

/** The parts of a section, or [] for a section that is not cut. */
export const partsOf = (all: readonly PracticeSection[], sectionId: string) => all.filter((s) => s.parent === sectionId)

/** A section's solved count over its parts: the parts' task ids in one list. */
export const partTaskIds = (parts: readonly PracticeSection[]) => parts.flatMap((p) => tasksOf(p).map((t) => t.id))
