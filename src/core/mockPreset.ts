// The three one-click papers on top of the mock page: "Quick check", "Standard" and "Exam-like". A preset paper is an ordinary
// exam of the page (a list of question ids), so the attempt, the best score, "Retry wrong only" and "What to review" are the
// same as for the exams of the bank. Its exam id carries the preset and the chosen units (`preset-quick~prep.som`), and the
// seed picks the questions, so a link gives the same paper. Pure.
import { BI_CHAPTER_NAMES, BI_LONG_TITLE, BI_MULTI_SHARE } from './biCourse'
import { BPM_CHAPTER_NAMES } from './bpmExam'
import { DG_CHAPTER_NAMES } from './dgExam'
import { parseOpenCount } from './dbmsExamFormat'
import { inMock, hashString, mulberry32, type BankExam, type BankQuestion, type ExamBank } from './examBank'

export type PresetId = 'quick' | 'standard' | 'exam'
export const PRESET_IDS: readonly PresetId[] = ['quick', 'standard', 'exam']

/** The exam of the Data Mining bank that is the real format: "Exam-like" for that course is this exam, not a preset paper. */
export const DM_REAL_EXAM = 'dm-2026'
/** The same format drawn at the level of past exams (at most 4 Exam+ questions of 30); `DM_REAL_EXAM` is the harder paper. */
export const DM_EXAM_LEVEL = 'dm-exam-level'

/** The honest line under the score of the two Data Mining exam-format papers; no prediction of the real grade. */
export function dmLevelNote(examId: string): string | null {
  if (examId === DM_EXAM_LEVEL) return 'Similar difficulty to past exams.'
  if (examId === DM_REAL_EXAM) return 'This paper is harder than past exams, so expect a higher mark on the real one.'
  return null
}

export const PRESET_COUNT: Record<PresetId, number> = { quick: 10, standard: 20, exam: 30 }
/** Data Mining: the least questions with a picture on a short paper (the real exam has them). Fewer when the chosen chapters hold fewer. */
export const PRESET_FIGURES: Partial<Record<PresetId, number>> = { quick: 1, standard: 2 }
export const PRESET_TITLE: Record<PresetId, string> = { quick: 'Quick check', standard: 'Standard', exam: 'Exam-like' }
/** Minutes per question of "Standard". */
const STANDARD_PACE = 1.5
/** The real format of "Exam-like". */
const EXAM_MINUTES = 45

const DBMS_LESSON_NAMES: Record<string, string> = {
  '1': 'ER modeling basics',
  '2': 'ER to relational',
  '3': 'Inheritance and identifiers',
  '4': 'Normalisation and DDL',
  '5': 'Reverse engineering',
  '9': 'SELECT, NULL, sets',
  '10': 'Joins, subqueries, GROUP BY',
  '11': 'Changing data',
  '12': 'Constraints and programming',
  '13': 'Views, cursors, triggers',
}
const DM_PART_NAMES: Record<string, string> = {
  intro: 'Introduction', vis: 'Visualisation', prep: 'Data preparation', assoc: 'Association rules', rfm: 'RFM', clust: 'Clustering', som: 'Self-organising maps', reduct: 'Dimension reduction', superv: 'Supervised learning',
}
/** The order the course teaches the Data Mining chapters in. */
const DM_ORDER = ['intro', 'vis', 'prep', 'assoc', 'rfm', 'clust', 'som', 'reduct', 'superv']

export interface Unit {
  id: string
  label: string
  /** pick-one (and "select all that apply") questions of this unit */
  count: number
  /** of those, Basic and Core (what "Quick check" draws from) */
  easy: number
}

// what a preset paper may hold: a choice question the exam could ask, and not one that belongs to a case
const isPick = (q: BankQuestion) => (q.kind === 'mcq' || q.kind === 'multi') && !q.case && !!q.options?.length && inMock(q)

/** What a question's topic filter is: the lesson (DBMS) or the chapter (Data Mining, BPM, DG, BI). */
function unitOfTopic(course: string, t: ExamBank['topics'][number] | undefined, q?: BankQuestion): string {
  if (course === 'dbms') return String(q?.lesson ?? t?.lesson ?? '')
  return t?.part ?? ''
}

