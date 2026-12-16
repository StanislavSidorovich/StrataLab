// SQL written as one long line in a question pack (the section tests' class quiz), laid out for a projector: which texts are
// queries, and one clause per line. Pure; drawn and coloured by src/ui/SqlCode.tsx.

/** Starts like a statement or a clause (upper case, as the banks write SQL), maybe in parentheses. */
const STARTS = /^\(?\s*(?:SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER|DECLARE|EXEC|DROP|TRUNCATE|MERGE|WHILE|HAVING|WHERE)\b/
/** A query written without backticks has to look like one, not like a sentence that starts with a keyword. */
const BARE = /;\s*$|\b(?:FROM|VALUES|SET)\b/

/** A code span in a sentence from this length on gets its own block. */
export const STEM_BLOCK_MIN = 50
/** A whole option from this length on is set as a query. */
export const OPTION_BLOCK_MIN = 30

/** An option that is one query (bare, or one backtick span), without its backticks; null for words. */
export function optionSql(text: string): string | null {
  const t = text.trim()
  const span = /^`([^`]+)`$/.exec(t)
  const s = span ? span[1].trim() : t
  if (s.length < OPTION_BLOCK_MIN || !STARTS.test(s)) return null
  if (!span && (s.includes('`') || !BARE.test(s))) return null
  return s
}

export type SlidePart = { kind: 'text' | 'sql'; text: string }

/**
 * A question's sentence with its long queries (backtick spans) taken out into blocks after it: the sentence stays whole and says
 * "the query below" (or "query 1", "query 2") where the query was. Short spans stay in the text.
 */
export function stemSql(text: string): SlidePart[] {
  const pieces = text.split(/(`[^`]+`)/)
  const long = (piece: string) => {
    const span = /^`([^`]+)`$/.exec(piece)
    return span && span[1].length >= STEM_BLOCK_MIN && STARTS.test(span[1].trim()) ? span[1].trim() : null
  }
  const queries = pieces.flatMap((p) => long(p) ?? [])
  if (!queries.length) return [{ kind: 'text', text }]
  let n = 0
  const words = pieces.map((p) => (long(p) ? (queries.length > 1 ? `query ${++n}` : 'the query below') : p)).join('')
  return [{ kind: 'text', text: words.trim() }, ...queries.map((q) => ({ kind: 'sql' as const, text: q }))]
}

/** Strings, comments, [names], words, single signs; the space before each is kept as one blank. */
const TOKEN = /(\s*)(N?'(?:[^']|'')*'?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|\[[^\]]*\]?|"[^"]*"?|[A-Za-z_@#][\w@#$]*|\d+(?:\.\d+)?|[^\s])/g

const JOIN_WORDS = new Set(['LEFT', 'RIGHT', 'FULL', 'INNER', 'CROSS', 'OUTER'])
/** A subquery shorter than this stays on its line. */
const SUB_MIN = 45

interface Scope {
  /** breaks its clauses onto lines (the query itself, and a long subquery) */
  breaks: boolean
  indent: number
  joined: boolean
  /** the statement's first word */
  verb: string
}

/** One clause per line. A text that already has line breaks is left as its author wrote it. */
export function clauseLines(sql: string): string {
  const src = sql.trim()
  if (src.includes('\n')) return src
  const toks = [...src.matchAll(TOKEN)].map((m) => ({ gap: m[1] ? ' ' : '', text: m[2], up: m[2].toUpperCase(), at: m.index! + m[1].length }))
  const closeOf = (i: number) => {
    let depth = 0
    for (let k = i; k < toks.length; k++) {
      if (toks[k].text === '(') depth++
      else if (toks[k].text === ')' && --depth === 0) return toks[k].at
    }
    return src.length
  }
  const scopes: Scope[] = [{ breaks: true, indent: 0, joined: false, verb: '' }]
  let out = ''
  let fresh = true // nothing on the current line yet
  const newLine = (indent: number) => {
    out = `${out.trimEnd()}\n${' '.repeat(indent)}`
    fresh = true
  }
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    const scope = scopes[scopes.length - 1]
    const prev = toks[i - 1]?.up ?? ''
    const next = toks[i + 1]?.up ?? ''
    if (!scope.verb && /^[A-Z]/.test(t.up)) scope.verb = t.up
    let breakAt: number | null = null
    if (scope.breaks && i > 0) {
      const joinStart = JOIN_WORDS.has(t.up) && (next === 'JOIN' || JOIN_WORDS.has(next)) && !JOIN_WORDS.has(prev)
      if (t.up === 'SELECT' || t.up === 'WHERE' || t.up === 'HAVING' || t.up === 'UNION' || t.up === 'INTERSECT' || t.up === 'EXCEPT' || t.up === 'VALUES') breakAt = scope.indent
      else if (t.up === 'FROM' && prev !== 'DELETE' && prev !== 'DISTINCT') breakAt = scope.indent
      else if ((t.up === 'GROUP' || t.up === 'ORDER') && next === 'BY') breakAt = scope.indent
      else if (t.up === 'JOIN' && !JOIN_WORDS.has(prev)) breakAt = scope.indent
      else if (joinStart) breakAt = scope.indent
      else if (t.up === 'ON' && scope.joined && next !== 'DELETE' && next !== 'UPDATE') breakAt = scope.indent + 2
      else if (t.up === 'SET' && scope.verb === 'UPDATE') breakAt = scope.indent
    }
    if (t.up === 'JOIN') scope.joined = true
    if (breakAt !== null && !fresh) newLine(breakAt)
    out += fresh ? t.text : t.gap + t.text
    fresh = false
    if (t.text === '(') {
      const long = next === 'SELECT' && closeOf(i) - t.at > SUB_MIN
      scopes.push({ breaks: long, indent: long ? scope.indent + 2 : scope.indent, joined: false, verb: '' })
      if (long) newLine(scope.indent + 2)
    } else if (t.text === ')') {
      if (scopes.length > 1) scopes.pop()
    } else if (t.text === ';' && i < toks.length - 1 && scopes.length === 1) {
      scopes[0] = { breaks: true, indent: 0, joined: false, verb: '' }
      newLine(0)
    } else if (t.text.startsWith('--')) newLine(scope.indent)
  }
  return out.trimEnd()
}
