// A trigger project of the user's own (`*.project.json`, docs/trigger-project-format.md): the pack and the lessons in one file,
// opened on the project page (`#project=file`). Nothing of it is in Lab's code or goes to a server. Checked when read: every
// problem at once, and nothing opens when there is any. Pure.
import type { ProjectStep, StepLesson, TriggerProject } from '../data/triggerProject/types'
import { conditionProblems } from './projectCondition'
import { blockProblems, continuationProblems, gapProblems } from './projectLevels'
import type { Translation } from './projectTranslation'
import { STEP_ID_RE } from './triggerProject'

export const PROJECT_FORMAT = 'quaera-trigger-project'
export const PROJECT_VERSION = 1
export const PROJECT_MAX_BYTES = 2_000_000
/** Where the open file is kept on this device (its text, checked again when read). */
export const PROJECT_FILE_KEY = 'stratalab.project-file.v1'
/** The progress of a project opened from a file: one entry per project id, so an updated file finds its own again. */
export const fileProgressKey = (id: string) => `stratalab.project-file.${id}.v1`

export interface ProjectBundle {
  project: TriggerProject
  lessons: Partial<Record<string, StepLesson>>
  /** English texts for the Russian ones (src/core/projectTranslation.ts); only a file has them */
  translation?: Translation
}

export type ProjectRead = { ok: true; bundle: ProjectBundle } | { ok: false; errors: string[] }

export const projectTooLarge = (size: number) => (size > PROJECT_MAX_BYTES ? `This file is too large: a project file holds at most ${PROJECT_MAX_BYTES / 1_000_000} MB.` : null)

const MAX_ERRORS = 20
const NAME_RE = /^[A-Za-z_]\w{0,62}$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** A check of one value: says what is wrong under the name `at`. */
type Check = (v: unknown, at: string, say: (problem: string) => void) => void

const text: Check = (v, at, say) => void (typeof v === 'string' || say(`${at} should be text.`))
const full: Check = (v, at, say) => void ((typeof v === 'string' && v.trim() !== '') || say(`${at} is missing: it should be text.`))
const flag: Check = (v, at, say) => void (typeof v === 'boolean' || say(`${at} should be true or false.`))
const name: Check = (v, at, say) => void ((typeof v === 'string' && NAME_RE.test(v)) || say(`${at} should be a name: letters, digits and _, not starting with a digit.`))
const id: Check = (v, at, say) => void ((typeof v === 'string' && STEP_ID_RE.test(v)) || say(`${at} should be an id of up to 30 small letters, digits and dashes.`))
const texts2: Check = (v, at, say) => void ((isObj(v) && Object.values(v).every((x) => typeof x === 'string')) || say(`${at} should be an object of texts.`))
const notes: Check = (v, at, say) => void ((Array.isArray(v) && v.every((n) => n === null || typeof n === 'string')) || say(`${at} should be a list with a note or null for every line.`))
const optional = (c: Check): Check => (v, at, say) => void (v === undefined || c(v, at, say))
const list = (item: Check, min = 0, max = 1000): Check => (v, at, say) => {
  if (!Array.isArray(v)) return say(`${at} should be a list.`)
  if (v.length < min) return say(`${at} needs at least ${min} ${min === 1 ? 'entry' : 'entries'}.`)
  if (v.length > max) return say(`${at} holds at most ${max} entries.`)
  v.forEach((x, i) => item(x, `${at}[${i + 1}]`, say))
}
const object = (shape: Record<string, Check>): Check => (v, at, say) => {
  if (!isObj(v)) return say(`${at} should be an object.`)
  for (const [k, c] of Object.entries(shape)) c(v[k], at ? `${at}.${k}` : k, say)
}
const words: Check = (v, at, say) => void ((Array.isArray(v) && v.length === 2 && v.every((w) => typeof w === 'string')) || say(`${at} should be two texts.`))

const count: Check = (v, at, say) => void (Number.isInteger(v) || say(`${at} should be a whole number.`))
const stage: Check = (v, at, say) => void ((Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 7) || say(`${at} should be a stage of the map, 1 to 7.`))
const quiz = (min: number) => list(object({ question: full, options: list(object({ text: full, right: flag, why: full }), 2, 6) }), min, 12)
const row: Check = (v, at, say) => void ((Array.isArray(v) && v.every((c) => c === null || typeof c === 'string')) || say(`${at} should be a list of texts (null for NULL).`))

const place: Check = (v, at, say) => void ((Number.isInteger(v) && (v as number) >= 1) || say(`${at} should be a whole number from 1.`))
const diagram = object({
  boxes: list(object({ id: full, title: full, order: optional(place), rows: optional(list(full, 0, 30)), about: optional(text) }), 1, 20),
  arrows: list(object({ from: full, to: full, label: optional(text) }), 1, 40),
})