/** The units of a course in teaching order, with how many questions each has (0: listed, greyed out). */
export function presetUnits(bank: ExamBank): Unit[] {
  const course = bank.course
  const topics = new Map(bank.topics.map((t) => [t.id, t] as const))
  const units = new Map<string, Unit>()
  const unit = (id: string) => {
    let u = units.get(id)
    if (!u) {
      const label = course === 'dbms' ? `Lecture ${id}${DBMS_LESSON_NAMES[id] ? `: ${DBMS_LESSON_NAMES[id]}` : ''}` : (course === 'bpm' ? (BPM_CHAPTER_NAMES[id] ?? id) : course === 'dg' ? (DG_CHAPTER_NAMES[id] ?? id) : course === 'bi' ? (BI_CHAPTER_NAMES[id] ?? id) : (DM_PART_NAMES[id] ?? id))
      units.set(id, (u = { id, label, count: 0, easy: 0 }))
    }
    return u
  }
  for (const t of bank.topics) {
    const id = unitOfTopic(course, t)
    if (id) unit(id)
  }
  for (const q of bank.questions) {
    const id = unitOfTopic(course, topics.get(q.topic), q)
    if (!id || !isPick(q)) continue
    const u = unit(id)
    u.count++
    if (q.level !== 'exam') u.easy++
  }
  const rank = (id: string) => (course === 'dbms' ? Number(id) : DM_ORDER.indexOf(id) < 0 ? DM_ORDER.length : DM_ORDER.indexOf(id))
  return [...units.values()].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))
}

/** The units that are really chosen: those of the list that exist and have questions. An empty list of names means all. */
export function chosenUnits(units: readonly Unit[], names: readonly string[] | null): string[] {
  const open = units.filter((u) => u.count > 0).map((u) => u.id)
  return names === null ? open : open.filter((id) => names.includes(id))
}

/** How many questions a preset can draw from the chosen units (not above what it wants). */
export function presetSize(units: readonly Unit[], preset: PresetId, chosen: readonly string[]): number {
  const have = units.filter((u) => preset === 'exam' || chosen.includes(u.id)).reduce((n, u) => n + (preset === 'quick' ? u.easy : u.count), 0)
  return Math.min(PRESET_COUNT[preset], have)
}

/** The exam id of a preset paper. `units` null (all of them) is left out, so the link stays short. */
export function presetExamId(preset: PresetId, units: readonly string[] | null): string {
  return `preset-${preset}${units?.length ? `~${units.join('.')}` : ''}`
}

export function parsePresetExamId(examId: string | null | undefined): { preset: PresetId; units: string[] | null } | null {
  const m = /^preset-(quick|standard|exam)(?:~([a-z0-9.-]+))?$/.exec(examId ?? '')
  if (!m) return null
  return { preset: m[1] as PresetId, units: m[2] ? m[2].split('.').filter(Boolean) : null }
}

function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** The levels a mixed paper takes from a unit, in turn: half Core, a quarter each Basic and Exam+. */
const MIX: BankQuestion['level'][] = ['core', 'basic', 'core', 'exam']

/**
 * The question ids of a preset paper: shared over the chosen units one question at a time (so a short paper still covers many of
 * them), never twice; "Quick check" takes Basic and Core only, the other two mix the levels. Fewer than wanted when the units
 * do not hold more.
 */
export function drawPreset(bank: ExamBank, preset: PresetId, unitNames: readonly string[] | null, seed: number, count = PRESET_COUNT[preset]): string[] {
  const units = presetUnits(bank)
  // "Exam-like" is over everything
  const chosen = chosenUnits(units, preset === 'exam' ? null : unitNames)
  const topics = new Map(bank.topics.map((t) => [t.id, t] as const))
  const rnd = mulberry32(hashString(`${preset}|${chosen.join('.')}|${seed}`))
  // each unit starts the level pattern one step further on, so a short paper holds every level too
  const base = Math.floor(rnd() * MIX.length)
  const queues = shuffle(chosen, rnd).map((id, i) => {
    const pool = shuffle(
      bank.questions.filter((q) => isPick(q) && unitOfTopic(bank.course, topics.get(q.topic), q) === id && (preset !== 'quick' || q.level !== 'exam')),
      rnd,
    )
    let turn = base + i
    const queue: string[] = []
    while (pool.length) {
      const at = pool.findIndex((q) => q.level === MIX[turn % MIX.length])
      turn++
      if (at >= 0) queue.push(pool.splice(at, 1)[0].id)
      else if (!pool.some((q) => MIX.includes(q.level))) queue.push(pool.shift()!.id)
    }
    return queue
  })
  const out: string[] = []
  for (let round = 0; out.length < count; round++) {
    let moved = false
    for (const q of queues) {
      if (out.length < count && round < q.length) {
        out.push(q[round])
        moved = true
      }
    }
    if (!moved) break
  }
  if (bank.course === 'dm') withFigures(bank, out, preset, chosen, rnd)
  if (bank.course === 'bi') withMulti(bank, out, preset, chosen, rnd)
  return shuffle(out, rnd)
}

/**
 * Swaps questions without a picture for ones with it until the paper has PRESET_FIGURES of them. A paper that already has enough
 * stays as drawn. The swap keeps the chapters and, where it can, the level: first the same chapter, else a chapter the paper
 * holds more than once.
 */
