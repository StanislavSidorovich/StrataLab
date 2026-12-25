// "Course coverage" of the Data Mining course: for every chapter, how many of its topics have a study card, a question a test can
// ask and a practice task. Counted from the cards, the bank and the task files each time, never typed by hand.
// Pure TypeScript; tests/dmCoverage.test.ts. The panel is src/ui/DmCoverage.tsx.
import type { CoursePart } from './dmCourse'
import type { ExamBank } from './examBank'
import { gradableIn } from './dmTest'
import { generatorsForTopic } from './dmGen'
import { codeTasksOfTopic } from './dmTopicSteps'
import { projectTasksOfTopic } from './dmProject'
import type { PracticeSection } from '../data/practiceBook'

export const DM_COVERAGE_RULE = 'A topic counts when it has a theory card, a pick-one or true/false question, and for practice at least one Code, Calculation or Whole project task.'

export interface TopicCoverage {
  id: string
  title: string
  /** 1-based place in its chapter */
  n: number
  card: boolean
  test: boolean
  code: boolean
  calc: boolean
  project: boolean
}

export interface ChapterCoverage {
  id: string
  name: string
  n: number
  topics: number
  cards: number
  tests: number
  practice: number
  /** the topics with no practice task, to be named on the page */
  without: TopicCoverage[]
}

export const hasPractice = (t: TopicCoverage) => t.code || t.calc || t.project

export function dmCoverage(bank: ExamBank, parts: readonly CoursePart[], code: readonly PracticeSection[], project: readonly PracticeSection[]): ChapterCoverage[] {
  return parts.map((p, pi) => {
    const topics = p.topics.map((t, ti): TopicCoverage => ({
      id: t.topic.id,
      title: t.title,
      n: ti + 1,
      card: t.card !== null,
      test: gradableIn(bank, [t.topic.id]).length > 0,
      code: codeTasksOfTopic(code, t.topic.id).length > 0,
      calc: generatorsForTopic(t.topic.id).length > 0,
      project: projectTasksOfTopic(project, t.topic.id).length > 0,
    }))
    return {
      id: p.id,
      name: p.name,
      n: pi + 1,
      topics: topics.length,
      cards: topics.filter((t) => t.card).length,
      tests: topics.filter((t) => t.test).length,
      practice: topics.filter(hasPractice).length,
      without: topics.filter((t) => !hasPractice(t)),
    }
  })
}
