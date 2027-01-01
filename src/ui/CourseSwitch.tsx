// The course's name in the header of a course page: it opens the five courses and "All courses". Switching keeps the kind of
// page (theory to theory, tests to tests, mock exam to mock exam); anything only one course has goes to the other's theory.
import { ChevronDown } from 'lucide-react'
import { useRef, useState } from 'react'
import { COURSE_IDS, COURSE_NAMES, COURSES_HASH, pageHash, type CourseId, type PageKind } from '../core/courses'
import { goToCoursePage } from './courseOpen'
import { Menu, type MenuItem } from './Menu'
import './courseSwitch.css'

export function CourseSwitch({ course, kind, compact = false }: { course: CourseId; kind: PageKind; /** the abbreviation at every width: a crowded header */ compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  const items: MenuItem[] = [
    ...COURSE_IDS.map((id): MenuItem => [COURSE_NAMES[id].name, () => id !== course && goToCoursePage(pageHash(id, kind)), { checked: id === course }]),
    'separator',
    ['All courses', () => goToCoursePage(COURSES_HASH)],
  ]
  return (
    <div
      className={`cs${compact ? ' cs-compact' : ''}`}
      onKeyDown={(e) => {
        // the page's own Escape (a section test) must not act on the key that closes the list
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          close()
        }
      }}
    >
      <button ref={button} type="button" className="cs-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`Course: ${COURSE_NAMES[course].name}. Change course`} data-testid="course-switch">
        <span className="cs-full">{COURSE_NAMES[course].name}</span>
        <span className="cs-abbr">{COURSE_NAMES[course].short}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && <Menu items={items} close={close} label="Course" align="left" focusFirst scroll />}
    </div>
  )
}
