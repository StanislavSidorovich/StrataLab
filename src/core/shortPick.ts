// "Try it" answered by choosing (Theory in short): some parts of the task take a choice from a short list in each group
// ("Phase", "Task"), the others stay on paper. Pure TypeScript; tests/shortPick.test.ts.

export interface PickGroup {
  name: string
  options: string[]
  /** more than one when either is a fair answer */
  right: string[]
}

export interface PickPart {
  /** our own HTML */
  text: string
  /** one line shown after Check */
  why?: string
  /** none: a part to solve on paper, only "Show the answer" covers it */
  groups?: PickGroup[]
}

export interface ShortPick {
  lead: string
  parts: PickPart[]
  /** a fold that opens what was on an earlier screen */
  help?: { label: string; html: string }
}

/** "part.group" -> the chosen option */
export type Picks = Record<string, string>

export const pickKey = (part: number, group: number) => `${part}.${group}`
export const letterOf = (part: number) => String.fromCharCode(97 + part)

/** What still has no choice, as "a) phase". A group with one choice to make in the part is named by the letter alone. */
export function missingPicks(parts: PickPart[], picks: Picks): string[] {
  return parts.flatMap((p, i) =>
    (p.groups ?? []).flatMap((g, k) =>
      picks[pickKey(i, k)] ? [] : [p.groups!.length > 1 ? `${letterOf(i)}) ${g.name.toLowerCase()}` : `${letterOf(i)})`],
    ),
  )
}

export interface PartResult {
  right: boolean
  /** one flag per group */
  groups: boolean[]
}

/** One result per part, null for a part without choices. */
export function checkPicks(parts: PickPart[], picks: Picks): (PartResult | null)[] {
  return parts.map((p, i) => {
    if (!p.groups) return null
    const groups = p.groups.map((g, k) => g.right.includes(picks[pickKey(i, k)]))
    return { right: groups.every(Boolean), groups }
  })
}