/** `ref` of a moment: the id of a row of the time line; `time`: a date with a time */
const moment = { ref: optional(full), time: optional(full) }
const situation = list(object({ ...moment, have: full, tries: full, rule: full, ok: flag, result: optional(full) }), 1, 20)
const mark = object({ table: name, ref: name, time: name, label: full, where: optional(full) })
const timeline = object({ table: name, id: name, name: full, start: name, end: optional(name), status: optional(name), plan: optional(name), open: optional(full), group: optional(name), where: optional(full), marks: optional(list(mark, 0, 5)), tableOnly: optional(flag), groupName: optional(full) })
const columns = list(name, 1, 60)
const byTable = (c: Check): Check => (v, at, say) => {
  if (!isObj(v)) return say(`${at} should be an object, one entry per table.`)
  for (const [k, x] of Object.entries(v)) c(x, `${at}.${k}`, say)
}
const theoryPoint: Check = (v, at, say) => (typeof v === 'string' ? full : object({ text: full, code: optional(full), table: optional(object({ columns: list(full, 1, 8), rows: list(row, 1, 20) })), outline: optional(flag) }))(v, at, say)

const flow = list(list(full, 2, 6), 1, 8)

const readPage = object({
  stage: optional(stage),
  blocks: list(
    object({
      title: full,
      text: optional(list(full)),
      schema: optional(list(object({ name: full, about: optional(text), columns: list(object({ name: full, key: optional(text), note: optional(text) }), 1, 60) }), 1, 40)),
      table: optional(object({ columns: list(full, 1), rows: list(row, 0, 200) })),
      diagram: optional(diagram),
      flow: optional(flow),
      code: optional(full),
      notes: optional(notes),
      after: optional(list(full)),
    }),
    1,
    30,
  ),
  quiz: quiz(1),
})

/** a step that is only read: no trigger, no cases */
const readStep = object({ id, title: full, rule: full, tables: list(name), read: readPage })

const codeStep = object({
  id,
  title: full,
  rule: full,
  tables: list(name, 1),
  trigger: name,
  on: optional(name),
  script: optional(flag),
  teaches: optional(text),
  solution: list(full, 1),
  cases: list(object({ id: full, what: full, do: full, look: full, columns: list(full, 1), expect: text, fails: optional(flag), situation: optional(situation) }), 1, 30),
  timeline: optional(timeline),
  show: optional(byTable(object({ columns: optional(columns), where: optional(full) }))),
  about: optional(byTable(text)),
  wrong: list(object({ id: full, why: text, sql: list(full, 1) })),
})

const step: Check = (v, at, say) => (isObj(v) && v.read !== undefined ? readStep : codeStep)(v, at, say)

const lesson = object({
  example: object({ title: full, setup: text, code: full, notes, then: full, expect: text, sees: full }),
  guess: object({ prompt: full, statement: full, rows: list(object({ ...moment, label: full, yes: flag, why: full, key: optional(text) }), 1), look: full, after: full, words: optional(words) }),
  start: full,
  hints: list(full, 3, 3),
  why: full,
  mistake: object({ wrong: full, text: full }),
  simple: optional(text),
  theory: optional(list(theoryPoint)),
  story: optional(object({ pairs: list(words, 1, 12), ask: full, answer: full })),
  brief: optional(object({ task: full, wrong: full, need: full, how: full })),
  flow: optional(flow),
  quiz: optional(quiz(0)),
  solutionNotes: optional(notes),
  continues: optional(list(count, 0, 100)),
  where: optional(text),
  gaps: optional(list(object({ line: count, text: full, level: full, means: full, decoys: optional(list(full, 0, 6)) }), 0, 40)),
  blocks: optional(list(object({ from: count, to: count, question: full, why: full }), 0, 12)),
  conditions: optional(list(object({ title: full, intro: full, looks: full, from: full, not: optional(flag), table: optional(object({ columns: list(full, 1, 8), rows: list(row, 1, 20) })), lines: list(object({ ask: full, left: full, op: full, right: optional(full), lefts: optional(list(full, 0, 6)), rights: optional(list(full, 0, 6)), why: full, ops: optional(texts2) }), 1, 8) }), 0, 4)),
  defence: optional(list(object({ question: full, answer: full, short: optional(full) }), 0, 12)),
})

const project = object({
  id,
  title: full,
  database: name,
  exportDatabase: optional(name),
  intro: text,
  setup: full,
  tables: list(object({ name, columns: full, about: text }), 1, 40),
  steps: list(step, 1, 30),
  source: optional(full),
  valueWords: optional(byTable(texts2)),
})

const texts: Check = (v, at, say) => void ((isObj(v) && Object.values(v).every((x) => typeof x === 'string')) || say(`${at} should be an object of texts, one per key.`))
const english: Check = (v, at, say) => void (v === 'en' || say(`${at} should be "en".`))
const translation = object({ lang: english, text: texts, source: texts })

