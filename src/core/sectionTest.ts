// The end-of-section test: a short quiz of pick-one questions from the DBMS banks for one section of `#practice=exam`, and the same
// questions as a class quiz in lesson mode. Which topics a section draws from is data (src/data/examPrep/sectionTests.ts). The test is
// an ordinary exam of the mock exam page (id `sect-<section>`), so the one-by-one screen, the saved position, the best score and "What
// to review" are that page's. Pure.
import type { ExamBank, BankExam, BankQuestion, Paper } from './examBank'
import { SECTION_NAMES } from './mockReview'
import { packItemKey } from './lessonPack'
import { SECTION_TESTS, type SectionTestDef, type SectionTestTopic } from '../data/examPrep/sectionTests'
import { SUBSECTION_DEFS } from '../data/examPrep/subsectionDefs'
import { CLASS_PARTS } from '../data/examPrep/classLesson'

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

/** The address of a section's test inside the practice page (the rail stays, the tasks give way): `#practice=exam&at=<last part>&test=1&seed=<n>`, `&retry=1` for "Retry wrong only". */
export const inlineTestHash = (sectionId: string, seed = 1, retry = false): string => `#practice=exam&at=${lastPartOf(sectionId)}&test=1&seed=${seed}${retry ? '&retry=1' : ''}`

export interface InlineTest {
  section: string
  seed: number
  retry: boolean
}

/** The test an exam-page address asks for inside the page (`test=1`), or null; the seed defaults to 1 and a bad one is 1. */
export function inlineTestFromHash(hash: string): InlineTest | null {
  const asked = sectionTestFromHash(hash)
  const section = asked && testSectionOf(asked)
  if (!section) return null
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const seed = p.get('seed')
  return { section, seed: seed && /^\d{1,9}$/.test(seed) && Number(seed) > 0 ? Number(seed) : 1, retry: p.get('retry') === '1' }
}

