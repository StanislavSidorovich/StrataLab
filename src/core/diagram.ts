// The `diagram` of a read block: boxes (tables) with arrows from the one that refers to the one it refers to. Drawn as one column
// of boxes with the arrows in a margin of their own, so no arrow ever crosses a text. Here: the order of the boxes, the lane of
// each arrow, and the same picture in words. Pure.
import type { Diagram, DiagramBox } from '../data/triggerProject/types'

/** Boxes with a number come in its order ("filled 1st, 2nd…"), the others after them as written. */
export const orderedBoxes = (boxes: DiagramBox[]): DiagramBox[] => [...boxes].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || 0)

/** The arrows into one box share a lane. Lane 0 is next to the boxes and goes to the arrows that travel least, so fewer cross. */
export function arrowLanes(diagram: Diagram): Map<string, number> {
  const at = new Map(orderedBoxes(diagram.boxes).map((b, i) => [b.id, i]))
  const reach = new Map<string, number>()
  for (const a of diagram.arrows) {
    if (a.from === a.to) continue
    reach.set(a.to, Math.max(reach.get(a.to) ?? 0, Math.abs(at.get(a.from)! - at.get(a.to)!)))
  }
  return new Map([...reach].sort((a, b) => a[1] - b[1] || at.get(a[0])! - at.get(b[0])!).map(([to], lane) => [to, lane]))
}

export function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${tail}`
}

/** One sentence per box, for a screen reader. */
export function diagramWords(diagram: Diagram): string[] {
  const title = new Map(diagram.boxes.map((b) => [b.id, b.title]))
  return orderedBoxes(diagram.boxes).map((b) => {
    const out = diagram.arrows.filter((a) => a.from === b.id).map((a) => `${a.to === b.id ? 'itself' : title.get(a.to)}${a.label ? ` (${a.label})` : ''}`)
    return [
      `${b.title}${b.order ? `, filled ${ordinal(b.order)}` : ''}.`,
      b.about,
      b.rows?.length ? `In it: ${b.rows.join(', ')}.` : '',
      out.length ? `Refers to ${out.join(', ')}.` : '',
    ].filter(Boolean).join(' ')
  })
}
