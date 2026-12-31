// "Theory in short" of the Data Mining course (`#course=dm&theory=<chapter>&tab=<tab>`): nine chapters, a row of tabs in each.
// Texts and figures: src/data/dmShort/ (written by scripts/dm-short-build.py); screen: src/ui/DmTheory.tsx.
// Pure TypeScript; tests/dmShort.test.ts.
import type { ShortPick } from './shortPick'

export interface ShortTopic {
  id: string
  label: string
  title: string
  /** our own HTML; `<!--fig:name-->` stands for src/data/dmShort/figures/name.svg */
  html: string
}

export interface ShortChapter {
  /** the course's chapter (bank part) id */
  id: string
  title: string
  /** the chapter's number in the list when it is not its place (BPM: "3a", "3b") */
  num?: string
  minutes: number
  /** shown instead of `minutes` where the reading time is a choice (DG "Exam sprint": "30-60 min") */
  time?: string
  ideas: string
  topics: ShortTopic[]
  mix: { a: string; x: string; b: string; y: string }[]
  /** above the mix-ups table: what the table is, and a scheme if it needs one */
  mixIntro?: string
  /** beside the task: what to remember to solve it, with an example of its own */
  reminder?: string
  /** the reminder says what the answers are: shown with them, after Check, not beside the task */
  reminderAfter?: boolean
  question: string
  answer: string
  /** the same task answered by choosing (src/core/shortPick.ts); `question` stays for the print */
  pick?: ShortPick
  /** more tasks under the first one */
  extraTasks?: { question: string; answer: string; pick?: ShortPick }[]
  /** the first tab's name; "Four ideas" when not given */
  ideasLabel?: string
  also: { term: string; text: string }[]
  /** on the last tab, above the one-liners: what needs a table or a calculation of its own */
  extra?: string
  /** a page after the chapters (DG "Exam sprint"): only its `ideas` text, no tabs, not counted as a chapter */
  single?: boolean
  /** bank topic ids */
  links: { topic: string; name: string }[]
}

export interface ShortTab {
  id: string
  label: string
}

export const tabsOf = (c: ShortChapter): ShortTab[] => c.single ? [{ id: 'ideas', label: c.ideasLabel ?? c.title }] : [
  { id: 'ideas', label: c.ideasLabel ?? 'Four ideas' },
  ...c.topics.map((t) => ({ id: t.id, label: t.label })),
  { id: 'mix', label: 'Mix-ups' },
  { id: 'try', label: 'Try it' },
  { id: 'more', label: 'Also & more' },
]

export interface ShortPlace {
  chapter: number
  tab: number
  /** what the address asked for and the section does not have; the start is shown then */
  unknown?: { what: 'chapter' | 'tab'; value: string }
}

/** `theory`: a chapter id, or `1` for the start. An unknown chapter opens the first one, an unknown tab the chapter's first. */
export function placeOf(chapters: ShortChapter[], theory: string, tab?: string): ShortPlace {
  const chapter = theory === '1' ? 0 : chapters.findIndex((c) => c.id === theory)
  if (chapter < 0) return { chapter: 0, tab: 0, unknown: { what: 'chapter', value: theory } }
  if (!tab) return { chapter, tab: 0 }
  const at = tabsOf(chapters[chapter]).findIndex((t) => t.id === tab)
  return at < 0 ? { chapter, tab: 0, unknown: { what: 'tab', value: tab } } : { chapter, tab: at }
}

/** The place `step` (1 or -1) away: the next tab, or the neighbouring chapter's first / last one; null past either end. */
export function stepFrom(chapters: ShortChapter[], at: { chapter: number; tab: number }, step: 1 | -1): { chapter: number; tab: number } | null {
  const tab = at.tab + step
  if (tab >= 0 && tab < tabsOf(chapters[at.chapter]).length) return { chapter: at.chapter, tab }
  const chapter = at.chapter + step
  if (chapter < 0 || chapter >= chapters.length) return null
  return { chapter, tab: step === 1 ? 0 : tabsOf(chapters[chapter]).length - 1 }
}

export const SHORT_KEY = 'stratalab.dm-short.v1'

/** chapter id -> the tabs that have been on screen. Anything unreadable is nothing read. */
export type ShortSeen = Record<string, string[]>

export function parseSeen(raw: string | null | undefined): ShortSeen {
  try {
    const v: unknown = JSON.parse(raw ?? '')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter(([, t]) => Array.isArray(t)).map(([k, t]) => [k, (t as unknown[]).filter((x): x is string => typeof x === 'string')]))
  } catch {
    return {}
  }
}

/** The same object when the tab was seen already. */
export function markSeen(seen: ShortSeen, chapter: string, tab: string): ShortSeen {
  return seen[chapter]?.includes(tab) ? seen : { ...seen, [chapter]: [...(seen[chapter] ?? []), tab] }
}

/** A chapter is read when every one of its tabs has been on screen. */
export const isRead = (seen: ShortSeen, c: ShortChapter): boolean => tabsOf(c).every((t) => seen[c.id]?.includes(t.id))

/** How many chapters the list holds: a chapter in two parts (BPM "3a", "3b") is one. */
export const chapterCount = (chapters: readonly { num?: string | number; single?: boolean }[]): number =>
  new Set(chapters.filter((c) => !c.single).map((c, i) => (c.num === undefined ? `#${i}` : String(parseInt(String(c.num), 10))))).size
