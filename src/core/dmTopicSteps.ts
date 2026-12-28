// The right column of a Data Mining topic (`#course=dm&topic=<id>`): that topic's questions, Code tasks and calculation, in two
// groups as on the DBMS exam page. In class: Basic and Core questions, "Fix the code" and "Pick the line" tasks, the calculation.
// At home: Exam+ questions and "Write it yourself" tasks. Questions, Code tasks and calculations are numbered each on their own.
// A question keeps its place in the bank (as `&q=`); Code tasks and calculations are numbered in walking order, so their rows read
// 1, 2, 3. Walking order: the first Code task in class comes first (theory, its example, the task), then the questions.
// Pure; tests/dmTopicSteps.test.ts.
import { stepsOf } from './practiceSteps'
import { taskKind, type DmTaskKind } from './dmClass'
import { examplesOf, tasksOf, type PracticeExampleCell, type PracticeLevel, type PracticeNote, type PracticeSection, type PracticeTaskCell } from '../data/practiceBook'

const RANK: Record<PracticeLevel, number> = { basic: 0, core: 1, exam: 2 }

export interface TopicQuestion {
  id: string
  level: PracticeLevel
}
/** A Code task of the topic: where it sits in its chapter (`&code=<chapter>&t=<t>`). */
export interface TopicCode {
  id: string
  level: PracticeLevel
  kind: DmTaskKind
  chapter: string
  /** 1-based place among the chapter's tasks */
  t: number
}

export type StepKind = 'question' | 'code' | 'calc'
export interface TopicStep {
  kind: StepKind
  /** question id, code task id or generator id */
  id: string
  level: PracticeLevel | undefined
  /** the number on its chip, counted within its own kind: a question's place in the bank (as `&q=`), a Code task's and a calculation's place in walking order */
  n: number
  group: 'class' | 'home'
  /** question: 1-based place in the topic (`&q=`) */
  q?: number
  code?: TopicCode
}

export interface TopicPlan {
  /** in walking order: in class first, then at home */
  steps: TopicStep[]
  inClass: number
}

/** Each kind keeps its order, the easier first (a stable sort by level). */
const byLevel = <T extends { level: PracticeLevel | undefined }>(list: T[]) => list.map((x, i) => ({ x, i })).sort((a, b) => RANK[a.x.level ?? 'core'] - RANK[b.x.level ?? 'core'] || a.i - b.i).map((e) => e.x)

export function planTopic(questions: readonly TopicQuestion[], code: readonly TopicCode[], gens: readonly string[]): TopicPlan {
  const all: TopicStep[] = [
    ...questions.map((q, i): TopicStep => ({ kind: 'question', id: q.id, level: q.level, n: i + 1, group: q.level === 'exam' ? 'home' : 'class', q: i + 1 })),
    ...code.map((c, i): TopicStep => ({ kind: 'code', id: c.id, level: c.level, n: i + 1, group: c.kind === 'write' ? 'home' : 'class', code: c })),
    ...gens.map((g, i): TopicStep => ({ kind: 'calc', id: g, level: undefined, n: i + 1, group: 'class' })),
  ]
  const part = (group: 'class' | 'home') => (['question', 'code', 'calc'] as const).flatMap((k) => byLevel(all.filter((s) => s.group === group && s.kind === k)))
  const sorted = part('class')
  // the first Code task in class leads: the card's example is read, then it is tried, then the questions
  const lead = sorted.find((s) => s.kind === 'code')
  const inClass = lead ? [lead, ...sorted.filter((s) => s !== lead)] : sorted
  const count = { code: 0, calc: 0 }
  const steps = [...inClass, ...part('home')].map((s) => (s.kind === 'question' ? s : { ...s, n: ++count[s.kind] }))
  return { steps, inClass: inClass.length }
}

/** The Code tasks of a bank topic, in the chapters' order. A task without a `topic` belongs to no topic. */
export function codeTasksOfTopic(sections: readonly PracticeSection[], topic: string): TopicCode[] {
  const out: TopicCode[] = []
  for (const s of sections) {
    const chapter = s.id.replace(/^code-/, '')
    stepsOf(s.blocks).forEach((step, i) => {
      const task = s.blocks[step.task] as PracticeTaskCell
      if (task.topic === topic) out.push({ id: task.id, level: task.level ?? 'core', kind: taskKind(task), chapter, t: i + 1 })
    })
  }
  return out
}

