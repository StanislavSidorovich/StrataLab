// Class mode of the Data Mining course (lab.quaera.app/class/dm → `#course=dm&class=1`): the Code tab's tasks of the class's
// topics, split by kind (Fix the code and pick-one in class, write-it-yourself at home), and an end test on those topics only.
// The page is src/ui/DmClass.tsx, the config src/data/dmClass.ts. Pure TypeScript; tests/dmClass.test.ts.
import { taskType } from './taskType'
import { hashString, mulberry32, type BankQuestion, type ExamBank } from './examBank'
import { classPackText, CLASS_TEST_PREFIX } from './sectionTest'
import { gradableIn, paperFrom, spreadDraw, type DmTest } from './dmTest'
import { stepsOf } from './practiceSteps'
import type { PracticeBlock, PracticeSection, PracticeTaskCell } from '../data/practiceBook'

export type DmTaskKind = 'fix' | 'pick' | 'write'

/** How a task is answered: a broken start to repair, one option to pick, or code to write from nothing. */
export const taskKind = (t: PracticeTaskCell): DmTaskKind => {
  const type = taskType(t)
  return type === 'choose' ? 'pick' : type
}

export const KIND_NAMES: Record<DmTaskKind, string> = { fix: 'Fix the code', pick: 'Pick the line', write: 'Write it yourself' }

/** `dm-code-kmeans-03` → `kmeans`; null for an id of another shape. */
export const groupOfTask = (id: string): string | null => /^dm-code-([a-z]+)-\d+$/.exec(id)?.[1] ?? null

/** The bank topics of a group: `kmeans` → kmeans-01, kmeans-02... in the bank's order. */
export const topicsOfGroup = (bank: ExamBank, group: string): string[] => bank.topics.filter((t) => new RegExp(`^${group}-\\d+$`).test(t.id)).map((t) => t.id)

// ------------------------------------------------------------------ the address

export interface DmClassRoute {
  /** `&t=`: the task on screen, from 1; null: the first not solved */
  t: number | null
  /** `&quiz=1`: the end test */
  quiz: boolean
  seed: number | null
}

/** `#course=dm&class=1[&t=3]` and `#course=dm&class=1&quiz=1[&seed=7]`; null for any other address. */
export function dmClassFromHash(hash: string): DmClassRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (p.get('course')?.toLowerCase() !== 'dm' || p.get('class') !== '1') return null
  const t = /^[1-9][0-9]{0,2}$/.test(p.get('t') ?? '') ? Number(p.get('t')) : null
  const seed = /^[1-9][0-9]{0,8}$/.test(p.get('seed') ?? '') ? Number(p.get('seed')) : null
  return { t, quiz: p.get('quiz') === '1', seed }
}

export const dmClassHash = (t?: number | null): string => `#course=dm&class=1${t && t > 0 ? `&t=${Math.floor(t)}` : ''}`
export const dmClassQuizHash = (seed?: number | null): string => `#course=dm&class=1&quiz=1${seed && seed > 0 ? `&seed=${Math.floor(seed)}` : ''}`

// ------------------------------------------------------------------ which tasks

export interface HomeTask {
  task: PracticeTaskCell
  /** the Code tab's chapter and the task's place in it, from 1 (`&code=<chapter>&t=<n>`) */
  chapter: string
  t: number
}

export interface ClassGroup {
  id: string
  /** the class's tasks of this group (fix, pick) in the files' order */
  tasks: PracticeTaskCell[]
  /** the others, for home */
  home: HomeTask[]
}

export interface ClassPlan {
  groups: ClassGroup[]
  /** configured groups no task has: skipped, and said so on the page */
  unknown: string[]
  /** the class's tasks (all groups) as one section's blocks: each task after the notes and examples it needs, once */
  blocks: PracticeBlock[]
  /** the class's task ids in screen order */
  ids: string[]
}

/**
 * The class's tasks out of the Code tab's chapters. `kinds` are done in class, the rest of the same groups is home work.
 * A group named twice counts once; a group with no task at all is `unknown`.
 */
