// A trigger project (`#project=kayaks`): the rules that need no database and no React. The address, what Check says about a draft,
// the student's file that grows from step to step, and what is kept between visits. Running: src/db/projectRun.ts; the page:
// src/ui/project/; the data: src/data/triggerProject/.
import type { ProjectStep, TriggerProject } from '../data/triggerProject/types'
import { LEVEL_NAME, LEVELS, type Level, type LevelWork } from './projectLevels'
import type { TriggerTrace } from './triggerTrace'

// ---- the address ----

/** `file`: a project the user opened from their own disk (src/core/projectFile.ts). */
export const PROJECT_IDS = ['kayaks', 'file']

export const STEP_ID_RE = /^[a-z0-9-]{1,30}$/

export interface ProjectRoute {
  project: string
  /** null: where the student left off */
  step: string | null
}

/** `#project=kayaks[&step=<id>]`. `#project=dm` and `#course=dm&project=<stage>` belong to the Data Mining page (courseLink.ts). */
export function projectFromHash(hash: string): ProjectRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (p.has('course')) return null
  const project = (p.get('project') ?? '').toLowerCase()
  if (!PROJECT_IDS.includes(project)) return null
  const step = (p.get('step') ?? '').toLowerCase()
  return { project, step: STEP_ID_RE.test(step) ? step : null }
}

export const projectHash = (project: string, step?: string | null) => `#project=${project}${step ? `&step=${step}` : ''}`

// ---- cases ----

type Cell = string | number | null

/** Rows as the pack writes them: values joined by `|`, rows by `;`. */
export const rowsText = (rows: readonly (readonly Cell[])[]) => rows.map((r) => r.map((v) => (v === null ? 'NULL' : String(v))).join('|')).join(';')

export const expectedRows = (expect: string): string[][] => (expect === '' ? [] : expect.split(';').map((r) => r.split('|')))

export interface CaseResult {
  id: string
  ok: boolean
  rows: Cell[][]
  errors: string[]
  trace?: TriggerTrace
}

/**
 * An error as the page says it: the text first, then the number and the line. Lab's translator counts "(line 2, column 7)" from the
 * start of the statement and the Msg line says where that starts, so the two are added up to one line of the student's code. A
 * message of Lab's engine (50000, no number of SQL Server's own) goes without a number.
 */
export function errorText(text: string): string {
  const m = /^Msg (\d+), Level [^\n]*?(?:, Line (\d+))?\n([\s\S]+)$/.exec(text)
  if (!m) return text.trim()
  let at = Number(m[2] ?? 0)
  // without a place of its own, the only line there is is where the whole command begins
  let exact = false
  const said = m[3].trim().replace(/\s*\(line (\d+), column \d+\)/, (_, n) => ((at += Number(n) - 1), (exact = true), ''))
  const notes = [m[1] === '50000' ? '' : `Msg ${m[1]}`, at > 0 ? (exact ? `line ${at}` : `in the command that begins on line ${at}`) : ''].filter(Boolean).join(', ')
  return notes ? `${said} (${notes})` : said
}

/** The one error every case ended with: the trigger does not work at all, so the page says it once instead of a table of FAILs. */
export function commonError(results: readonly CaseResult[]): string | null {
  const first = results[0]?.errors[0]
  if (!first || results.length < 2) return null
  return results.every((r) => r.errors[0] === first) ? first : null
}

// ---- a draft before it runs ----

export interface DraftProblem {
  kind: 'empty' | 'blank' | 'no-trigger' | 'name' | 'table' | 'error' | 'data'
  title: string
  text: string
  /** from 1, in the code that was checked: the line to mark */
  line?: number
}

/** T-SQL with its comments and strings blanked out, so a word in a comment is never taken for code. */
export const bare = (sql: string) => sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, (m) => ' '.repeat(m.length))

