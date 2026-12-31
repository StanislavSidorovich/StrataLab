// The Business Intelligence bank import (`npm run bi:bank -- <file>`): a source file of questions becomes
// src/data/examBanks/bi.bank.json. The import checks the source and changes only its shape; wording is never edited.
// Pure TypeScript; tests/bi.test.ts.
//
// Source: { "topics"?: [{ id, title, chapter }],
//           "questions": [{ id, chapter: "ch1".."ch7" or 1..7, topic, kind: "mcq"|"multi", level: "basic"|"core"|"exam"|"exam+",
//                           stem, options: [{ text, right?, why }], why, source: "own", sourceRef }],
//           "doubts"?: [...] }
// A stem may hold Markdown tables and ``` blocks: one table becomes the question's table, the rest its preformatted block.
// `sourceRef` of the source is a note for the authors: the public bank gets "Chapter N" instead.
import { BI_CHAPTERS, textProblems, titleOfId } from './biImportShared'
import type { BankOption, BankQuestion, BankTable, BankTopic, ExamBank, QuestionLevel } from './examBank'

export interface BiSourceQuestion {
  id: string
  chapter: string | number
  topic: string
  kind: 'mcq' | 'multi'
  level: string
  stem: string
  options: BankOption[]
  why: string
  source: string
  sourceRef?: string
}

export interface BiSource {
  topics?: { id: string; title: string; chapter?: string | number }[]
  questions: BiSourceQuestion[]
  doubts?: unknown[]
}

/** What the finished bank holds: 20 questions a chapter, 4 of them "select all that apply". */
export const BI_PER_CHAPTER = { mcq: 16, multi: 4 }

/** Readable topic names; a new topic of the bank needs a line here (tests/bi.test.ts). */
export const BI_TOPIC_TITLES: Record<string, string> = {
  'bi-analytics-dashboards': 'Analytics and dashboards',
  'bi-bi-tensions-latency': 'BI tensions and latency',
  'bi-bi-waves-and-levels': 'BI waves and levels',
  'bi-data-info-decision': 'Data, information, decision',
  'bi-digital-transformation': 'Digital transformation',
  'bi-governance-architecture': 'Governance and architecture',
  'bi-oltp-olap-dw': 'OLTP, OLAP and the warehouse',
  'bi-business-questions': 'Business questions',
  'bi-dw-characteristics': 'Warehouse characteristics',
  'bi-dw-types-strategies': 'Warehouse types and strategies',
  'bi-insight-and-context': 'Insight and context',
  'bi-oltp-vs-olap': 'OLTP and OLAP',
  'bi-platform-mindset': 'Platform mindset',
  'bi-dimensional-model': 'Dimensional model',
  'bi-dimensions-relationships': 'Dimensions and relationships',
  'bi-fact-types': 'Fact types',
  'bi-grain-and-keys': 'Grain and keys',
  'bi-hierarchies-attributes': 'Hierarchies and attributes',
  'bi-measures-additivity': 'Measures and additivity',
  'bi-data-cleansing': 'Data cleansing',
  'bi-etl-and-dirty-data': 'ETL and dirty data',
  'bi-keys-and-scd': 'Keys and slowly changing dimensions',
  'bi-kimball-recipe': 'Four-step design recipe',
  'bi-staging-medallion-load': 'Staging, layers and load',
  'bi-star-snowflake': 'Star and snowflake',
  'bi-table-operations': 'Table operations',
  'bi-dataflow-transforms': 'Dataflow transforms',
  'bi-date-time-dimension': 'Date and time dimensions',
  'bi-fabric-items-layers': 'Fabric items and layers',
  'bi-fabric-sql-schema': 'Fabric SQL schema',
  'bi-load-methods-and-debug': 'Load methods and debugging',
  'bi-pipeline-orchestration': 'Pipeline orchestration',
  'bi-source-data-selection': 'Choosing source data',
  'bi-business-rules': 'Business rules',
  'bi-dq-rules-1-to-4': 'The four quality rules',
  'bi-dw-load-order': 'Warehouse load order',
  'bi-fact-lookups': 'Fact lookups',
  'bi-pqt-templates': 'Dataflow templates',
  'bi-quality-gate-log': 'Quality gate and log',
  'bi-surrogate-keys': 'Surrogate keys',
  'bi-dynamic-etl-design': 'Dynamic load design',
  'bi-full-load-cycle': 'Full load cycle',
  'bi-full-vs-incremental': 'Full or incremental',
  'bi-incremental-marker': 'Incremental marker',
  'bi-incremental-pitfalls': 'Incremental pitfalls',
}