export function planClass(sections: readonly PracticeSection[], groups: readonly string[], kinds: readonly string[]): ClassPlan {
  const out: ClassGroup[] = []
  const unknown: string[] = []
  const blocks: PracticeBlock[] = []
  const seen = new Set<PracticeBlock>()
  for (const id of [...new Set(groups)]) {
    const g: ClassGroup = { id, tasks: [], home: [] }
    for (const s of sections) {
      const steps = stepsOf(s.blocks)
      steps.forEach((step, i) => {
        const task = s.blocks[step.task] as PracticeTaskCell
        if (groupOfTask(task.id) !== id) return
        if (kinds.includes(taskKind(task))) {
          for (const at of step.theory) {
            const b = s.blocks[at]
            if (!seen.has(b)) (seen.add(b), blocks.push(b))
          }
          blocks.push(task)
          g.tasks.push(task)
        } else g.home.push({ task, chapter: s.id.replace(/^code-/, ''), t: i + 1 })
      })
    }
    if (g.tasks.length === 0 && g.home.length === 0) unknown.push(id)
    else out.push(g)
  }
  return { groups: out, unknown, blocks, ids: out.flatMap((g) => g.tasks.map((t) => t.id)) }
}

// ------------------------------------------------------------------ the end test

/** The class's questions: the pick-one and true/false ones of the groups' topics. */
export const classPool = (bank: ExamBank, groups: readonly string[]): BankQuestion[] => gradableIn(bank, [...new Set(groups)].flatMap((g) => topicsOfGroup(bank, g)))

/** The least questions a class test is worth giving. */
export const CLASS_TEST_MIN = 3

/** The questions a phone can run: no picture (a phone shows only the answer letters), Basic and Core (Exam+ stays for home and the mock exams). */
export const phonePool = (bank: ExamBank, groups: readonly string[]): BankQuestion[] => classPool(bank, groups).filter((q) => !q.figure && q.level !== 'exam')

/** A class test on phones asks this many questions (fewer when the topics hold fewer). */
export const PHONE_TEST_SIZE = 10
/** Under this many the page says the test is short. */
export const PHONE_TEST_WANTED = 8

/** The end-of-class test: a seeded draw spread over the topics, one point each, no penalty. Null when the groups hold too few questions. `phones`: the test for the room (see phonePool), null only when it has no question. */
export function buildClassTest(bank: ExamBank, groups: readonly string[], names: Record<string, string>, size: number, seed = 1, phones = false): DmTest | null {
  const known = [...new Set(groups)].filter((g) => topicsOfGroup(bank, g).length > 0)
  const pool = phones ? phonePool(bank, known) : classPool(bank, known)
  if (pool.length < (phones ? 1 : CLASS_TEST_MIN)) return null
  const s = seed > 0 ? seed : 1
  const examId = `dm-${phones ? 'phone' : 'class'}-${known.join('-')}`
  const paper = paperFrom(examId, s, spreadDraw(pool, size, mulberry32(hashString(`${examId}|${s}`))), 1)
  return {
    kind: 'class',
    key: `${examId}-${s}`,
    bestKey: examId,
    title: `Class test: ${known.map((g) => names[g] ?? g).join(', ')}`,
    paper,
    points: 1,
    penalty: 0,
    parts: [],
    topic: null,
    note: pool.length < (phones ? PHONE_TEST_WANTED : size) ? `Only ${pool.length} question${pool.length === 1 ? '' : 's'} on these topics${phones ? ' that a phone can show' : ''}, so the test has ${pool.length}.` : null,
    back: { href: dmClassHash(), label: 'Back to the class' },
    another: dmClassQuizHash(s + 1),
  }
}

/** The phone test as a lesson question pack: id starts with `class-` (so Exit lesson comes back to the class), same test = same room. */
export function dmPhonePack(bank: ExamBank, test: DmTest, seed: number): { id: string; text: string; count: number } {
  const id = `${CLASS_TEST_PREFIX}dm-${hashString(test.paper.examId).toString(36)}-${seed}`.slice(0, 32)
  const made = classPackText(bank, test.paper, 'dm', seed, { id, title: test.title.replace(/^Class test/, 'Class test on phones') })
  // the bank writes a symbol as $K$; the lesson page shows text as it is, so the dollar signs go
  return { ...made, text: made.text.replace(/\$([^$\\\n"]{1,40})\$/g, '$1') }
}
