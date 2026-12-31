// The top bar's practice menus, split by what the learner is after: Practice (by skill: SQL, Python, Power BI), Courses (by
// university exam: DBMS, Data Mining, BPM, Data Governance, Business Intelligence) and Projects. Where the three buttons do not fit the header they fold into one "Practice"
// menu with the same three groups. A first row goes back to the practice opened last (a course page's one shows under Courses).
// Help > Practice opens the folded menu (the buttons are not on a phone). The worked examples on the demo shop are their own
// dialog (src/ui/Practice.tsx).
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown, FolderKanban, GraduationCap } from 'lucide-react'
import { Menu, type MenuItem } from './Menu'
import { practiceContinue } from './PracticeBook'
import { openCoursePage, openCourseTheory } from './courseOpen'
import { openTriggerProject } from './project/projectOpen'
import { openVerifyKeys } from './VerifyKeys'
import { openSheet, resetSheet, restoreLibraryTables } from './starterSheets'
import { chooseSqlPractice, openBuild, openPipeline, openPractice, openPracticeBook, openPracticeMenu, useLab } from './store'
import { PRACTICE_NAMES } from '../core/practiceLast'
import { SECTION_TASKS as EXAM_TASKS } from '../data/examPrep'
import { SECTION_TASKS as SQL_TASKS } from '../data/sqlPractice'
import { SECTION_TASKS as PY_TASKS } from '../data/pyPractice'
import { SHEETS } from '../data/starterSheets'

/** `#mock=dbms` / `#mock=dm` / `#mock=bpm` / `#mock=dg` / `#mock=bi`: timed mock exams over the page; the practice page underneath is closed, as for the other full pages. */
const openMockExam = (course: 'dbms' | 'dm' | 'bpm' | 'dg' | 'bi') => {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = `#mock=${course}`
}

const count = (sections: { taskIds: readonly string[] }[]) => sections.reduce((n, s) => n + s.taskIds.length, 0)
const tasks = (n: number) => (n ? `${n} task${n === 1 ? '' : 's'}` : undefined)

type Name = 'practice' | 'courses' | 'projects'

function groups(ready: boolean) {
  const practice: MenuItem[] = [
    { heading: 'SQL' },
    [PRACTICE_NAMES.sql, () => openPracticeBook('sql'), { keys: tasks(count(SQL_TASKS)) }],
    ['Library sheet', () => void openSheet('library'), { disabled: !ready, keys: tasks(SHEETS.library.tasks.length) }],
    ['Demo shop sheet', () => void openSheet('demo'), { disabled: !ready, keys: tasks(SHEETS.demo.tasks.length) }],
    ['Restore library tables', () => void restoreLibraryTables(), { disabled: !ready }],
    ['Reset this sheet…', resetSheet],
    'separator',
    { heading: 'Python and Power BI' },
    [PRACTICE_NAMES.python, () => openPracticeBook('python'), { keys: tasks(count(PY_TASKS)) }],
    [PRACTICE_NAMES.powerbi, () => openPracticeBook('powerbi')],
  ]
  const courses: MenuItem[] = [
    { heading: 'DBMS' },
    [PRACTICE_NAMES.exam, () => chooseSqlPractice('exam'), { keys: tasks(count(EXAM_TASKS)) }],
    ['Mock exam: DBMS (beta)', () => openMockExam('dbms')],
    'separator',
    { heading: 'Data Mining' },
    // one entry like DBMS: the course page holds the cards, tests, Calculation practice and the Whole project in its own rail
    ['Data Mining: theory and practice', () => openCoursePage('dm'), { keys: '79 topics' }],
    ['Mock exam: Data Mining (beta)', () => openMockExam('dm')],
    'separator',
    { heading: 'Business Process Management' },
    ['BPM: Theory in short', () => openCourseTheory('bpm'), { keys: '8 chapters' }],
    ['Mock exam: BPM (beta)', () => openMockExam('bpm')],
    'separator',
    { heading: 'Data Governance' },
    ['DG: Theory in short', () => openCourseTheory('dg'), { keys: '6 chapters' }],
    ['Mock exam: DG (beta)', () => openMockExam('dg')],
    'separator',
    { heading: 'Business Intelligence' },
    ['BI: Theory in short', () => openCourseTheory('bi'), { keys: '7 chapters' }],
    ['Mock exam: BI (beta)', () => openMockExam('bi')],
    'separator',
    ['Verify the answer keys (DBMS, DM)', () => openVerifyKeys()],
  ]
  const projects: MenuItem[] = [
    ['Build it by hand', () => openBuild('kaiyo-sales')],
    ['Data pipeline: an overview', () => openPipeline('kaiyo-sellout')],
    ['Trigger project: River Kayaks (T-SQL)', () => openTriggerProject('kayaks')],
    ['Worked examples: demo shop', () => openPractice()],
  ]
  return { practice, courses, projects }
}

