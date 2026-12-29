// The mock exam of Business Process Management (`#mock=bpm`). The official format of the real exam is not announced: the
// numbers below are a working guess and live only here. The two papers are built from the bank when it is loaded, with the
// ordinary draw of src/core/examBank.ts (one group per chapter); the bank file itself holds no exams. Pure.
import { inMock, weightedQuotas, type BankExam, type ExamBank } from './examBank'

export const BPM_FORMAT = {
  questions: 30,
  minutes: 45,
  short: { questions: 10, minutes: 15 },
  /** how the 120 questions of the planned bank are shared over chapters 1 to 8: a paper follows the same shares */
  shares: { ch1: 12, ch2: 14, ch3: 24, ch4: 12, ch5: 14, ch6: 22, ch7: 14, ch8: 8 } as Record<string, number>,
}

export const BPM_EXAM = 'bpm-exam'
export const BPM_SHORT_EXAM = 'bpm-short'

export const BPM_CHAPTER_NAMES: Record<string, string> = {
  ch1: 'Chapter 1: Introduction to BPM',
  ch2: 'Chapter 2: Process identification',
  ch3: 'Chapter 3: Process modeling (BPMN)',
  ch4: 'Chapter 4: Process discovery',
  ch5: 'Chapter 5: Qualitative analysis',
  ch6: 'Chapter 6: Quantitative analysis',
  ch7: 'Chapter 7: Process redesign',
  ch8: 'Chapter 8: Process mining',
}

/** How many questions of each chapter a paper of `count` takes: the shares, never more than the bank holds. A chapter the bank lacks gives its places to the others. */
export function bpmQuotas(bank: ExamBank, count: number): Map<string, number> {
  const part = new Map(bank.topics.map((t) => [t.id, t.part] as const))
  const available = (ch: string) => bank.questions.filter((q) => q.kind === 'mcq' && inMock(q) && part.get(q.topic) === ch).length
  return weightedQuotas(count, Object.entries(BPM_FORMAT.shares).map(([id, weight]) => ({ id, weight, available: available(id) })))
}

/** The bank with the two exam-format papers added; left as it is when it has no question of these chapters. */
export function withBpmExams(bank: ExamBank): ExamBank {
  const paper = (id: string, title: string, count: number, minutes: number): BankExam | null => {
    const draw = [...bpmQuotas(bank, count)].filter(([, n]) => n > 0).map(([ch, n]) => ({ kind: 'mcq' as const, count: n, points: 1, parts: [ch] }))
    return draw.length ? { id, title, minutes, draw, mix: true, part: 'full' } : null
  }
  const added = [
    paper(BPM_EXAM, 'Exam format', BPM_FORMAT.questions, BPM_FORMAT.minutes),
    paper(BPM_SHORT_EXAM, 'Short exam', BPM_FORMAT.short.questions, BPM_FORMAT.short.minutes),
  ].filter((e): e is BankExam => !!e && !bank.exams.some((x) => x.id === e.id))
  return added.length ? { ...bank, exams: [...added, ...bank.exams] } : bank
}

/** Where "Theory in short" treats a topic of the bank: chapters 3 and 6 are split in two, so their topics are listed by name. */
export const TOPIC_PLACE: Record<string, [chapter: string, tab?: string]> = {
  'bpm-process-parts-and-types': ['ch1', 'types'],
  'bpm-lifecycle-and-roles': ['ch1', 'lifecycle'],
  'bpm-process-architecture': ['ch2', 'levels'],
  'bpm-splitting-guidelines': ['ch2', 'split'],
  'bpm-bpmn-basics': ['ch3a'],
  'bpm-gateways-xor-and-or': ['ch3a', 'gateways'],
  'bpm-loops-and-rework': ['ch3a'],
  'bpm-data-artifacts': ['ch3b'],
  'bpm-pools-lanes-messages': ['ch3b', 'pools'],
  'bpm-decomposition': ['ch3b'],
  'bpm-events-and-exceptions': ['ch3b', 'symbols'],
  'bpm-discovery-methods': ['ch4', 'methods'],
  'bpm-quality-and-7pmg': ['ch4', 'quality'],
  'bpm-waste-analysis': ['ch5', 'wastes'],
  'bpm-issue-register': ['ch5', 'priorities'],
  'bpm-root-cause-analysis': ['ch5', 'causes'],
  'bpm-performance-measures': ['ch6a', 'measures'],
  'bpm-flow-analysis': ['ch6a', 'blocks'],
  'bpm-littles-law': ['ch6a', 'little'],
  'bpm-queuing-analysis': ['ch6b', 'formulas'],
  'bpm-simulation': ['ch6b', 'simulation'],
  'bpm-reengineering': ['ch7', 'reengineering'],
  'bpm-task-flow-heuristics': ['ch7', 'heuristics'],
  'bpm-process-heuristics': ['ch7', 'heuristics'],
  'bpm-pm-event-logs': ['ch8', 'log'],
  'bpm-pm-techniques': ['ch8', 'howto'],
  'bpm-pm-algorithms-value': ['ch8', 'petri'],
}

export function bpmTheoryPlace(topicId: string, part: string | undefined): [chapter: string, tab?: string] | null {
  if (Object.hasOwn(TOPIC_PLACE, topicId)) return TOPIC_PLACE[topicId]
  if (!part || !Object.hasOwn(BPM_CHAPTER_NAMES, part)) return null
  return [part === 'ch3' ? 'ch3a' : part === 'ch6' ? 'ch6a' : part]
}