function repeated(ids: unknown[], what: string, say: (p: string) => void) {
  const seen = new Set<unknown>()
  for (const i of ids) {
    if (seen.has(i)) say(`${what} "${String(i)}" is there twice.`)
    seen.add(i)
  }
}

/** The project in a file's text, or every problem found in it. */
export function readProjectFile(source: string): ProjectRead {
  const no = (...errors: string[]): ProjectRead => ({ ok: false, errors })
  const body = source.replace(/^\uFEFF/, '')
  if (!body.trim()) return no('This file is empty.')
  const big = projectTooLarge(new TextEncoder().encode(body).length)
  if (big) return no(big)
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch (e) {
    return no(`This is not a JSON file (${e instanceof Error ? e.message.split('\n')[0] : 'it could not be read'}).`)
  }
  if (!isObj(raw) || raw.format !== PROJECT_FORMAT) return no(`This is not a trigger project file: "format" should be "${PROJECT_FORMAT}".`)
  if (typeof raw.version === 'number' && raw.version > PROJECT_VERSION) return no(`This file was made for a newer Lab (version ${raw.version}; this Lab reads version ${PROJECT_VERSION}). Reload Lab to update it.`)

  const errors: string[] = []
  const say = (p: string) => void errors.push(p)
  if (raw.version !== PROJECT_VERSION) say(`"version" should be ${PROJECT_VERSION}.`)
  project(raw.project, 'project', say)
  if (!isObj(raw.lessons)) say('lessons should be an object: one lesson per step id.')
  else for (const [k, v] of Object.entries(raw.lessons)) lesson(v, `lessons.${k}`, say)
  optional(translation)(raw.translation, 'translation', say)

  // what only makes sense once every field has its shape
  if (!errors.length) {
    const given = raw.project as unknown as TriggerProject
    // a read step gets the empty fields of a code step, so nothing after this has to ask which it is before it counts
    const p: TriggerProject = { ...given, steps: given.steps.map((s) => (s.read ? { ...s, trigger: '', solution: [], cases: [], wrong: [] } : s)) }
    const lessons = raw.lessons as ProjectBundle['lessons']
    repeated(p.steps.map((s) => s.id), 'The step id', say)
    repeated(p.steps.flatMap((s) => s.cases.map((c) => c.id)), 'The case id', say)
    repeated(p.tables.map((t) => t.name.toLowerCase()), 'The table', say)
    const byId = new Map<string, ProjectStep>(p.steps.map((s) => [s.id, s]))
    for (const s of p.steps)
      s.read?.blocks.forEach((b, i) => {
        if (!b.diagram) return
        const at = `The step "${s.id}": read.blocks[${i + 1}].diagram`
        const ids = b.diagram.boxes.map((x) => x.id)
        repeated(ids, `${at}: The box id`, say)
        b.diagram.arrows.forEach((a, j) => {
          for (const end of [a.from, a.to]) if (!ids.includes(end)) say(`${at}.arrows[${j + 1}]: there is no box "${end}".`)
        })
      })
    for (const s of p.steps)
      s.read?.quiz.forEach((q, i) => {
        if (!q.options.some((o) => o.right)) say(`The step "${s.id}": read.quiz[${i + 1}] has no right option.`)
      })
    if (!Object.keys(lessons).length && !p.steps.some((s) => s.read)) say('There is no lesson: write one for at least one step.')
    for (const [k, l] of Object.entries(lessons)) {
      const s = byId.get(k)
      if (!s) say(`lessons.${k}: there is no step with this id.`)
      else if (s.read) say(`lessons.${k}: this step is only read, it has no lesson.`)
      else if (!s.wrong.some((w) => w.id === l!.mistake.wrong)) say(`lessons.${k}.mistake.wrong: the step has no wrong answer "${l!.mistake.wrong}".`)
      if (s && !s.read) for (const problem of [...gapProblems(s, l!.gaps ?? []), ...blockProblems(s, l!.blocks ?? []), ...continuationProblems(s, l!), ...conditionProblems(l!.conditions ?? [])]) say(`lessons.${k}.${problem}`)
      l!.quiz?.forEach((q, i) => {
        if (!q.options.some((o) => o.right)) say(`lessons.${k}.quiz[${i + 1}] has no right option.`)
      })
    }
    const tr = raw.translation as Translation | undefined
    if (!errors.length) return { ok: true, bundle: { project: p, lessons, ...(tr ? { translation: tr } : {}) } }
  }
  if (errors.length > MAX_ERRORS) errors.splice(MAX_ERRORS, errors.length, `…and ${errors.length - MAX_ERRORS} more.`)
  return no(...errors)
}

/** When the kept file was opened, for the line on the page: "25 Dec 2026, 12:15" in the browser's time. Empty when nothing sensible was kept. */
export function openedWhen(at: unknown): string {
  const ms = Number(at)
  if (!at || !Number.isFinite(ms) || ms <= 0 || Number.isNaN(new Date(ms).getTime())) return ''
  return new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
