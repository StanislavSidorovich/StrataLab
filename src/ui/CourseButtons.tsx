// The two ways in that every course keeps at the top of its left panel, before the list of chapters: "Theory in short" and,
// under it, "Mock exam". One component, so DBMS, Data Mining, BPM, Data Governance and Business Intelligence look the same on their course pages and theory pages.
import { BookOpen, GraduationCap } from 'lucide-react'
import './courseButtons.css'

export interface CourseButtonsProps {
  /** test ids: `<id>-theory` and `<id>-mock` */
  id: 'rail' | 'dm-rail' | 'bpm-rail' | 'dg-rail' | 'bi-rail'
  /** of "Theory in short": the chapters and the reading time, from the course's data */
  chapters: number
  minutes: number
  /** the theory page is on screen: its button is marked and does nothing, so the reader keeps the place */
  onTheoryPage?: boolean
  openTheory?: () => void
  openMock: () => void
  /** under "Mock exam": the sizes of the course's papers when they are not these */
  mockNote?: string
}

export function CourseButtons({ id, chapters, minutes, onTheoryPage = false, openTheory, openMock, mockNote = '10, 20 or 30 questions' }: CourseButtonsProps) {
  return (
    <div className="course-btns" data-testid="course-buttons">
      <button type="button" className="btn btn-primary" aria-current={onTheoryPage ? 'page' : undefined} onClick={openTheory} data-testid={`${id}-theory`}>
        <BookOpen size={15} aria-hidden="true" />
        <span>Theory in short<small>{chapters} chapters, {minutes} min</small></span>
      </button>
      <button type="button" className="btn" onClick={openMock} data-testid={`${id}-mock`}>
        <GraduationCap size={15} aria-hidden="true" />
        <span>Mock exam<small>{mockNote}</small></span>
      </button>
    </div>
  )
}
