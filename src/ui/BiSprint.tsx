// Business Intelligence's "Exam sprint" (`#course=bi&theory=sprint`): its facts (src/data/biShort/sprint.json) on the shared
// screen (ExamSprint.tsx), inside the theory page. Each fact links to its chapter.
import { courseHash } from '../core/courseLink'
import { parseSprint } from '../core/sprint'
import { BI_SPRINT } from '../data/biShort/chapters'
import { ExamSprint, type SprintCourse } from './ExamSprint'
import { sprintStore } from './sprintStore'

const home = courseHash({ course: 'bi', theory: 'sprint' })

const BI: SprintCourse = {
  id: 'bi',
  name: 'Business Intelligence',
  // a card is its question and its answer: there is no longer text behind it
  facts: parseSprint(BI_SPRINT, { answerOnly: true }).facts,
  store: sprintStore('bi'),
  linkOf: (f) => (f.session ? { href: courseHash({ course: 'bi', theory: `ch${f.session}` }), label: `Read chapter ${f.session}` } : null),
  home,
  printHash: (print) => courseHash({ course: 'bi', theory: 'sprint', print }),
}

export const BiSprint = ({ print }: { print?: number }) => <ExamSprint course={BI} print={print} />