/** The hash without what only a test carries (`test`, `seed`, `retry`): a view of the tasks must not take them along. */
export const hashWithoutTest = (hash: string): string => {
  const rest = hash.replace(/^#/, '').split('&').filter((x) => x && !/^(test|seed|retry)=/i.test(x))
  return rest.length ? '#' + rest.join('&') : ''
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

/** An exam that draws each topic's share of `count` (no timer, one point each); null under MIN_TEST_QUESTIONS. */
function testExam(bank: ExamBank, id: string, title: string, def: SectionTestDef, what: string): SectionTestInfo {
  const have = def.topics.map((t) => bank.questions.filter((q) => q.topic === t.topic && isPick(q)).length)
  const take = shareQuestions(def.count, have)
  const shares = def.topics.map((t, i) => ({ topic: t.topic, available: have[i], take: take[i] }))
  const count = take.reduce((a, b) => a + b, 0)
  const exam: BankExam = {
    id,
    title,
    minutes: 0,
    part: SECTION_TEST_PART,
    draw: shares.filter((s) => s.take > 0).map((s) => ({ kind: 'mcq' as const, count: s.take, points: 1, topics: [s.topic] })),
  }
  const enough = count >= MIN_TEST_QUESTIONS
  const note = !enough ? `There are no test questions for ${what} yet.` : count < def.count ? `Only ${count} test questions for ${what} so far (${def.count} are planned).` : null
  return { exam: enough ? exam : null, count, wanted: def.count, shares, note }
}

const NO_TEST: SectionTestInfo = { exam: null, count: 0, wanted: 0, shares: [], note: null }
const sectionTitle = (sectionId: string) => {
  const name = SECTION_NAMES[sectionId]
  return name ? `Test: section ${name[0]}, ${name[1]}` : `Test: ${sectionId}`
}

/** The test of a section for a bank. Empty when the section has no test or the bank no question. */
export function sectionTest(bank: ExamBank, sectionId: string, def: SectionTestDef | undefined = SECTION_TESTS[sectionId]): SectionTestInfo {
  return def ? testExam(bank, sectionTestExamId(sectionId), sectionTitle(sectionId), def, 'this section') : NO_TEST
}

// ------------------------------------------------------------------ the class test: the same, for the topics of today's class only

export const CLASS_TEST_PREFIX = 'class-'
export const isClassExam = (examId: string | null | undefined): boolean => !!examId?.startsWith(CLASS_TEST_PREFIX)
/** Stands for "the section" in What to review of a class test (its parts may be in two sections). */
export const CLASS_REVIEW = 'class'
/** One id per choice of parts (FNV-1a), so another class is another test, best score and room. */
export function classTestExamId(parts: readonly string[] = CLASS_PARTS): string {
  let h = 0x811c9dc5
  for (const c of [...new Set(parts)].join(',')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return CLASS_TEST_PREFIX + h.toString(36)
}
/** The section the class is in (of the last part that has one): where the fallback test comes from. */
export const classSectionOf = (parts: readonly string[] = CLASS_PARTS): string | null => [...parts].reverse().map(testSectionOf).find(Boolean) ?? null
/** The section tests' topics that are taught in one of `parts`, each once. */
export function classTopics(parts: readonly string[] = CLASS_PARTS): SectionTestTopic[] {
  const out = new Map<string, SectionTestTopic>()
  for (const t of Object.values(SECTION_TESTS).flatMap((d) => d.topics)) if (parts.includes(t.part) && !out.has(t.topic)) out.set(t.topic, t)
  return [...out.values()]
}

/** The class quiz's test: only the topics of the class parts; when the banks have too few of those, the whole section's test. */
export function classTest(bank: ExamBank, parts: readonly string[] = CLASS_PARTS): SectionTestInfo {
  const section = classSectionOf(parts)
  const full = section ? SECTION_TESTS[section] : undefined
  const id = classTestExamId(parts)
  const names = [...new Set(parts)].flatMap((p) => partTitleOf(p)?.split(':')[0] ?? [])
  const own = testExam(bank, id, `Class test: ${names.join(', ')}`, { count: full?.count ?? 7, topics: classTopics(parts) }, "today's topics")
  if (own.exam || !full || !section) return own
  return testExam(bank, id, sectionTitle(section), full, 'this section')
}

const addExams = (bank: ExamBank, found: (BankExam | null)[]): ExamBank => {
  const exams = found.flatMap((e) => (e && !bank.exams.some((x) => x.id === e.id) ? [e] : []))
  return exams.length ? { ...bank, exams: [...bank.exams, ...exams] } : bank
}

/** The bank with the tests of every section that has one, and the class test, added to its exams (the page's bank; the files stay as they are). */
export const withSectionTests = (bank: ExamBank): ExamBank => addExams(bank, [...Object.keys(SECTION_TESTS).map((s) => sectionTest(bank, s).exam), classTest(bank).exam])

export interface SectionReviewLink {
  label: string
  href: string
}

/** Where a missed question's topic is taught: its part of the section, then the "Go deeper" step. `stepTitle` finds a step's title. */
export function sectionReviewLinks(sectionId: string, topic: string, partTitle: (partId: string) => string | undefined, stepTitle: (stepId: string) => string | undefined): SectionReviewLink[] {
  // a class test: the class's own topics first; then (its fallback) the section's
  const topics = sectionId === CLASS_REVIEW ? [...classTopics(), ...(SECTION_TESTS[classSectionOf() ?? '']?.topics ?? [])] : SECTION_TESTS[sectionId]?.topics
  const t = topics?.find((x) => x.topic === topic)
  if (!t) return []
  const out: SectionReviewLink[] = [{ label: `${testSectionOf(t.part) === t.part ? 'Section' : 'Part'}: ${partTitle(t.part) ?? t.part}`, href: `#practice=exam&at=${t.part}` }]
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
export function classPackText(bank: ExamBank, paper: Paper, sectionId: string, seed: number, as?: { id: string; title: string }): { id: string; text: string; count: number } {
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  const name = SECTION_NAMES[sectionId]
  const questions = paper.items.flatMap((it, i) => {
    const q = byId.get(it.id)
    if (!q || (!q.options && q.kind !== 'tf')) return []
    // a true/false question is a two-option one for a phone: A = True, B = False
    const options = q.kind === 'tf' ? [{ text: 'True', right: q.answer === true, why: undefined as string | undefined }, { text: 'False', right: q.answer === false, why: undefined as string | undefined }] : it.order.map((oi) => q.options![oi])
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
  const own = isClassExam(paper.examId) // a class test keeps its own id and title: another room than the section's test
  const id = as?.id ?? (own ? `${paper.examId}-${seed}`.slice(0, 32) : classPackId(sectionId, seed))
  const title = as?.title ?? (own ? bank.exams.find((e) => e.id === paper.examId)?.title ?? 'Class test' : name ? `Section ${name[0]} test: ${name[1]}` : `Section test: ${sectionId}`)
  const text = JSON.stringify({ format: 'quaera-lesson-pack', version: 1, id, title, author: 'Quaera Lab', questions })
  return { id, text, count: questions.length }
}

/** The lesson address of the class quiz: the pack's questions in order, then the results slide. */
export function classQuizHash(packId: string, count: number): string {
  const items = Array.from({ length: count }, (_, i) => packItemKey(packId, i + 1))
  return `#lesson=sql&plan=${[...items, 'r'].join(',')}`
}
