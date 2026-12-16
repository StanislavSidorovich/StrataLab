// The end-of-section test: a short quiz of pick-one questions from the DBMS banks for one section of `#practice=exam`, and the same
// questions as a class quiz in lesson mode. Which topics a section draws from is data (src/data/examPrep/sectionTests.ts). The test is
// an ordinary exam of the mock exam page (id `sect-<section>`), so the one-by-one screen, the saved position, the best score and "What
// to review" are that page's. Pure.
import type { ExamBank, BankExam, BankQuestion, Paper } from './examBank'
import { SECTION_NAMES } from './mockReview'
import { packItemKey } from './lessonPack'
import { SECTION_TESTS, type SectionTestDef } from '../data/examPrep/sectionTests'
import { SUBSECTION_DEFS } from '../data/examPrep/subsectionDefs'

/** A test with fewer questions than this is not offered at all. */
export const MIN_TEST_QUESTIONS = 5
export const SECTION_TEST_PREFIX = 'sect-'
export const SECTION_TEST_PART = 'sections'

export const sectionTestExamId = (sectionId: string): string => SECTION_TEST_PREFIX + sectionId
/** The section a test exam id belongs to, or null for any other exam. */
export const sectionOfExam = (examId: string | null | undefined): string | null => (examId?.startsWith(SECTION_TEST_PREFIX) ? examId.slice(SECTION_TEST_PREFIX.length) || null : null)
/** The address of a section's test (a seed names the set of questions; 1 is the first). */
export const sectionTestHash = (sectionId: string, seed = 1): string => `#mock=dbms&exam=${sectionTestExamId(sectionId)}&seed=${seed}`
/** The part (or the section) a test is offered at the end of: where "Back to the section" goes. */
export const lastPartOf = (sectionId: string): string => SUBSECTION_DEFS[sectionId]?.at(-1)?.id ?? sectionId
/** The section page a test came from. */
export const sectionPageHash = (sectionId: string): string => `#practice=exam&at=${lastPartOf(sectionId)}`
/** The title of a part, or of a section that is not cut. */
export const partTitleOf = (id: string): string | undefined => Object.values(SUBSECTION_DEFS).flat().find((d) => d.id === id)?.title ?? (SECTION_NAMES[id] ? SECTION_NAMES[id][1] : undefined)

/** `&test=1` on a section address (`#practice=exam&section=procedures&test=1`): the section the test is asked for, or null. */
export function sectionTestFromHash(hash: string): string | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (p.get('practice') !== 'exam' || p.get('test') !== '1') return null
  const section = p.get('section') ?? p.get('at')
  return section && /^[a-z0-9-]{1,40}$/.test(section) ? section : null
}

/** The section's id as a section of the test list: a part's id (`procedures-vars`) belongs to its section (`procedures`). */
export const testSectionOf = (id: string): string | null => (Object.hasOwn(SECTION_TESTS, id) ? id : Object.keys(SECTION_TESTS).find((s) => id.startsWith(`${s}-`)) ?? null)

export interface TopicShare {
  topic: string
  available: number
  take: number
}

export interface SectionTestInfo {
  exam: BankExam | null
  /** how many questions the banks can give (under MIN_TEST_QUESTIONS there is no exam) */
  count: number
  wanted: number
  shares: TopicShare[]
  /** said on the page when the banks hold fewer than wanted */
  note: string | null
}

/** Shares `count` over the topics one at a time in their order, never above what a topic has; what a topic cannot give goes to the next. */
export function shareQuestions(count: number, available: readonly number[]): number[] {
  const take = available.map(() => 0)
  let left = Math.min(count, available.reduce((a, b) => a + b, 0))
  while (left > 0) {
    let moved = false
    for (let i = 0; i < available.length && left > 0; i++) {
      if (take[i] < available[i]) {
        take[i]++
        left--
        moved = true
      }
    }
    if (!moved) break
  }
  return take
}

const isPick = (q: BankQuestion) => q.kind === 'mcq' && !!q.options && q.options.length >= 2 && q.options.length <= 4