const TRIGGER_NAME = /\bcreate\s+(?:or\s+alter\s+)?trigger\s+((?:\[[^\]]+\]|"[^"]+"|[\w$#]+)(?:\s*\.\s*(?:\[[^\]]+\]|"[^"]+"|[\w$#]+))*)/i

/** The name after CREATE TRIGGER, without a schema, brackets or case; null when nothing is created. */
export function triggerName(sql: string): string | null {
  const m = TRIGGER_NAME.exec(bare(sql))
  return m ? m[1].split('.').pop()!.trim().replace(/^[["]|[\]"]$/g, '').toLowerCase() : null
}

/** What can be said about a draft without running it. */
export function draftProblem(draft: string, trigger: string, table = 'rentals', script = false): DraftProblem | null {
  const code = bare(draft)
  if (!code.trim()) return { kind: 'empty', title: 'The editor is empty', text: `Write the trigger ${trigger}, then press Check. A hint can get you started.` }
  if (code.includes('____')) return { kind: 'blank', title: 'There is still a blank to fill in', text: 'Replace every ____ with your own code, then press Check.' }
  if (script) return null
  const name = triggerName(draft)
  if (!name) return { kind: 'no-trigger', title: 'There is no CREATE TRIGGER in your code', text: `Start with CREATE OR ALTER TRIGGER ${trigger} ON ${table}.` }
  if (name !== trigger) return { kind: 'name', title: `Your trigger is called ${name}`, text: `Call it ${trigger}: the next steps replace the trigger of that name, and two triggers on one table would both run.` }
  return null
}

// ---- progress and the student's file ----

/** `own`: written by the student; `solution`: taken from Solution; `given`: put in by Start from here */
export type CodeFrom = 'own' | 'solution' | 'given'

export interface StepProgress {
  /** the editor's text */
  draft?: string
  /** the code that passed, or was put in */
  passed?: { code: string; from: CodeFrom; /** the level it was made on; none: the editor (Blank), or ready code */ level?: Level }
  /** hints opened */
  hints?: number
  solutionSeen?: boolean
  /** Blank: the parts looked at with Peek or with a line of the review, by the first line of the part in the sample */
  peeked?: number[]
  /** the option picked in each question, -1: none yet */
  quiz?: number[]
  /** Guess first: the ticks of the answer given */
  guess?: boolean[]
  /** the level that is open */
  level?: Level
  /** the work on each level but Blank, which is `draft` */
  levels?: Partial<Record<Level, LevelWork>>
  /** "Build the condition": the lines picked, and whether it is open */
  built?: { picks?: Record<string, string[]>; open?: boolean }
  /** the stages from 1 to 4 that are folded to one line */
  folded?: number[]
  /** the stages the student has opened again by hand: the page does not fold them on its own any more */
  opened?: number[]
  /** the oral defence: per question what the student wrote, whether the sample answer is open and, after a short one, the full one */
  defence?: Record<string, { text: string; open?: boolean; more?: boolean }>
}

export type Progress = Record<string, StepProgress>

const FROM: CodeFrom[] = ['own', 'solution', 'given']
const isLevel = (v: unknown): v is Level => LEVELS.includes(v as Level)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** the entries of a saved record that have the right shape */
const only = <T>(v: unknown, fits: (x: unknown) => x is T): Record<string, T> => (isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, T] => fits(e[1]))) : {})
const isText = (v: unknown): v is string => typeof v === 'string'
/** The stages that fold: what is read before writing. */
export const FOLDABLE = [1, 2, 3, 4] as const
const isFoldable = (v: unknown): v is number => (FOLDABLE as readonly unknown[]).includes(v)
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0

function readLevels(v: unknown): StepProgress['levels'] {
  const out: NonNullable<StepProgress['levels']> = {}
  if (isObj(v)) for (const l of LEVELS) {
    const w = v[l]
    if (isObj(w)) out[l] = { answers: only(w.answers, isText), hints: only(w.hints, isCount), ...(w.done === true ? { done: true } : {}) }
  }
  return Object.keys(out).length ? out : undefined
}

