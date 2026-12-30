// "DG: Theory in short" (`#course=dg&theory=<chapter>&tab=<tab>`, src/ui/CourseTheory.tsx): one chapter per session of a Data
// Governance course, on the screen shared with the other courses (src/core/dmShort.ts). Unofficial, in our own words with our
// own examples: no course cases, exercises or slide text.
// The texts are not written yet: every chapter below is a placeholder. To fill one in, replace its `placeholder(n)` with a
// full ShortChapter, as in src/data/bpmShort/chapters.ts; keep `id` (ch1 to ch6, the mock exam links to them) and `links`.
// Figures: figures/<name>.svg, placed with `<!--fig:name-->`.
import { DG_CHAPTER_TITLES } from '../../core/dgExam'
import type { ShortChapter } from '../../core/dmShort'

const placeholder = (n: number): ShortChapter => ({
  id: `ch${n}`,
  num: String(n),
  title: DG_CHAPTER_TITLES[n - 1],
  minutes: 1,
  ideasLabel: 'Main ideas',
  ideas: `<p><b>This chapter is being written.</b> It is session ${n} of the course: ${DG_CHAPTER_TITLES[n - 1]}. The mock exam and the chapter test already work, with temporary sample questions.</p>`,
  topics: [],
  mix: [{ a: 'Placeholder', x: 'Pairs that are easy to mix up will stand here.', b: 'Placeholder', y: 'Not written yet.' }],
  question: 'A task for this chapter will stand here.',
  answer: 'Not written yet.',
  also: [],
  links: [{ topic: `ch${n}`, name: `Test yourself: Chapter ${n} questions` }],
})

export const CHAPTERS: ShortChapter[] = DG_CHAPTER_TITLES.map((_, i) => placeholder(i + 1))
