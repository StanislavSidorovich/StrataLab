// The top bar's Practice menu: where to practise, in four groups (exam prep, guided books task by task, free sheets on the workbench,
// projects), with a first row that goes back to the practice opened last. It opens under the button; Help > Practice opens it
// too (the button is not on a phone). The worked examples on the demo shop are their own dialog (src/ui/Practice.tsx).
import { useMemo, useRef } from 'react'
import { ChevronDown, GraduationCap } from 'lucide-react'
import { Menu, type MenuItem } from './Menu'
import { practiceContinue } from './PracticeBook'
import { openSheet, resetSheet, restoreLibraryTables } from './starterSheets'
import { chooseSqlPractice, openBuild, openPipeline, openPractice, openPracticeBook, openPracticeMenu, useLab } from './store'
import { PRACTICE_NAMES } from '../core/practiceLast'
import { SECTION_TASKS as EXAM_TASKS } from '../data/examPrep'
import { SECTION_TASKS as SQL_TASKS } from '../data/sqlPractice'
import { SECTION_TASKS as PY_TASKS } from '../data/pyPractice'
import { SHEETS } from '../data/starterSheets'

/** `#mock=dbms` / `#mock=dm`: timed mock exams over the page; the practice page underneath is closed, as for the other full pages. */
const openMockExam = (course: 'dbms' | 'dm') => {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = `#mock=${course}`
}

const count = (sections: { taskIds: readonly string[] }[]) => sections.reduce((n, s) => n + s.taskIds.length, 0)
const tasks = (n: number) => (n ? `${n} task${n === 1 ? '' : 's'}` : undefined)

export function PracticeMenu() {
  const open = useLab((s) => s.practiceMenu)
  const ready = useLab((s) => s.engine.status === 'ready')
  const button = useRef<HTMLButtonElement>(null)
  // what Continue says is read when the menu opens: the progress may have moved since
  const last = useMemo(() => (open ? practiceContinue() : null), [open])
  const close = () => {
    openPracticeMenu(false)
    button.current?.focus({ preventScroll: true })
  }
  const items: MenuItem[] = [
    ...(last ? ([[`Continue: ${last.label}`, last.open], 'separator'] as MenuItem[]) : []),
    { heading: 'Exam prep' },
    [PRACTICE_NAMES.exam, () => chooseSqlPractice('exam'), { keys: tasks(count(EXAM_TASKS)) }],
    ['Mock exam: DBMS (beta)', () => openMockExam('dbms')],
    ['Mock exam: Data Mining (beta)', () => openMockExam('dm')],
    'separator',
    { heading: 'Guided, task by task' },
    [PRACTICE_NAMES.sql, () => openPracticeBook('sql'), { keys: tasks(count(SQL_TASKS)) }],
    [PRACTICE_NAMES.python, () => openPracticeBook('python'), { keys: tasks(count(PY_TASKS)) }],
    [PRACTICE_NAMES.powerbi, () => openPracticeBook('powerbi')],
    'separator',
    { heading: 'Free practice on the workbench' },
    ['Library sheet', () => void openSheet('library'), { disabled: !ready, keys: tasks(SHEETS.library.tasks.length) }],
    ['Demo shop sheet', () => void openSheet('demo'), { disabled: !ready, keys: tasks(SHEETS.demo.tasks.length) }],
    ['Restore library tables', () => void restoreLibraryTables(), { disabled: !ready }],
    ['Reset this sheet…', resetSheet],
    'separator',
    { heading: 'Projects' },
    ['Build it by hand', () => openBuild('kaiyo-sales')],
    ['Data pipeline: an overview', () => openPipeline('kaiyo-sellout')],
    ['Worked examples: demo shop', () => openPractice()],
  ]

  return (
    <div className="relative" data-testid="practice-menu">
      <span className="hidden sm:contents">
      <button
        ref={button}
        className="btn btn-ghost"
        onClick={() => openPracticeMenu(!open)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && ready) {
            e.preventDefault()
            openPracticeMenu(true)
          }
        }}
        disabled={!ready}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Practice: guided books, free sheets on the workbench, projects"
      >
        <GraduationCap size={15} /> Practice <ChevronDown size={13} aria-hidden="true" />
      </button>
      </span>
      {open && <Menu items={items} close={close} label="Practice" align="left" scroll focusFirst />}
    </div>
  )
}
