// Data Mining's "Exam sprint" (`#course=dm&sprint=1`): its facts (src/data/dmSprint.json) on the shared screen (ExamSprint.tsx).
// Each fact links to its study card.
import { courseHash } from '../core/courseLink'
import { parseSprint } from '../core/sprint'
import { CARD_TOPIC } from '../data/dmCards'
import data from '../data/dmSprint.json'
import { ExamSprint, type SprintCourse } from './ExamSprint'
import { sprintStore } from './sprintStore'

const DM: SprintCourse = {
  id: 'dm',
  name: 'Data Mining',
  facts: parseSprint(data).facts,
  store: sprintStore('dm'),
  // a fact may name a card this build does not have yet: it then has no link
  linkOf: (f) => (CARD_TOPIC[f.topic] ? { href: courseHash({ course: 'dm', topic: CARD_TOPIC[f.topic] }), label: 'Full study card' } : null),
  home: courseHash({ course: 'dm', sprint: true }),
  printHash: (print) => courseHash({ course: 'dm', sprint: true, print }),
  back: { href: courseHash({ course: 'dm' }), label: 'All topics' },
}

export const DmSprint = ({ print }: { print?: number }) => <ExamSprint course={DM} print={print} />
