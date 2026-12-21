// The right column of a Data Mining topic (`#course=dm&topic=<id>`): that topic's questions, Code tasks and calculation, in two
// groups as on the DBMS exam page. In class: Basic and Core questions, "Fix the code" and "Pick the line" tasks, the calculation.
// At home: Exam+ questions and "Write it yourself" tasks. A task keeps its number whatever the group (as `classHome.ts`), only the
// walking order changes. Pure; tests/dmTopicSteps.test.ts.
import { stepsOf } from './practiceSteps'
import { taskKind, type DmTaskKind } from './dmClass'
import { examplesOf, tasksOf, type PracticeExampleCell, type PracticeLevel, type PracticeSection, type PracticeTaskCell } from '../data/practiceBook'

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
  /** the number on its chip: questions first (their place in the bank, as `&q=`), then Code tasks, then calculations; it does not move with the group */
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
    ...code.map((c, i): TopicStep => ({ kind: 'code', id: c.id, level: c.level, n: questions.length + i + 1, group: c.kind === 'write' ? 'home' : 'class', code: c })),
    ...gens.map((g, i): TopicStep => ({ kind: 'calc', id: g, level: undefined, n: questions.length + code.length + i + 1, group: 'class' })),
  ]
  const part = (group: 'class' | 'home') => (['question', 'code', 'calc'] as const).flatMap((k) => byLevel(all.filter((s) => s.group === group && s.kind === k)))
  const inClass = part('class')
  return { steps: [...inClass, ...part('home')], inClass: inClass.length }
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

/** The topic's code example for its study card: the first of the Code tab with that `topic`, null when there is none. */
export function exampleOfTopic(sections: readonly PracticeSection[], topic: string): PracticeExampleCell | null {
  for (const s of sections) {
    const hit = examplesOf(s).find((e) => e.topic === topic)
    if (hit) return hit
  }
  return null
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
