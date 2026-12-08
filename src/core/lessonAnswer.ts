// The query behind a question whose right option is a number or a word ("3", "Never headlined"), run on the answer page so the class
// sees the result and not only the claim: the pack's `answerSql`, else the query written in the question's own text, its blank filled
// with the right option. Pure.
import { BLANK_RE, stemParts, type WarmOption } from './lesson'

export interface AnswerQuery {
  sql: string
  /** where it came from: a derived query that fails is not shown, the author's own is, so the mistake is seen at rehearsal */
  from: 'pack' | 'stem'
  /** it changes rows: run inside a transaction that is rolled back, and the result is the number of rows changed */
  write: boolean
}

const bare = (sql: string): string => sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^'\n]|'')*'/g, "''")
const WRITE_RE = /\b(?:insert|update|delete|merge|truncate)\b/i

/**
 * The right answer says the statement does not go through ("None: error", or it carries SQL Server's message). DuckDB lacks some of
 * SQL Server's checks (a foreign key added after the table was made), so running such a change here would contradict the slide.
 */
export const answerIsError = (right: WarmOption | undefined): boolean => !!right && (!!right.mssql || /\berror\b|\bfails?\b/i.test(right.text))

/**
 * Null when there is nothing safe or sure to run: the right option has a query of its own (it runs as before), the text holds no query,
 * more than one statement, a statement other than SELECT / INSERT / UPDATE / DELETE, or a blank left unfilled. When the answer is an
 * error, nothing is derived from the text and an `answerSql` that changes rows is not run; a SELECT the author wrote (the rows that
 * block the change, say) is.
 */
export function answerQuery(q: { question: string; options: readonly WarmOption[]; right: number; answerSql?: string }): AnswerQuery | null {
  const right = q.options[q.right]
  if (!right || right.sql) return null
  let sql = q.answerSql?.trim() ?? ''
  const from: AnswerQuery['from'] = sql ? 'pack' : 'stem'
  if (!sql) {
    if (answerIsError(right)) return null
    sql = stemParts(q.question)
      .filter((p) => p.kind === 'code')
      .map((p) => p.text)
      .join('\n')
      .trim()
    if (BLANK_RE.test(sql)) {
      const words = right.text.replace(/`/g, '').trim()
      sql = sql.replace(new RegExp(BLANK_RE.source, 'g'), () => words)
    }
  }
  const code = bare(sql).trim().replace(/;\s*$/, '')
  if (!code || code.includes(';') || BLANK_RE.test(code)) return null
  if (!/^(?:\(\s*)?(?:select|with|insert|update|delete|merge|truncate)\b/i.test(code)) return null
  const write = WRITE_RE.test(code)
  if (write && answerIsError(right)) return null
  return { sql, from, write }
}