export function parseBiSource(text: string): BiSource {
  const body = text.replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  if (!body) throw new Error('The source file is empty.')
  let raw: BiSource
  try {
    raw = JSON.parse(body) as BiSource
  } catch (e) {
    throw new Error(`The source file is not JSON: ${e instanceof Error ? e.message : e}`)
  }
  if (!Array.isArray(raw?.questions)) throw new Error('The source needs a "questions" list.')
  return raw
}

export const chapterNo = (v: unknown): number => {
  const m = /^(?:ch)?([1-9])$/.exec(String(v))
  return m && Number(m[1]) <= BI_CHAPTERS ? Number(m[1]) : 0
}

const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const levelOf = (v: string): QuestionLevel | null => (v === 'exam+' ? 'exam' : v === 'basic' || v === 'core' || v === 'exam' ? v : null)

const cellsOf = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|').replace(/\*\*|`/g, ''))

/** Columns padded to one width each, for a second table that cannot be the question's table. */
function plainTable(t: BankTable): string {
  const rows = [t.columns, ...t.rows.map((r) => r.map(String))]
  const width = t.columns.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)))
  return rows.map((r) => r.map((c, i) => c.padEnd(width[i])).join('  ').trimEnd()).join('\n')
}

/** A stem in Markdown: the running text, at most one table, and the preformatted rest. */
export function splitStem(stem: string): { stem: string; code?: string; table?: BankTable } {
  const codes: string[] = []
  const tables: BankTable[] = []
  const lines = stem.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      const block: string[] = []
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) block.push(lines[i])
      codes.push(block.join('\n'))
    } else if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      const columns = cellsOf(lines[i])
      const rows: string[][] = []
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cellsOf(lines[i]))
      i--
      tables.push({ columns, rows })
    } else out.push(lines[i])
  }
  const table = tables.length === 1 ? tables[0] : undefined
  const code = [...(table ? [] : tables.map(plainTable)), ...codes].join('\n\n')
  return { stem: out.join('\n').replace(/\*\*/g, '').replace(/\n{2,}/g, '\n').trim(), ...(code && { code }), ...(table && { table }) }
}

/** Everything wrong with a source, at once; empty when it can be imported. */
export function biSourceErrors(source: BiSource, forbidden: readonly string[] = []): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  const stems = new Map<string, string>()
  source.questions.forEach((q, i) => {
    if (!q || !text(q.id)) return void errors.push(`questions[${i}]: no id.`)
    const e = (m: string) => errors.push(`${q.id}: ${m}`)
    if (ids.has(q.id)) e('duplicate question id.')
    ids.add(q.id)
    if (!chapterNo(q.chapter)) e(`chapter must be ch1 to ch${BI_CHAPTERS}.`)
    if (!text(q.topic) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(q.topic)) e('topic must be a kebab-case id.')
    if (q.kind !== 'mcq' && q.kind !== 'multi') e('kind must be mcq or multi.')
    if (!levelOf(q.level)) e('level must be basic, core or exam+.')
    if (!text(q.stem)) e('no stem.')
    else {
      const key = q.stem.toLowerCase().replace(/\W+/g, ' ').trim()
      if (stems.has(key)) e(`the same stem as ${stems.get(key)}.`)
      else stems.set(key, q.id)
    }
    if (!text(q.why)) e('no why.')
    const o = Array.isArray(q.options) ? q.options : []
    const right = o.filter((x) => x?.right === true).length
    if (q.kind === 'multi') {
      if (o.length !== 5) e('a multi needs exactly 5 options.')
      if (right < 2 || right > 3) e(`a multi needs two or three right options (has ${right}).`)
    } else {
      if (o.length !== 4) e('an mcq needs exactly 4 options.')
      if (right !== 1) e(`an mcq needs exactly one right option (has ${right}).`)
    }
    if (new Set(o.map((x) => String(x?.text).trim().toLowerCase())).size < o.length) e('two options have the same text.')
    o.forEach((x, k) => {
      if (!text(x?.text)) e(`option ${'ABCDE'[k] ?? k + 1} has no text.`)
      else if (!text(x.why)) e(`option ${'ABCDE'[k] ?? k + 1} has no why.`)
    })
    if (q.source !== 'own') e('source must be "own" (the bank is public).')
    errors.push(...textProblems(q.id, [q.stem, q.why, o.map((x) => [x?.text, x?.why])], forbidden))
  })
  for (const t of source.topics ?? []) errors.push(...textProblems(`topic ${t.id}`, t.title, forbidden))
  return errors
}

