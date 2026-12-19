// Pieces the Data Mining course page and its tests share: `code` in backticks, and a question's stem with its table and code.
import type { BankQuestion } from '../core/examBank'
import type { CoursePart } from '../core/dmCourse'
import { QuestionFigure } from './QuestionFigure'

export type CourseChapter = Omit<CoursePart, 'topics'> & { topics: (CoursePart['topics'][number] & { ids: string[] })[] }

export const LETTER = (i: number) => 'ABCD'[i]

/** `inline code` between backticks. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/)
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>
}

export function QuestionStem({ q }: { q: BankQuestion }) {
  return (
    <>
      <p className="mk-stem"><Rich text={q.stem} /></p>
      {q.table && (
        <div className="mk-tablewrap">
          <table className="mk-table">
            {q.table.caption && <caption>{q.table.caption}</caption>}
            <thead><tr>{q.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{q.table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => (v === null ? <td key={j} className="mk-null">NULL</td> : <td key={j}>{String(v)}</td>))}</tr>)}</tbody>
          </table>
        </div>
      )}
      {q.code && <pre className="mk-code">{q.code}</pre>}
      <QuestionFigure q={q} />
    </>
  )
}