/** The test of a section for a bank: an exam that draws each topic's share (no timer, one point each). Empty when the section has no test or the bank no question. */
export function sectionTest(bank: ExamBank, sectionId: string, def: SectionTestDef | undefined = SECTION_TESTS[sectionId]): SectionTestInfo {
  if (!def) return { exam: null, count: 0, wanted: 0, shares: [], note: null }
  const have = def.topics.map((t) => bank.questions.filter((q) => q.topic === t.topic && isPick(q)).length)
  const take = shareQuestions(def.count, have)
  const shares = def.topics.map((t, i) => ({ topic: t.topic, available: have[i], take: take[i] }))
  const count = take.reduce((a, b) => a + b, 0)
  const name = SECTION_NAMES[sectionId]
  const exam: BankExam = {
    id: sectionTestExamId(sectionId),
    title: name ? `Test: section ${name[0]}, ${name[1]}` : `Test: ${sectionId}`,
    minutes: 0,
    part: SECTION_TEST_PART,
    draw: shares.filter((s) => s.take > 0).map((s) => ({ kind: 'mcq' as const, count: s.take, points: 1, topics: [s.topic] })),
  }
  const enough = count >= MIN_TEST_QUESTIONS
  const note = !enough ? 'There are no test questions for this section yet.' : count < def.count ? `Only ${count} test questions for this section so far (${def.count} are planned).` : null
  return { exam: enough ? exam : null, count, wanted: def.count, shares, note }
}

/** The bank with the tests of every section that has one added to its exams (the page's bank; the files stay as they are). */
export function withSectionTests(bank: ExamBank): ExamBank {
  const exams = Object.keys(SECTION_TESTS).flatMap((s) => {
    const e = sectionTest(bank, s).exam
    return e && !bank.exams.some((x) => x.id === e.id) ? [e] : []
  })
  return exams.length ? { ...bank, exams: [...bank.exams, ...exams] } : bank
}

export interface SectionReviewLink {
  label: string
  href: string
}

/** Where a missed question's topic is taught: its part of the section, then the "Go deeper" step. `stepTitle` finds a step's title. */
export function sectionReviewLinks(sectionId: string, topic: string, partTitle: (partId: string) => string | undefined, stepTitle: (stepId: string) => string | undefined): SectionReviewLink[] {
  const t = SECTION_TESTS[sectionId]?.topics.find((x) => x.topic === topic)
  if (!t) return []
  const out: SectionReviewLink[] = [{ label: `${t.part === sectionId ? 'Section' : 'Part'}: ${partTitle(t.part) ?? t.part}`, href: `#practice=exam&at=${t.part}` }]
  if (t.step) out.push({ label: `Go deeper: ${stepTitle(t.step) ?? t.step}`, href: `#practice=exam&at=${t.part}&deeper=${t.step}` })
  return out
}

/** `deeper=<step id>` of an address, or null. */
export const deeperFromHash = (hash: string): string | null => {
  const v = new URLSearchParams(hash.replace(/^#/, '')).get('deeper')
  return v && /^[a-z0-9-]{1,60}$/.test(v) ? v : null
}

// ------------------------------------------------------------------ the class quiz

/** The id of the question pack a section test's paper becomes: one per section and set of questions, so the same test is the same room. */
export const classPackId = (sectionId: string, seed: number): string => `${SECTION_TEST_PREFIX}${sectionId}-${seed}`.slice(0, 32)

function tableText(q: BankQuestion): string {
  if (!q.table) return ''
  return [q.table.caption ?? '', q.table.columns.join(' | '), ...q.table.rows.map((r) => r.map((v) => (v === null ? 'NULL' : String(v))).join(' | '))].filter(Boolean).join('\n')
}

/** The paper's questions as a lesson question pack (text of a `*.lesson-pack.json`), options in the order the paper shows them, so a phone's letter is the self-test's letter. */
export function classPackText(bank: ExamBank, paper: Paper, sectionId: string, seed: number): { id: string; text: string; count: number } {
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  const name = SECTION_NAMES[sectionId]
  const questions = paper.items.flatMap((it, i) => {
    const q = byId.get(it.id)
    if (!q || !q.options) return []
    const options = it.order.map((oi) => q.options![oi])
    const table = tableText(q)
    const question = [q.stem, table, q.code ?? ''].filter(Boolean).join('\n\n')
    return [
      {
        id: `q${i + 1}-${q.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}`.slice(0, 40),
        topic: bank.topics.find((t) => t.id === q.topic)?.title ?? q.topic,
        level: q.level === 'basic' ? 'easy' : q.level === 'exam' ? 'hard' : 'medium',
        question,
        right: Math.max(0, options.findIndex((o) => o.right)),
        why: q.why ?? '',
        options: options.map((o) => ({ text: o.text.trim().slice(0, 1000), why: o.why ?? '' })),
      },
    ]
  })
  const id = classPackId(sectionId, seed)
  const text = JSON.stringify({ format: 'quaera-lesson-pack', version: 1, id, title: name ? `Section ${name[0]} test: ${name[1]}` : `Section test: ${sectionId}`, author: 'Quaera Lab', questions })
  return { id, text, count: questions.length }
}

/** The lesson address of the class quiz: the pack's questions in order, then the results slide. */
export function classQuizHash(packId: string, count: number): string {
  const items = Array.from({ length: count }, (_, i) => packItemKey(packId, i + 1))
  return `#lesson=sql&plan=${[...items, 'r'].join(',')}`
}