/** How the source differs from the finished size: 20 questions a chapter, 16 pick-one and 4 select-all. */
export function biCountErrors(source: BiSource): string[] {
  const out: string[] = []
  for (let n = 1; n <= BI_CHAPTERS; n++) {
    const of = source.questions.filter((q) => chapterNo(q?.chapter) === n)
    const multi = of.filter((q) => q.kind === 'multi').length
    if (of.length - multi !== BI_PER_CHAPTER.mcq || multi !== BI_PER_CHAPTER.multi)
      out.push(`chapter ${n}: ${of.length - multi} pick-one and ${multi} select-all, expected ${BI_PER_CHAPTER.mcq} and ${BI_PER_CHAPTER.multi}.`)
  }
  return out
}

/** The bank of a source; throws with every problem of the source listed. */
export function toBiBank(source: BiSource, forbidden: readonly string[] = []): ExamBank {
  const errors = biSourceErrors(source, forbidden)
  if (errors.length) throw new Error(errors.join('\n'))
  const topics = new Map<string, BankTopic>()
  const topicOf = (name: string, chapter: number): string => {
    const listed = source.topics?.find((t) => t.id === name)
    let id = name.startsWith('bi-') ? name : `bi-${name}`
    if (topics.has(id) && topics.get(id)!.lesson !== chapter) id = `${id}-ch${chapter}`
    if (!topics.has(id)) topics.set(id, { id, title: listed?.title ?? BI_TOPIC_TITLES[id] ?? titleOfId(name), part: `ch${chapter}`, lesson: chapter })
    return id
  }
  const questions: BankQuestion[] = source.questions.map((q) => {
    const n = chapterNo(q.chapter)
    return {
      id: q.id,
      topic: topicOf(q.topic, n),
      lesson: n,
      kind: q.kind,
      level: levelOf(q.level)!,
      ...splitStem(q.stem),
      options: q.options.map((o) => ({ text: o.text.replace(/\*\*/g, ''), ...(o.right && { right: true }), why: o.why.replace(/\*\*/g, '') })),
      why: q.why.replace(/\*\*/g, ''),
      source: q.source,
      sourceRef: `Chapter ${n}`,
    }
  })
  return {
    format: 'quaera-exam-bank',
    version: 1,
    course: 'bi',
    title: 'Business Intelligence (unofficial student questions)',
    topics: [...topics.values()].sort((a, b) => a.lesson! - b.lesson! || a.id.localeCompare(b.id)),
    questions,
    exams: [],
  }
}

export interface BiReport {
  chapters: Record<string, number>
  levels: Record<string, number>
  /** pick-one questions whose right option is the longest / the shortest (the prompt allows a quarter each) */
  longestRight: number
  shortestRight: number
  mcqs: number
}

export function reportBi(bank: ExamBank): BiReport {
  const out: BiReport = { chapters: {}, levels: {}, longestRight: 0, shortestRight: 0, mcqs: 0 }
  for (const q of bank.questions) {
    out.chapters[`ch${q.lesson}`] = (out.chapters[`ch${q.lesson}`] ?? 0) + 1
    out.levels[q.level] = (out.levels[q.level] ?? 0) + 1
    if (q.kind !== 'mcq') continue
    out.mcqs++
    const lens = q.options!.map((o) => o.text.length)
    const right = lens[q.options!.findIndex((o) => o.right)]
    const alone = lens.filter((l) => l === right).length === 1
    if (alone && right === Math.max(...lens)) out.longestRight++
    if (alone && right === Math.min(...lens)) out.shortestRight++
  }
  return out
}
