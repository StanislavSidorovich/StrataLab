// "Try it" answered by choosing (Theory in short): some parts of the task take a choice from a short list in each group
// ("Phase", "Task"), the others stay on paper. Pure TypeScript; tests/shortPick.test.ts.

import { hashString, mulberry32 } from './examBank'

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
  /** options are whole sentences: one under another, without the group's name on screen */
  stacked?: boolean
  /** "Show the answer" appears only after Check, so it cannot be read before choosing */
  answerAfterCheck?: boolean
}

/** "part.group" -> the chosen option */
export type Picks = Record<string, string>

export const pickKey = (part: number, group: number) => `${part}.${group}`
export const letterOf = (part: number) => String.fromCharCode(97 + part)

/** A task as written in a content file (src/data/dgShort/tryit.json): every part has one right option. */
export interface PickTask {
  id: string
  title: string
  lead: string
  parts: { text: string; options: string[]; answer: string; why: string }[]
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The options in an order of their own that stays the same for a given seed. */
export function seededOrder<T>(list: readonly T[], seed: string): T[] {
  const rnd = mulberry32(hashString(seed))
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Each part of the task is one group; the order of its options is seeded by the task's id. */
export function pickOfTask(t: PickTask): ShortPick {
  return {
    lead: `<p><b>${esc(t.title)}.</b></p><p>${esc(t.lead)}</p>`,
    stacked: true,
    answerAfterCheck: true,
    parts: t.parts.map((p, i) => ({
      text: esc(p.text),
      why: esc(p.why),
      groups: [{ name: 'Answer', options: seededOrder(p.options, `${t.id}.${i}`), right: [p.answer] }],
    })),
  }
}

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
