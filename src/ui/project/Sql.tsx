// The SQL of the project page, coloured (src/core/sqlColor.ts; the colours are in project.css and follow "Code: Light / Dark").
import { Fragment, useMemo, type ReactNode } from 'react'
import { sqlLines, type Segment } from '../../core/sqlColor'

export const Segments = ({ of }: { of: Segment[] }) => <>{of.map((s, i) => (s.cls ? <span key={i} className={s.cls}>{s.text}</span> : <Fragment key={i}>{s.text}</Fragment>))}</>

/** One node per line of the code. */
export const sqlNodes = (code: string): ReactNode[] => sqlLines(code).map((line, i) => <Segments key={i} of={line} />)

/** A block of code. `numbered`: with the number before every line. */
export function SqlPre({ code, className = '', numbered = false }: { code: string; className?: string; numbered?: boolean }) {
  const lines = useMemo(() => sqlLines(code), [code])
  return (
    <pre className={`mono gd-code ${className}`}>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && '\n'}
          {numbered && <span className="tp-num">{`${String(i + 1).padStart(2)}  `}</span>}
          <Segments of={line} />
        </Fragment>
      ))}
    </pre>
  )
}
