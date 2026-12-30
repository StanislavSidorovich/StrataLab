// The Data Governance bank import (`npm run dg:bank -- <file>`): a source file of questions and cases becomes
// src/data/examBanks/dg.bank.json. The import checks the source and changes only its shape; wording is never edited.
// `sourceRef` of the source is a note for the authors: the public bank gets "Session N" instead. Pure TypeScript.
//
// Source: { "topics"?: [{ id, title, session }],
//           "questions": [{ id, part: "A"|"B", session: 1..6, topic, kind: "mcq"|"multi", level, stem, options: [{ text, right?, why }], why, source, sourceRef }],
//           "cases": [{ id, title, text: [..], table?: { caption?, columns, rows }, questions: [the same, part "C"] }] }
// `topic` is a topic id of `topics` when the file has that list; without it the topics are the names the questions use,
// titled by `DG_TOPIC_TITLES`. A name used in a later session too becomes a topic of its own there (`<id>-s2`).
import { DG_CHAPTER_TITLES, type DgPart } from './dgExam'
import type { BankCase, BankOption, BankQuestion, BankTopic, ExamBank, QuestionLevel } from './examBank'

export interface DgSourceQuestion {
  id: string
  part: DgPart
  session: number
  topic: string
  kind: 'mcq' | 'multi'
  level: QuestionLevel
  stem: string
  options: BankOption[]
  why: string
  source: string
  sourceRef?: string
}

export interface DgSource {
  topics?: { id: string; title: string; session: number }[]
  questions: DgSourceQuestion[]
  cases: (BankCase & { questions: DgSourceQuestion[] })[]
}

export function parseDgSource(text: string): DgSource {
  const body = text.replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  if (!body) throw new Error('The source file is empty.')
  let raw: DgSource
  try {
    raw = JSON.parse(body) as DgSource
  } catch (e) {
    throw new Error(`The source file is not JSON: ${e instanceof Error ? e.message : e}`)
  }
  if (!Array.isArray(raw?.questions)) throw new Error('The source needs a "questions" list.')
  if (raw.cases !== undefined && !Array.isArray(raw.cases)) throw new Error('"cases" must be a list.')
  return { ...raw, cases: raw.cases ?? [] }
}

const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const nameOf = (s: string) => (/^[a-z0-9-]+$/.test(s) ? s.replace(/^dg-/, '').replace(/-/g, ' ') : s).replace(/^./, (c) => c.toUpperCase())
const idOf = (name: string) => `dg-${slug(name).replace(/^dg-/, '')}`

/** Titles of the topics the question source names by id only. */
export const DG_TOPIC_TITLES: Record<string, string> = {
  'dg-assurance-roles': 'Assurance and roles',
  'dg-complicated-complex': 'Complicated and complex',
  'dg-gov-mgmt-ops': 'Governance, management and operations',
  'dg-value-chain': 'The data-to-value chain',
  'dg-before-ai': 'Foundations before AI',
  'dg-blockers': 'What blocks value',
  'dg-value-creation': 'Value creation',
  'dg-decision-rights': 'Decision rights and RACI',
  'dg-nested-governance': 'Nested governance',
  'dg-operating-models': 'Operating models',
  'dg-principles': 'Principles',
  'dg-apo14': 'APO14 Managed Data',
  'dg-cobit-objectives': 'COBIT objectives',
  'dg-components': 'Governance system components',
  'dg-evidence': 'Evidence',
  'dg-goals-cascade': 'Goals cascade',
  'dg-cobit-dmm': 'From COBIT to DMM',
  'dg-gap-roadmap': 'Gap and roadmap',
  'dg-levels': 'Capability and maturity levels',
  'dg-target-level': 'Target level',
  'dg-glossary': 'Business glossary',
  'dg-governance-management': 'Data governance and data management',
  'dg-metadata': 'Metadata and lineage',
  'dg-three-areas': 'Three process areas',
}

