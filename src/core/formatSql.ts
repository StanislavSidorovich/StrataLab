// "Format" of the editor: indents by the depth of brackets and BEGIN … END, and puts each clause, AND, OR and EXISTS on a line
// of its own. Only the white space between tokens changes, so words, comments and texts in quotes stay as they are; a line of the
// writer's is never joined to another. It does not parse, so code with a bracket missing is formatted as far as it goes. Pure.
import { TOKEN } from './draftReview'

/** Longer than this is left as it is. */
const MOST = 20_000

export interface Edit {
  from: number
  to: number
  insert: string
}

interface Piece {
  from: number
  to: number
  /** lower case for a word or a sign; '' for a comment, a text or a quoted name */
  t: string
  comment: boolean
}

interface Frame {
  kind: 'root' | 'paren' | 'begin' | 'case'
  /** where a clause inside starts */
  indent: number
  /** where its closing bracket or END starts */
  close: number
}

const pieces = (code: string): Piece[] =>
  [...code.matchAll(TOKEN)].map((m) => {
    const [all, line, block, , , word, other] = m
    return { from: m.index, to: m.index + all.length, t: (word ?? other ?? '').toLowerCase(), comment: line !== undefined || block !== undefined }
  })

const ALWAYS = new Set(['where', 'having', 'print', 'declare', 'rollback', 'throw', 'raiserror', 'return', 'while', 'union', 'begin', 'end', 'else'])
const JOINS = new Set(['left', 'right', 'full', 'cross', 'inner'])
/** words a new line starts with at the indent of its block; anything else carries on the line above */
const HEADS = new Set([...ALWAYS, ...JOINS, 'create', 'alter', 'drop', 'instead', 'after', 'for', 'as', 'select', 'from', 'join', 'insert', 'update', 'delete', 'set', 'if', 'group', 'order', 'values', 'go', 'commit', 'save', 'exec', 'execute', 'with'])

/** what is said or undone under an IF */
const SAID = new Set(['print', 'raiserror', 'rollback', 'throw', 'return'])

/** What `formatSql` would change, each as a small edit of its own, so that the cursor stays with its word. */
export function formatEdits(code: string): Edit[] {
  if (code.length > MOST) return []
  const list = pieces(code)
  const edits: Edit[] = []
  const stack: Frame[] = [{ kind: 'root', indent: 0, close: 0 }]
  let lineIndent = 0
  /** between CREATE TRIGGER and its AS */
  let header = false
  let between = 0
  /** an IF without BEGIN: the statement under it stands further in; -1: none */
  let underIf = -1
  /** the last piece that is not a comment, and the one before it */
  let prev = ''
  let before = ''
  /** the END just passed closed a CASE: what follows it goes on in the same line */
  let caseEnd = false
  list.forEach((p, i) => {
    const top = stack[stack.length - 1]
    const t = p.t
    const next = list.slice(i + 1).find((x) => !x.comment)?.t ?? ''
    const betweenAnd = t === 'and' && between > 0
    const wants = (): boolean => {
      if (p.comment || !i || top.kind === 'case' || prev === '.') return false
      if ((prev === 'begin' && !['tran', 'transaction', 'try', 'catch'].includes(t)) || prev === ';') return t !== ';'
      if (prev === 'end' && !caseEnd && ![';', ')', 'try', 'catch', ','].includes(t)) return true
      if (ALWAYS.has(t)) return true
      if (t === 'and') return !betweenAnd
      if (t === 'or') return !header && next !== 'alter'
      if (t === 'exists') return !['and', 'or', 'not', 'if', 'where', '(', 'when', 'while', ',', 'table', 'trigger', 'view', 'proc', 'procedure', 'function'].includes(prev)
      if (t === 'from') return prev !== 'delete'
      if (t === 'select') return !['(', 'all', 'union'].includes(prev)
      if (t === 'insert' || t === 'update' || t === 'delete') return !header && next !== '(' && !['after', 'of', 'instead', 'for', ',', 'on'].includes(prev)
      if (t === 'set') return !(['delete', 'update'].includes(prev) && before === 'on')
      if (t === 'join') return !JOINS.has(prev) && prev !== 'outer'
      if (JOINS.has(t)) return next === 'join' || next === 'outer' || next === 'apply'
      if (t === 'if') return !(next === 'exists' && ['table', 'trigger', 'view', 'proc', 'procedure', 'function'].includes(prev))
      if (t === 'group' || t === 'order') return next === 'by'
      if (t === 'instead' || t === 'after' || t === 'for') return header
      return false
    }
    const start = i ? list[i - 1].to : 0
    const gap = code.slice(start, p.from)
    let breaks = gap.split('\n').length - 1
    if (!breaks && wants()) breaks = 1
    if (breaks || !i) {
      lineIndent = (t === ')' && top.kind === 'paren') || (t === 'end' && (top.kind === 'begin' || top.kind === 'case')) ? top.close
        : t === 'and' || t === 'or' ? top.indent + 2
        : underIf === stack.length && SAID.has(t) ? top.indent + 2
        : p.comment || HEADS.has(t) || SAID.has(t) || ['', '(', ';', 'begin', 'end'].includes(prev) ? top.indent
        : top.indent + 2
      const want = '\n'.repeat(breaks) + ' '.repeat(lineIndent)
      if (want !== gap) {
        // only the part that differs: the cursor keeps its place
        let a = 0
        while (a < gap.length && a < want.length && gap[a] === want[a]) a++
        let b = 0
        while (b < gap.length - a && b < want.length - a && gap[gap.length - 1 - b] === want[want.length - 1 - b]) b++
        edits.push({ from: start + a, to: p.from - b, insert: want.slice(a, want.length - b) })
      }
    }
    if (p.comment) return
    caseEnd = false
    if (t === 'if') underIf = stack.length
    else if (underIf === stack.length && (t === 'begin' || SAID.has(t))) underIf = -1
    if (t === 'between') between++
    if (betweenAnd) between--
    if (t === 'trigger' && (prev === 'create' || prev === 'alter')) header = true
    else if (t === 'as' && header && stack.length === 1) header = false
    const inner = (kind: Frame['kind']) => stack.push({ kind, indent: lineIndent + 2, close: lineIndent })
    if (t === '(') inner('paren')
    else if (t === 'case') inner('case')
    else if (t === 'begin' && !['tran', 'transaction'].includes(next)) inner('begin')
    else if (t === ')') {
      // a CASE left open inside the brackets goes with them
      const at = stack.map((f) => f.kind).lastIndexOf('paren')
      if (at > 0) stack.length = at
    } else if (t === 'end' && (top.kind === 'begin' || top.kind === 'case')) {
      caseEnd = top.kind === 'case'
      stack.pop()
    }
    before = prev
    prev = t || "'"
  })
  return edits
}

export function formatSql(code: string): string {
  let out = ''
  let at = 0
  for (const e of formatEdits(code)) {
    out += code.slice(at, e.from) + e.insert
    at = e.to
  }
  return out + code.slice(at)
}