function withFigures(bank: ExamBank, ids: string[], preset: PresetId, chosen: readonly string[], rnd: () => number): void {
  const min = PRESET_FIGURES[preset] ?? 0
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  const topics = new Map(bank.topics.map((t) => [t.id, t] as const))
  const unitOf = (q: BankQuestion) => unitOfTopic(bank.course, topics.get(q.topic), q)
  let have = ids.filter((id) => byId.get(id)!.figure).length
  const spare = shuffle(
    bank.questions.filter((q) => q.figure && isPick(q) && chosen.includes(unitOf(q)) && (preset !== 'quick' || q.level !== 'exam') && !ids.includes(q.id)),
    rnd,
  )
  while (have < min && spare.length) {
    const inPaper = ids.map((id, at) => ({ at, q: byId.get(id)! }))
    const count = (u: string) => inPaper.filter((x) => unitOf(x.q) === u).length
    let best: { at: number; s: number; cost: number } | null = null
    spare.forEach((add, s) => {
      for (const { at, q } of inPaper) {
        if (q.figure) continue
        const chapter = unitOf(q) === unitOf(add) ? 0 : count(unitOf(q)) > 1 ? 2 : 4
        const cost = chapter + (q.level === add.level ? 0 : 1)
        if (!best || cost < best.cost) best = { at, s, cost }
      }
    })
    if (!best) break
    const b: { at: number; s: number } = best
    ids[b.at] = spare.splice(b.s, 1)[0].id
    have++
  }
}

/**
 * Business Intelligence: a fifth of a paper is "select all that apply", whatever the turns drew. The swap keeps the chapter,
 * so the spread stays as it was; a chapter without a spare question of the other kind is left alone.
 */
function withMulti(bank: ExamBank, ids: string[], preset: PresetId, chosen: readonly string[], rnd: () => number): void {
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  const topics = new Map(bank.topics.map((t) => [t.id, t] as const))
  const unitOf = (q: BankQuestion) => unitOfTopic(bank.course, topics.get(q.topic), q)
  const want = Math.round(ids.length * BI_MULTI_SHARE)
  let have = ids.filter((id) => byId.get(id)!.kind === 'multi').length
  const kind = have < want ? 'multi' : 'mcq'
  const spare = shuffle(bank.questions.filter((q) => q.kind === kind && isPick(q) && chosen.includes(unitOf(q)) && (preset !== 'quick' || q.level !== 'exam') && !ids.includes(q.id)), rnd)
  for (const at of shuffle(ids.map((_, i) => i), rnd)) {
    if (have === want) return
    const out = byId.get(ids[at])!
    if (out.kind === kind) continue
    const found = spare.findIndex((q) => unitOf(q) === unitOf(out))
    if (found < 0) continue
    ids[at] = spare.splice(found, 1)[0].id
    have += kind === 'multi' ? 1 : -1
  }
}

/** The exam a preset id and a seed stand for, or null for another id or when nothing can be drawn. */
export function presetExam(bank: ExamBank, examId: string, seed: number): BankExam | null {
  const p = parsePresetExamId(examId)
  if (!p) return null
  const fixed = drawPreset(bank, p.preset, p.units, seed)
  if (!fixed.length) return null
  const minutes = p.preset === 'quick' ? 0 : p.preset === 'standard' ? Math.round(fixed.length * STANDARD_PACE) : EXAM_MINUTES
  return { id: examId, title: p.preset === 'exam' ? (bank.course === 'bi' ? BI_LONG_TITLE : 'Exam-like paper') : PRESET_TITLE[p.preset], minutes, draw: [], fixed }
}

// ------------------------------------------------------------------ the last choice

export interface MockChoice {
  /** null = all units */
  units: string[] | null
  /** the timer of "Standard" */
  timer: boolean
  preset: PresetId | null
  /** Data Mining: the last exam-format card was the harder paper */
  hard?: boolean
  /** DBMS and BI Exam format: how many open questions (BI: how many practical ones) */
  open?: number
  /** BI Exam format: the optional timer, off unless asked for */
  examTimer?: boolean
}

export const choiceKey = (course: string) => `quaera.mock.pick.${course}`

export function parseChoice(text: string | null): MockChoice {
  const def: MockChoice = { units: null, timer: true, preset: null }
  try {
    const v = JSON.parse(text ?? '') as Partial<MockChoice>
    return {
      units: Array.isArray(v.units) ? v.units.filter((u): u is string => typeof u === 'string') : null,
      timer: v.timer !== false,
      preset: PRESET_IDS.includes(v.preset as PresetId) ? (v.preset as PresetId) : null,
      ...(v.hard === true && { hard: true }),
      ...(v.open !== undefined && { open: parseOpenCount(v.open) }),
      ...(v.examTimer === true && { examTimer: true }),
    }
  } catch {
    return def
  }
}