/** Topics whose card leads with a later example than the first in file order (a shorter one added afterwards). */
const LEAD_EXAMPLE: Record<string, string> = { 'kmeans-01': 'dm-code-kmeans-01-exn1' }

/**
 * The code examples of the topic's study card: the first of the Code tab with that `topic`; for a topic in `LEAD_EXAMPLE`
 * that one, then the first in file order (shown folded). Empty when there is none.
 */
export function examplesOfTopic(sections: readonly PracticeSection[], topic: string): PracticeExampleCell[] {
  const all = sections.flatMap((s) => examplesOf(s).filter((e) => e.topic === topic))
  const lead = all.find((e) => e.id === LEAD_EXAMPLE[topic])
  return lead ? [lead, ...all.filter((e) => e !== lead).slice(0, 1)] : all.slice(0, 1)
}

/** The first of them, null when there is none. */
export const exampleOfTopic = (sections: readonly PracticeSection[], topic: string): PracticeExampleCell | null => examplesOfTopic(sections, topic)[0] ?? null

/** A piece of Code-tab theory on the study card: a chapter note or an example. */
export type CardTheory = { kind: 'note'; key: string; block: PracticeNote } | { kind: 'example'; key: string; block: PracticeExampleCell; folded?: boolean }

/**
 * "In Python" of a topic's card. No Code task on screen: the topic's examples. With one: what the chapter shows above it,
 * except that a topic in `LEAD_EXAMPLE` keeps its lead example first and folds the task's own.
 */
export function cardTheory(sections: readonly PracticeSection[], topic: string, taskId: string | null): CardTheory[] {
  const own = examplesOfTopic(sections, topic).map((block, i): CardTheory => ({ kind: 'example', key: block.id, block, folded: i > 0 }))
  if (!taskId) return own
  const task = theoryOfTask(sections, taskId)
  const lead = LEAD_EXAMPLE[topic]
  if (!lead || task.some((i) => i.key === lead)) return task
  return [...own.slice(0, 1), ...task.map((i): CardTheory => (i.kind === 'example' ? { ...i, folded: true } : i))]
}

/** What the chapter shows above this task (its notes and examples, as on the Code tab); empty for an id that is not a task. */
export function theoryOfTask(sections: readonly PracticeSection[], taskId: string): CardTheory[] {
  for (const s of sections) {
    const step = stepsOf(s.blocks).find((x) => (s.blocks[x.task] as PracticeTaskCell).id === taskId)
    if (!step) continue
    return step.theory.flatMap((i): CardTheory[] => {
      const block = s.blocks[i]
      if (block.kind === 'note') return [{ kind: 'note', key: `${s.id}-${i}`, block }]
      return block.kind === 'example' ? [{ kind: 'example', key: block.id, block }] : []
    })
  }
  return []
}

/** The Code task "Your turn" opens: the first Write one, else the first Fix or Pick one, null for a topic without tasks. */
export function yourTurnTask(code: readonly TopicCode[]): TopicCode | null {
  return code.find((c) => c.kind === 'write') ?? code[0] ?? null
}

/** The topic of the n-th (1-based) Code task of a chapter: null for a chapter or a task that is not there. */
export function topicOfCodeTask(sections: readonly PracticeSection[], chapter: string, t: number): string | null {
  const s = sections.find((x) => x.id === `code-${chapter}`)
  if (!s) return null
  const task = tasksOf(s)[t - 1]
  return task?.topic ?? null
}

/** The first topic that has a Code task in the chapter, in the chapter's order. */
export function firstCodeTopic(sections: readonly PracticeSection[], chapter: string): string | null {
  const s = sections.find((x) => x.id === `code-${chapter}`)
  return s ? (tasksOf(s).find((t) => t.topic)?.topic ?? null) : null
}

/**
 * The Whole project stage where a topic is used (ids of PROJECT_STAGES: `explore`, `clean`, `scale`, `kmeans`, `alt`, `profile`);
 * null for a topic the project does not touch. By the topic's group, with the one topic that has a stage of its own.
 */
const STAGE_OF_GROUP: Record<string, string> = { vis: 'explore', prep: 'clean', clust: 'kmeans', kmeans: 'kmeans', hier: 'kmeans', eval: 'kmeans', dbscan: 'alt', som: 'alt' }
const STAGE_OF_TOPIC: Record<string, string> = { 'prep-08': 'scale', 'clust-07': 'profile' }
export function projectStageOfTopic(topic: string): string | null {
  return STAGE_OF_TOPIC[topic] ?? STAGE_OF_GROUP[topic.replace(/-\d+$/, '')] ?? null
}
