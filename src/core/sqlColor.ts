// SQL of the trigger project page as coloured segments, line by line, and the dialect its editor highlights with: SQL Server's,
// with the words SSMS also shows as keywords or functions. Pure.
import { MSSQL, SQLDialect } from '@codemirror/lang-sql'
import { highlightCode, tagHighlighter, tags as t, type Tag } from '@lezer/highlight'

const MORE_KEYWORDS = ['set', 'nocount', 'instead', 'throw', 'try', 'catch']
const FUNCTIONS = 'abs avg cast ceiling charindex coalesce concat convert count count_big dateadd datediff datename datepart eomonth floor format getdate iif isnull len lower ltrim max min newid object_id replace round row_number rtrim scope_identity string_agg substring sum sysdatetime trim try_cast try_convert upper'

export const PROJECT_SQL = SQLDialect.define({ ...MSSQL.spec, keywords: `${MSSQL.spec.keywords} ${MORE_KEYWORDS.join(' ')}`, builtin: FUNCTIONS })

/** What gets which colour (`--c-<name>` in project.css). `[names]` and `"names"` are names, not strings. */
export const SQL_TAGS: [Tag | readonly Tag[], string][] = [
  [[t.keyword, t.bool, t.null], 'kw'],
  [t.typeName, 'type'],
  [t.standard(t.name), 'fn'],
  [t.string, 'str'],
  [t.special(t.string), 'text'],
  [t.number, 'num'],
  [t.comment, 'com'],
]

const highlighter = tagHighlighter(SQL_TAGS.map(([tag, name]) => ({ tag, class: `tp-t-${name}` })))

export interface Segment {
  text: string
  cls?: string
}

/** The whole text is parsed at once (a comment or a string may run over lines), then cut into its lines. */
export function sqlLines(code: string): Segment[][] {
  const lines: Segment[][] = [[]]
  highlightCode(
    code,
    PROJECT_SQL.language.parser.parse(code),
    highlighter,
    (text, cls) => lines[lines.length - 1].push(cls ? { text, cls } : { text }),
    () => lines.push([]),
  )
  return lines
}

/** The segments of a line between two of its characters: the given text on one side of a blank. */
export function sliceSegments(line: Segment[], from: number, to: number): Segment[] {
  const out: Segment[] = []
  let at = 0
  for (const s of line) {
    const text = s.text.slice(Math.max(0, from - at), Math.max(0, to - at))
    if (text) out.push({ ...s, text })
    at += s.text.length
  }
  return out
}