const TITLES: Record<Name, string> = {
  practice: 'Practice: by skill (SQL, Python, Power BI)',
  courses: 'Courses: by university exam (DBMS, Data Mining, BPM, DG, BI)',
  projects: 'Projects: build and read a whole data flow',
}

/** One header button with its menu under it. */
function MenuButton({ label, icon, open, onToggle, onOpenKey, ready, title, children }: { label: string; icon: ReactNode; open: boolean; onToggle: () => void; onOpenKey: () => void; ready: boolean; title: string; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <div className="relative">
      <button
        ref={button}
        className="btn btn-ghost"
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && ready) {
            e.preventDefault()
            onOpenKey()
          }
        }}
        disabled={!ready}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        data-menu-button={label}
      >
        {icon} {label} <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && children}
    </div>
  )
}

export function PracticeMenu() {
  const open = useLab((s) => s.practiceMenu)
  const ready = useLab((s) => s.engine.status === 'ready')
  const root = useRef<HTMLDivElement>(null)
  const [three, setThree] = useState(true)
  // Three buttons while the header holds them, else one. Measured on the header itself (its own pixels, so the text size under Aa
  // counts): when the three overflow it, fold and remember how wide it needed to be; unfold once it is that wide.
  const need = useRef(0)
  useLayoutEffect(() => {
    const header = root.current?.closest('header')
    if (!header || typeof ResizeObserver === 'undefined') return
    const fit = () => {
      if (root.current?.querySelector('[data-menu-button="Courses"]')) {
        if (header.scrollWidth > header.clientWidth + 1) {
          need.current = header.scrollWidth
          setThree(false)
        }
      } else if (need.current && header.clientWidth >= need.current) setThree(true)
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(header)
    for (const child of Array.from(header.children)) watch.observe(child)
    return () => watch.disconnect()
  }, [three])
  // what Continue says is read when a menu opens: the progress may have moved since
  const last = useMemo(() => (open ? practiceContinue() : null), [open])
  const focus = (name: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-menu-button="${name}"]`)?.focus({ preventScroll: true }))
  const g = groups(ready)
  const cont = (c: NonNullable<typeof last>): MenuItem[] => [[`Continue: ${c.label}`, c.open], 'separator']
  const close = (name: string) => () => {
    openPracticeMenu(false)
    focus(name)
  }
  // folded: one menu, the three groups under their own headings (the sub-headings drop, the item names say it)
  const plain = (items: MenuItem[]) => items.filter((i) => !(typeof i === 'object' && !Array.isArray(i)))
  const folded: MenuItem[] = [
    ...(last ? cont(last) : []),
    { heading: 'Practice' },
    ...plain(g.practice),
    'separator',
    { heading: 'Courses' },
    ...plain(g.courses),
    'separator',
    { heading: 'Projects' },
    ...g.projects,
  ]
  const wide = (name: Name, icon: ReactNode, label: string) => {
    const mine = last && (name === 'courses' ? (last.kind === 'exam' || last.kind === 'dm') : name === 'practice' && last.kind !== 'exam' && last.kind !== 'dm')
    return (
      <MenuButton key={name} label={label} icon={icon} open={open === name} onToggle={() => openPracticeMenu(open === name ? false : name)} onOpenKey={() => openPracticeMenu(name)} ready={ready} title={TITLES[name]}>
        <Menu items={[...(mine ? cont(last!) : []), ...g[name]]} close={close(label)} label={label} align="left" scroll focusFirst />
      </MenuButton>
    )
  }
  return (
    <div className="relative flex items-center gap-1 sm:gap-3" data-testid="practice-menu" ref={root}>
      <span className="hidden sm:contents">
        {three ? (
          <>
            {wide('practice', <GraduationCap size={15} />, 'Practice')}
            {wide('courses', <BookOpen size={15} />, 'Courses')}
            {wide('projects', <FolderKanban size={15} />, 'Projects')}
          </>
        ) : (
          <MenuButton label="Practice" icon={<GraduationCap size={15} />} open={open === 'all'} onToggle={() => openPracticeMenu(open === 'all' ? false : 'all')} onOpenKey={() => openPracticeMenu('all')} ready={ready} title="Practice, courses and projects">
            {null}
          </MenuButton>
        )}
      </span>
      {/* The folded menu hangs from the whole group: under the single button, or, from Help > Practice, where the buttons are not shown (a phone) */}
      {open === 'all' && <Menu items={folded} close={close('Practice')} label="Practice" align="left" scroll focusFirst />}
    </div>
  )
}