/** What was saved, with anything that does not fit left out: an old or broken entry never stops the page. */
export function readProgress(text: string | null, stepIds: readonly string[]): Progress {
  const out: Progress = {}
  let saved: unknown
  try {
    saved = JSON.parse(text ?? '{}')
  } catch {
    return out
  }
  if (!saved || typeof saved !== 'object') return out
  for (const id of stepIds) {
    const s = (saved as Record<string, unknown>)[id] as StepProgress | undefined
    if (!s || typeof s !== 'object') continue
    const p: StepProgress = {}
    if (typeof s.draft === 'string') p.draft = s.draft
    if (s.passed && typeof s.passed.code === 'string' && FROM.includes(s.passed.from)) p.passed = { code: s.passed.code, from: s.passed.from, ...(isLevel(s.passed.level) ? { level: s.passed.level } : {}) }
    if (typeof s.hints === 'number' && s.hints > 0) p.hints = Math.min(3, Math.floor(s.hints))
    if (s.solutionSeen === true) p.solutionSeen = true
    if (Array.isArray(s.peeked) && s.peeked.length && s.peeked.every(isCount)) p.peeked = s.peeked
    if (Array.isArray(s.quiz) && s.quiz.every((q) => Number.isInteger(q))) p.quiz = s.quiz
    if (Array.isArray(s.guess) && s.guess.every((g) => typeof g === 'boolean')) p.guess = s.guess
    if (isLevel(s.level)) p.level = s.level
    const levels = readLevels(s.levels)
    if (levels) p.levels = levels
    if (Array.isArray(s.folded) && s.folded.length && s.folded.every(isFoldable)) p.folded = s.folded
    if (Array.isArray(s.opened) && s.opened.length && s.opened.every(isFoldable)) p.opened = s.opened
    if (isObj(s.built)) {
      const picks = only(s.built.picks, (x): x is string[] => Array.isArray(x) && x.every(isText))
      p.built = { ...(Object.keys(picks).length ? { picks } : {}), ...(s.built.open === true ? { open: true } : {}) }
    }
    if (isObj(s.defence)) p.defence = only(s.defence, (d): d is { text: string; open?: boolean; more?: boolean } => isObj(d) && isText(d.text))
    out[id] = p
  }
  return out
}

/** The first words of a text for the line of a folded stage: the marks of the page's own markup left out. */
export const plainText = (s: string) => s.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim()

/** Is a step finished: its code passed (reading it on See is not that), or every question of a read step answered. */
export const stepDone = (step: ProjectStep, p: StepProgress | undefined): boolean =>
  step.read ? step.read.quiz.every((q, i) => !!q.options[p?.quiz?.[i] ?? -1]) : !!p?.passed && p.passed.level !== 'see'

const rank = (level: Level | undefined) => LEVELS.indexOf(level ?? 'blank')

/**
 * What a passed Check changes. The file keeps the code of the highest level passed: going back to Tiles for practice never takes
 * the code of an empty editor away. On See the code is the solution, and the page says so.
 */
export function passStep(step: ProjectStep, p: StepProgress | undefined, code: string, level?: Level): Partial<StepProgress> {
  const out: Partial<StepProgress> = {}
  if (level) out.levels = { ...p?.levels, [level]: { ...p?.levels?.[level], done: true } }
  const blank = !level || level === 'blank'
  if (blank) out.draft = p?.draft ?? code
  const kept = p?.passed
  if (!kept || kept.from === 'given' || rank(level) >= rank(kept.level))
    out.passed = { code, from: level === 'see' ? 'solution' : blank ? passedFrom(step, code, p) : 'own', ...(level ? { level } : {}) }
  return out
}

/** The rule is solved with EXISTS: the word in a comment or in a text does not count. */
export const usesExists = (step: ProjectStep): boolean => /\bexists\b/i.test(bare(ownSolution(step)))

/** The solution of the step itself (its trigger), without the triggers of earlier steps. */
export const ownSolution = (step: ProjectStep) => step.solution[step.solution.length - 1]

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().replace(/;$/, '') === b.replace(/\s+/g, ' ').trim().replace(/;$/, '')

/** Where code that passed came from: the solution when it was opened and copied, else the student. */
export const passedFrom = (step: ProjectStep, code: string, p: StepProgress | undefined): CodeFrom => (p?.solutionSeen && same(code, ownSolution(step)) ? 'solution' : 'own')

export interface FileSection {
  trigger: string
  code: string
  from: CodeFrom
  level?: Level
  /** the last step this version passed */
  step: ProjectStep
}

/**
 * The triggers of the student's file, in the order they first come up: for each the code of its latest passed step before
 * `until` (all steps when left out). Passing an early step again never takes a later version away.
 */
export function fileSections(steps: readonly ProjectStep[], progress: Progress, until?: string): FileSection[] {
  const out = new Map<string, FileSection>()
  for (const step of steps) {
    if (step.id === until) break
    const passed = progress[step.id]?.passed
    if (passed) out.set(step.trigger, { trigger: step.trigger, code: passed.code, from: passed.from, level: passed.level, step })
  }
  return [...out.values()]
}