/** Everything wrong with a source, at once; empty when it can be imported. */
export function dgSourceErrors(source: DgSource): string[] {
  const errors: string[] = []
  const known = source.topics && new Map(source.topics.map((t) => [t.id, t] as const))
  const ids = new Set<string>()
  const caseIds = new Set<string>()

  const check = (q: DgSourceQuestion, where: string, inCase: boolean) => {
    if (!q || !text(q.id)) return void errors.push(`${where}: a question has no id.`)
    const e = (m: string) => errors.push(`${q.id}: ${m}`)
    if (ids.has(q.id)) e('duplicate question id.')
    ids.add(q.id)
    if (inCase ? q.part !== 'C' : q.part !== 'A' && q.part !== 'B') e(inCase ? 'a case question must be part "C".' : 'part must be "A" or "B" (part "C" goes inside a case).')
    const kind = q.part === 'B' ? 'multi' : 'mcq'
    if (q.kind !== kind) e(`part ${q.part} takes kind "${kind}".`)
    if (!Number.isInteger(q.session) || q.session < 1 || q.session > DG_CHAPTER_TITLES.length) e(`session must be 1 to ${DG_CHAPTER_TITLES.length}.`)
    if (!text(q.topic)) e('no topic.')
    else if (known) {
      const t = known.get(q.topic)
      if (!t) e(`unknown topic "${q.topic}".`)
      else if (t.session !== q.session) e(`topic "${q.topic}" belongs to session ${t.session}, not ${q.session}.`)
    } else if (!slug(q.topic)) e(`topic "${q.topic}" has no letters or digits.`)
    if (!['basic', 'core', 'exam'].includes(q.level)) e('level must be basic, core or exam.')
    if (!text(q.stem)) e('no stem.')
    if (!text(q.why)) e('no why.')
    const o = Array.isArray(q.options) ? q.options : []
    const right = o.filter((x) => x?.right === true).length
    if (kind === 'mcq') {
      if (o.length !== 4) e('an mcq needs exactly 4 options.')
      if (right !== 1) e(`an mcq needs exactly one right option (has ${right}).`)
    } else {
      if (o.length !== 5) e('a multi needs exactly 5 options.')
      if (right < 2 || right > 3) e(`a multi needs two or three right options (has ${right}).`)
    }
    o.forEach((x, i) => {
      if (!text(x?.text)) e(`option ${'ABCDE'[i] ?? i + 1} has no text.`)
      else if (!text(x.why)) e(`option ${'ABCDE'[i] ?? i + 1} has no why.`)
    })
    if (q.source !== 'own') e('source must be "own" (the bank is public).')
  }

  for (const t of source.topics ?? []) {
    if (!text(t.id) || slug(t.id) !== t.id || !text(t.title)) errors.push(`topic "${t.id}": needs a kebab-case id and a title.`)
    if (!Number.isInteger(t.session) || t.session < 1 || t.session > DG_CHAPTER_TITLES.length) errors.push(`topic "${t.id}": session must be 1 to 6.`)
  }
  source.questions.forEach((q, i) => check(q, `questions[${i}]`, false))
  source.cases.forEach((c, i) => {
    if (!c || !text(c.id)) return void errors.push(`cases[${i}]: no id.`)
    if (caseIds.has(c.id)) errors.push(`case ${c.id}: duplicate case id.`)
    caseIds.add(c.id)
    if (!text(c.title)) errors.push(`case ${c.id}: no title.`)
    if (!Array.isArray(c.text) || !c.text.length || !c.text.every(text)) errors.push(`case ${c.id}: text must be a list of paragraphs.`)
    const t = c.table
    if (t && !(Array.isArray(t.columns) && t.columns.length && Array.isArray(t.rows) && t.rows.every((r) => Array.isArray(r) && r.length === t.columns.length)))
      errors.push(`case ${c.id}: the table needs columns, and rows of the same width.`)
    if (!Array.isArray(c.questions) || !c.questions.length) errors.push(`case ${c.id}: no questions.`)
    else c.questions.forEach((q, k) => check(q, `case ${c.id}, question ${k + 1}`, true))
  })
  return errors
}

