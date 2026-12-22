// "Course coverage" in the header of the Data Mining course's All topics page, as on the DBMS exam page: a panel with a row per
// chapter. Numbers from src/core/dmCoverage.ts; a topic without practice is named under the table, not averaged away.
import { useEffect, useMemo, useRef, useState } from 'react'
import { PieChart } from 'lucide-react'
import { courseHash } from '../core/courseLink'
import { DM_COVERAGE_RULE, dmCoverage } from '../core/dmCoverage'
import type { CoursePart } from '../core/dmCourse'
import type { ExamBank } from '../core/examBank'
import type { PracticeSection } from '../data/practiceBook'
import './practiceSteps.css'
import './dmCourse.css'

const Count = ({ have, of }: { have: number; of: number }) => (
  <td className="ps-cov-pct" data-full={have === of || undefined}>
    {have}/{of}
  </td>
)

/** `code` and `project`: the task files, null while they load. */
export function DmCoverageButton({ bank, parts, code, project }: { bank: ExamBank; parts: readonly CoursePart[]; code: readonly PracticeSection[] | null; project: readonly PracticeSection[] | null }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  const rows = useMemo(() => (open && code?.length && project?.length ? dmCoverage(bank, parts, code, project) : null), [open, bank, parts, code, project])
  const sum = (k: 'topics' | 'cards' | 'tests' | 'practice') => (rows ?? []).reduce((n, r) => n + r[k], 0)
  const gaps = (rows ?? []).filter((r) => r.without.length > 0)
  return (
    <div ref={box} className="ps-coverage ps-coverage-static">
      <button type="button" className="mk-btn" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="dm-coverage-button">
        <PieChart size={14} /> <span className="max-sm:hidden">Course coverage</span>
        <span className="sm:hidden">Coverage</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Course coverage" className="ps-pop ps-pop-wide dc-cov" data-testid="dm-coverage">
          <div className="font-semibold">Course coverage</div>
          {!rows ? (
            <p className="m-0 mt-1" data-testid="dm-coverage-wait">
              {code && project ? 'The task files could not be loaded. Reload the page, or try again with a network.' : 'Counting…'}
            </p>
          ) : (
            <>
              <table className="ps-cov">
                <thead>
                  <tr>
                    <th scope="col">Chapter</th>
                    <th scope="col">Topics</th>
                    <th scope="col">Theory card</th>
                    <th scope="col">Test questions</th>
                    <th scope="col">Practice</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} data-chapter={r.id}>
                      <th scope="row">
                        <a href={courseHash({ course: 'dm', chapter: r.id })} onClick={() => setOpen(false)}>
                          {r.n}. {r.name}
                        </a>
                      </th>
                      <td className="ps-cov-pct">{r.topics}</td>
                      <Count have={r.cards} of={r.topics} />
                      <Count have={r.tests} of={r.topics} />
                      <Count have={r.practice} of={r.topics} />
                    </tr>
                  ))}
                  <tr data-testid="dm-coverage-total">
                    <th scope="row">Whole course</th>
                    <td className="ps-cov-pct">{sum('topics')}</td>
                    <Count have={sum('cards')} of={sum('topics')} />
                    <Count have={sum('tests')} of={sum('topics')} />
                    <Count have={sum('practice')} of={sum('topics')} />
                  </tr>
                </tbody>
              </table>
              <p className="dc-cov-rule">{DM_COVERAGE_RULE}</p>
              {gaps.length > 0 && (
                <div data-testid="dm-coverage-gaps">
                  <div className="font-semibold">No practice task yet: {sum('topics') - sum('practice')} topics</div>
                  <ul className="dc-cov-gaps">
                    {gaps.map((r) => (
                      <li key={r.id}>
                        <b>{r.name}:</b>{' '}
                        {r.without.map((t, i) => (
                          <span key={t.id}>
                            {i > 0 && ', '}
                            <a href={courseHash({ course: 'dm', topic: t.id })} onClick={() => setOpen(false)} data-gap={t.id}>
                              {r.n}.{t.n} {t.title}
                            </a>
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
