// Data Governance's "Exam sprint" (`#course=dg&theory=sprint`): its facts (src/data/dgShort/sprint.json) on the shared screen
// (ExamSprint.tsx), inside the theory page. Each fact links to the chapter of its session.
import { courseHash } from '../core/courseLink'
import { parseSprint } from '../core/sprint'
import data from '../data/dgShort/sprint.json'
import { ExamSprint, type SprintCourse } from './ExamSprint'
import { sprintStore } from './sprintStore'

const home = courseHash({ course: 'dg', theory: 'sprint' })

const DG: SprintCourse = {
  id: 'dg',
  name: 'Data Governance',
  // a row's "a | b | c" is shown as three lines
  facts: parseSprint(data).facts.map((f) => (f.rows ? { ...f, rows: f.rows.map((r) => r.map((c) => c.split(' | ').join('\n'))) } : f)),
  store: sprintStore('dg'),
  linkOf: (f) => (f.session ? { href: courseHash({ course: 'dg', theory: `ch${f.session}` }), label: `Read chapter ${f.session}` } : null),
  home,
  printHash: (print) => courseHash({ course: 'dg', theory: 'sprint', print }),
}

export const DgSprint = ({ print }: { print?: number }) => <ExamSprint course={DG} print={print} />