/** The bank of a source; throws with every problem of the source listed. */
export function toDgBank(source: DgSource): ExamBank {
  const errors = dgSourceErrors(source)
  if (errors.length) throw new Error(errors.join('\n'))
  const topics = new Map<string, BankTopic>()
  const topicOf = (name: string, session: number): string => {
    const listed = source.topics?.find((t) => t.id === name)
    let id = listed ? listed.id : idOf(name)
    if (!listed && topics.has(id) && topics.get(id)!.lesson !== session) id = `${id}-s${session}`
    if (!topics.has(id)) topics.set(id, { id, title: listed?.title ?? DG_TOPIC_TITLES[idOf(name)] ?? nameOf(name), part: `ch${session}`, lesson: session })
    return id
  }
  const convert = (q: DgSourceQuestion, caseId?: string): BankQuestion => ({
    id: q.id,
    topic: topicOf(q.topic, q.session),
    lesson: q.session,
    kind: q.kind,
    level: q.level,
    ...(caseId && { case: caseId }),
    stem: q.stem,
    options: q.options.map((o) => ({ text: o.text, ...(o.right && { right: true }), why: o.why })),
    why: q.why,
    source: q.source,
    sourceRef: `Session ${q.session}`,
  })
  const questions = [...source.questions.map((q) => convert(q)), ...source.cases.flatMap((c) => c.questions.map((q) => convert(q, c.id)))]
  const cases = source.cases.map(({ id, title, text: paragraphs, table }) => ({ id, title, text: paragraphs, ...(table && { table }) }))
  return {
    format: 'quaera-exam-bank',
    version: 1,
    course: 'dg',
    title: 'Data Governance (unofficial student questions)',
    topics: [...topics.values()].sort((a, b) => a.lesson! - b.lesson! || a.id.localeCompare(b.id)),
    questions,
    exams: [],
    cases,
  }
}

export interface DgReport {
  parts: Record<string, number>
  sessions: Record<string, number>
  duplicateStems: string[]
  /** ids whose wording points at the course ("the slides", "in class"): odd in a public bank */
  courseWording: string[]
  longDashes: string[]
  longestRight: { count: number; of: number }
}

export function reportDg(bank: ExamBank): DgReport {
  const out: DgReport = { parts: {}, sessions: {}, duplicateStems: [], courseWording: [], longDashes: [], longestRight: { count: 0, of: 0 } }
  const stems = new Map<string, string>()
  for (const q of bank.questions) {
    const part = q.case ? 'C' : q.kind === 'multi' ? 'B' : 'A'
    out.parts[part] = (out.parts[part] ?? 0) + 1
    out.sessions[`ch${q.lesson}`] = (out.sessions[`ch${q.lesson}`] ?? 0) + 1
    const stem = q.stem.toLowerCase().replace(/\W+/g, ' ').trim()
    if (stems.has(stem)) out.duplicateStems.push(`${stems.get(stem)} = ${q.id}`)
    else stems.set(stem, q.id)
    const all = JSON.stringify(q)
    if (/\bthe slides\b|\bslides (say|give|warn|state)\b|\bin class\b|\bprofessor\b|\blecturer\b/i.test(all)) out.courseWording.push(q.id)
    if (all.includes('\u2014')) out.longDashes.push(q.id)
    if (q.kind === 'mcq') {
      const lens = q.options!.map((o) => o.text.length)
      const right = q.options!.findIndex((o) => o.right)
      out.longestRight.of++
      if (lens[right] === Math.max(...lens) && lens.filter((l) => l === lens[right]).length === 1) out.longestRight.count++
    }
  }
  if (JSON.stringify(bank.cases ?? []).includes('\u2014')) out.longDashes.push('cases')
  return out
}
