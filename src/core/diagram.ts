// The `diagram` of a read block: boxes (tables) with arrows from the one that refers to the one it refers to. On a wide page the
// boxes stand in columns by level, what is referred to on the left; on a narrow one, or when the references make a ring, in one
// column with the arrows in a margin of their own. Either way no arrow crosses a text. Here: the order of the boxes, their levels,
// the lane of each arrow, the way past a box, and the same picture in words. Pure.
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

/**
 * The columns of the wide picture: first the boxes that refer to nothing, then those that refer only to these, and so on (a box
 * stands one column after the furthest box it refers to). Inside a column the boxes keep their order. null when there is nothing
 * to spread: fewer than two columns, or a ring of references (a box that refers to itself too), which has no first column.
 */
export function diagramLevels(diagram: Diagram): DiagramBox[][] | null {
  const to = new Map<string, string[]>(diagram.boxes.map((b) => [b.id, []]))
  for (const a of diagram.arrows) to.get(a.from)!.push(a.to)
  const level = new Map<string, number>()
  const onTheWay = new Set<string>()
  const of = (id: string): number => {
    const known = level.get(id)
    if (known !== undefined) return known
    if (onTheWay.has(id)) return NaN
    onTheWay.add(id)
    const n = Math.max(0, ...to.get(id)!.map((t) => of(t) + 1))
    onTheWay.delete(id)
    level.set(id, n)
    return n
  }
  const columns: DiagramBox[][] = []
  for (const b of orderedBoxes(diagram.boxes)) {
    const n = of(b.id)
    if (Number.isNaN(n)) return null
    ;(columns[n] ??= []).push(b)
  }
  // fewer arrows cross when a box stands level with what it refers to; a box with a number of its own keeps its place
  for (let n = 1; n < columns.length; n++) {
    if (columns[n].some((b) => b.order !== undefined)) continue
    const row = new Map(columns.slice(0, n).flatMap((c) => c.map((b, i) => [b.id, (i + 0.5) / c.length] as const)))
    const height = (b: DiagramBox) => {
      const at = to.get(b.id)!.flatMap((t) => row.get(t) ?? [])
      return at.reduce((sum, x) => sum + x, 0) / (at.length || 1)
    }
    columns[n] = [...columns[n]].sort((a, b) => height(a) - height(b))
  }
  return columns.length > 1 ? columns : null
}

/**
 * The boxes whose arrows go through each gap between the columns (gap 0 is right of the first column): an arrow turns in the gap
 * left of the box it starts from and, when it goes further, once more in the gap right of the box it ends at.
 */
export function gapTargets(diagram: Diagram, levels: DiagramBox[][]): string[][] {
  const level = new Map(levels.flatMap((c, n) => c.map((b) => [b.id, n])))
  return levels.slice(1).map((_, g) => [...new Set(diagram.arrows.filter((a) => level.get(a.from)! - 1 === g || level.get(a.to) === g).map((a) => a.to))])
}

/** How far apart two level lines of different arrows stay, so that one is not read as the other. */
const APART = 8

/**
 * The height at which a line can pass the boxes standing between its two ends (each given as top and bottom): the one that
 * makes the way from `from` to `to` shortest, clear of every box, and not on top of a line in `taken`. There is always one,
 * under the lowest box.
 */
export function passHeight(from: number, to: number, boxes: { top: number; bottom: number }[], taken: number[] = []): number {
  const tries = [from, to]
  for (const b of boxes) for (let d = 5; d <= 5 + 8 * taken.length; d += 4) tries.push(b.top - d, b.bottom + d)
  const clear = (y: number) => y >= 0 && boxes.every((b) => y <= b.top - 4 || y >= b.bottom + 4) && taken.every((t) => Math.abs(t - y) >= APART)
  const way = (y: number) => Math.abs(y - from) + Math.abs(y - to)
  return tries.filter(clear).sort((a, b) => way(a) - way(b) || b - a)[0] ?? Math.max(...boxes.map((b) => b.bottom), ...taken, from, to) + APART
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