/** The triggers Check puts on the tables beside the draft of a step: the file's, without the one the draft replaces. */
export const otherTriggers = (steps: readonly ProjectStep[], progress: Progress, step: ProjectStep) =>
  fileSections(steps, progress, step.id).filter((s) => s.trigger !== step.trigger).map((s) => s.code)

/** Steps before this one that are not passed: Start from here puts their reference code in. */
export const missingBefore = (steps: readonly ProjectStep[], progress: Progress, id: string): ProjectStep[] =>
  steps.slice(0, Math.max(0, steps.findIndex((s) => s.id === id))).filter((s) => !s.read && !progress[s.id]?.passed)

/** Start from here: every earlier step that is not passed gets its reference code, marked as given. */
export function startFromHere(steps: readonly ProjectStep[], progress: Progress, id: string): Progress {
  const next = { ...progress }
  for (const s of missingBefore(steps, progress, id)) next[s.id] = { ...next[s.id], passed: { code: ownSolution(s), from: 'given' } }
  return next
}

/** The editor's text of a step: the draft, else the file's own version of this trigger, else the skeleton. */
export function startText(steps: readonly ProjectStep[], progress: Progress, step: ProjectStep, skeleton: string): string {
  return progress[step.id]?.draft ?? fileSections(steps, progress, step.id).find((s) => s.trigger === step.trigger)?.code ?? skeleton
}

const NOTE: Record<CodeFrom, string> = { own: 'my own', solution: 'taken from the solution', given: 'taken from the reference (Start from here)' }

/** Where the code of a section came from, with its level when it was made with help. */
const noteOf = (s: FileSection) => (s.from === 'own' && s.level && s.level !== 'blank' ? `my own, level ${LEVEL_NAME[s.level]}` : NOTE[s.from])

const line = (s: string) => `-- ${s}`.trimEnd()

/** The table a step's trigger is on. */
export const stepTable = (step: ProjectStep) => step.on ?? step.tables[0]

/** `river_kayaks.sql`: the database, the tables with their rows, then a section per trigger. Runs in SSMS as it is, again and again. */
export function projectFile(project: TriggerProject, progress: Progress): string {
  const sections = fileSections(project.steps, progress)
  const last = (s: FileSection) => project.steps.indexOf(s.step) + 1
  const rule = '-- ' + '='.repeat(70)
  const out = [
    rule,
    line(`${project.title}: rules kept by triggers (T-SQL, SQL Server 2016 SP1 or later)`),
    line('Made step by step in Quaera Lab, https://lab.quaera.app/' + projectHash(project.id)),
    line(''),
    line('Contents'),
    line('  1. Database, tables and rows'),
    ...(sections.length ? sections.map((s, i) => line(`  ${i + 2}. ${s.trigger}, as of step ${last(s)} (${noteOf(s)})`)) : [line('  (no trigger passed yet)')]),
    line(''),
    line(`Running it makes the database ${project.database} and its tables again from scratch.`),
    rule,
    '',
    `IF DB_ID('${project.database}') IS NULL CREATE DATABASE ${project.database};`,
    'GO',
    `USE ${project.database};`,
    'GO',
    '',
    line('1. Database, tables and rows'),
    ...project.tables.map((t) => `DROP TABLE IF EXISTS ${t.name};`), // one per line: Lab's T-SQL tab drops one table at a time
    'GO',
    project.setup.trim(),
    'GO',
  ]
  sections.forEach((s, i) => {
    out.push('', rule, line(`${i + 2}. ${s.trigger}: ${s.step.title}`), ...wrap(s.step.rule).map(line), line(`Code: ${noteOf(s)}`), rule, s.code.trim(), 'GO')
  })
  return out.join('\n') + '\n'
}

function wrap(text: string, width = 90): string[] {
  const lines = ['']
  for (const w of text.split(' ')) {
    if (lines[lines.length - 1].length + w.length + 1 > width) lines.push('')
    lines[lines.length - 1] = `${lines[lines.length - 1]} ${w}`.trim()
  }
  return lines
}

export const projectFileName = (project: TriggerProject) => `${project.database}.sql`
