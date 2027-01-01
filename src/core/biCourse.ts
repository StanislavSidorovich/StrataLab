// Business Intelligence, the fifth course: what its screens share. The chapter titles come with the theory
// (src/data/biShort/titles.json, written by `npm run bi:theory`). Its mock papers are the ordinary presets of 10, 20 and 30
// questions (src/core/mockPreset.ts): the format of the real exam has not been announced, so none is called exam-like.
import titles from '../data/biShort/titles.json' with { type: 'json' }

export const BI_CHAPTER_TITLES: readonly string[] = titles
export const BI_CHAPTER_NAMES: Record<string, string> = Object.fromEntries(titles.map((t, i) => [`ch${i + 1}`, `Chapter ${i + 1}: ${t}`]))

export const BI_NO_FORMAT = 'The format of the real exam has not been announced. These papers are practice, not a copy of it.'
/** The paper of 30 questions, where the other courses have their exam format. */
export const BI_LONG_TITLE = 'Long paper'
/** The share of "select all that apply" on a paper, as in the bank (4 of each chapter's 20). */
export const BI_MULTI_SHARE = 0.2
