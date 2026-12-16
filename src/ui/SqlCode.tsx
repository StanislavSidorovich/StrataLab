// SQL as static, coloured text: the editor's own SQL grammar, its token classes coloured in lesson.css like the editor (light and dark).
import { useMemo, type ReactNode } from 'react'
import { MSSQL, sql } from '@codemirror/lang-sql'
import { classHighlighter, highlightCode } from '@lezer/highlight'

const parser = sql({ dialect: MSSQL }).language.parser

export function SqlCode({ code }: { code: string }) {
  const parts = useMemo(() => {
    const out: ReactNode[] = []
    highlightCode(
      code,
      parser.parse(code),
      classHighlighter,
      (text, classes) => out.push(classes ? <span key={out.length} className={classes}>{text}</span> : text),
      () => out.push('\n'),
    )
    return out
  }, [code])
  return <code className="sql-code">{parts}</code>
}
