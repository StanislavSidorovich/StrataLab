// "Review my draft" on the level Blank of a trigger project: the student's text beside the sample solution, by rules, without a
// database and without running anything, so it also works on code that does not parse. It compares clauses of tokens: case, spaces,
// comments, [brackets], `;`, `dbo.`, aliases and the order of AND conditions or of an INSERT list do not count. Another right wording
// is possible, so what is compared is said as "differs"; only what SQL Server would refuse is said as certain. Check has the last
// word. Pure, no React.
import type { CodeBlock } from '../data/triggerProject/types'

export const REVIEW_MAX = 20_000

export type PartState = 'ready' | 'differs' | 'missing'

export interface ReviewPart {
  /** stable within a step: the first line of the part in the sample */
  key: number
  title: string
  state: PartState
  /** the lines of the sample that make the part */
  sample: string
}

/** `wrong`: SQL Server would refuse it (or the name does not fit); `differs`: not as the sample; `missing`: not there yet. */
export type NoteKind = 'wrong' | 'differs' | 'missing'

export interface ReviewNote {
  id: string
  kind: NoteKind
  part: number
  /** the line of the draft it is about, from 1; null: something that is not there */
  line: number | null
  /** where the ghost line stands: after this line of the draft (0: above the first) */
  after: number
  question: string
  /** the lines of the sample with their names as blanks */
  ghost: string
  answer: string
}

export interface Review {
  status: 'empty' | 'long' | 'done'
  parts: ReviewPart[]
  notes: ReviewNote[]
  /** said about the draft as a whole, e.g. that only one of two triggers is reviewed */
  aside: string | null
}

export interface ReviewInput {
  draft: string
  sample: string
  blocks?: readonly CodeBlock[]
  /** the trigger the step asks for; none for a script step */
  trigger?: string
}

// ---- tokens ----

export interface Tok {
  /** lower case, without brackets or quotes around a name */
  t: string
  from: number
  to: number
  line: number
  str?: boolean
  /** a name written in [brackets] or "quotes": whatever stands inside, it is neither a word of SQL nor a bracket */
  quoted?: boolean
}

interface Lexed {
  toks: Tok[]
  /** where a string, comment or bracket stays open: line numbers */
  open: { line: number; what: string }[]
}

export const TOKEN = /(--[^\n]*)|(\/\*[\s\S]*?(?:\*\/|$))|(N?'(?:[^']|'')*'?)|(\[[^\]\n]*\]?|"[^"\n]*"?)|(@@?\w+|#?[A-Za-z_À-￿][\w$À-￿]*|\d+(?:\.\d+)?|____)|(<>|!=|<=|>=|\+=|-=|[^\s])/g

export function lex(sql: string): Lexed {
  const toks: Tok[] = []
  const open: Lexed['open'] = []
  let line = 1
  let at = 0
  const lineOf = (i: number) => {
    while (at < i) if (sql[at++] === '\n') line++
    return line
  }
  for (const m of sql.matchAll(TOKEN)) {
    const [all, lineComment, blockComment, str, quoted, word, other] = m
    const from = m.index
    const l = lineOf(from)
    if (lineComment !== undefined) continue
    if (blockComment !== undefined) {
      if (!all.endsWith('*/') || all.length < 4) open.push({ line: l, what: 'A comment opened with /* is never closed.' })
      continue
    }
    const to = from + all.length
    if (str !== undefined) {
      const body = all.replace(/^N/i, '')
      if (body.length < 2 || !body.endsWith("'")) open.push({ line: l, what: 'A text in quotes is never closed.' })
      toks.push({ t: body.toLowerCase(), from, to, line: l, str: true })
    } else if (quoted !== undefined) toks.push({ t: all.replace(/^[["]|[\]"]$/g, '').toLowerCase(), from, to, line: l, quoted: true })
    else if (word !== undefined) toks.push({ t: word.toLowerCase(), from, to, line: l })
    else toks.push({ t: other === '!=' ? '<>' : other, from, to, line: l })
  }
  const { lone, unclosed } = matchBrackets(toks)
  for (const k of lone) open.push({ line: k.line, what: 'There is a closing bracket without an opening one.' })
  for (const k of unclosed) open.push({ line: k.line, what: 'A bracket opened here is never closed.' })
  return { toks, open }
}

/** The brackets of the code, those in strings, comments and quoted names left out: the pairs, the closing ones that close nothing and
 *  the opening ones never closed. */
export function matchBrackets(toks: readonly Tok[]): { pairs: [open: Tok, close: Tok, depth: number][]; lone: Tok[]; unclosed: Tok[] } {
  const pairs: [Tok, Tok, number][] = []
  const lone: Tok[] = []
  const stack: Tok[] = []
  for (const k of toks) {
    if (k.str || k.quoted) continue
    if (k.t === '(') stack.push(k)
    else if (k.t === ')') {
      const o = stack.pop()
      if (o) pairs.push([o, k, stack.length])
      else lone.push(k)
    }
  }
  return { pairs, lone, unclosed: stack }
}

const KEYWORDS = new Set(
  ('add after all alter and any as asc begin between break by case cast catch coalesce commit continue convert count create cross date datetime declare delete desc distinct drop else end exists for from full getdate group having identity if in inner insert instead int into is isnull join left like max min nocount not null of off on or order outer over print raiserror return right rollback rowcount select set sum table then throw top tran transaction trigger try union update values varchar view when where while with avg decimal bit nvarchar char time datediff dateadd day month year scope_identity concat').split(' '),
)

const isName = (t: Tok | undefined) => !!t && !t.str && /^[a-z_#À-￿]/.test(t.t) && !KEYWORDS.has(t.t)

/** Spellings that say the same: `INSERT INTO`, `INNER JOIN`, `ISNULL`, `CREATE OR ALTER`, an `AS` before a short name, `dbo.`, `;`. */
function plainer(toks: Tok[]): Tok[] {
  const out: Tok[] = []
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i]
    const prev = out[out.length - 1]?.t
    const next = toks[i + 1]?.t
    if (k.t === ';') continue
    if (k.t === 'dbo' && next === '.') {
      i++
      continue
    }
    if (k.t === 'into' && prev === 'insert') continue
    if ((k.t === 'inner' || k.t === 'outer') && (next === 'join' || prev === 'left' || prev === 'right' || prev === 'full')) continue
    if (k.t === 'create' && next === 'or' && toks[i + 2]?.t === 'alter') {
      out.push(k)
      i += 2
      continue
    }
    if (k.t === 'alter' && next === 'trigger') out.push({ ...k, t: 'create' })
    else if (k.t === 'isnull') out.push({ ...k, t: 'coalesce' })
    else if (k.t === 'as' && isName(toks[i + 1]) && toks[i + 2]?.t !== '(' && isName(toks[i - 1])) continue
    else out.push(k)
  }
  return out
}

// ---- short names ----

const PSEUDO = new Set(['inserted', 'deleted'])

interface Scope {
  parent: Scope | null
  names: Map<string, string>
}

/** For every token the scope of its subquery, with the short names its FROM, JOIN and UPDATE give. */
function scopes(toks: Tok[]): { scope: Scope[]; declaredAt: Set<number> } {
  const root: Scope = { parent: null, names: new Map() }
  const scope: Scope[] = []
  const stack: Scope[] = [root]
  const declaredAt = new Set<number>()
  const opened: boolean[] = []
  toks.forEach((k, i) => {
    if (k.t === '(') {
      const sub = toks[i + 1]?.t === 'select'
      if (sub) stack.push({ parent: stack[stack.length - 1], names: new Map() })
      opened.push(sub)
    } else if (k.t === ')' && opened.pop() && stack.length > 1) stack.pop()
    scope[i] = stack[stack.length - 1]
  })
  const declare = (i: number) => {
    const table = toks[i]
    if (!isName(table) && !PSEUDO.has(table?.t ?? '')) return i
    let j = i
    while (toks[j + 1]?.t === '.') j += 2
    const real = toks[j].t
    const names = scope[j].names
    names.set(real, real)
    let a = j + 1
    if (toks[a]?.t === 'as') a++
    if (isName(toks[a]) && toks[a + 1]?.t !== '.' && toks[a + 1]?.t !== '(') {
      names.set(toks[a].t, real)
      declaredAt.add(a)
      return a
    }
    return j
  }
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i].t
    if (t === 'from' || t === 'join') {
      let j = declare(i + 1)
      while (toks[j + 1]?.t === ',' && t === 'from') j = declare(j + 2)
    } else if (t === 'update' && toks[i + 1]?.t !== '(' && toks[i - 1]?.t !== 'instead' && toks[i - 1]?.t !== 'after' && toks[i - 1]?.t !== ',') {
      const name = toks[i + 1]
      if (isName(name)) scope[i + 1].names.set(name.t, scope[i + 1].names.get(name.t) ?? name.t)
    } else if (t === ')' && isName(toks[i + 1]) && toks[i + 2]?.t !== '.') {
      scope[i].names.set(toks[i + 1].t, toks[i + 1].t)
    }
  }
  return { scope, declaredAt }
}

const lookup = (s: Scope | null, name: string): string | undefined => (s ? (s.names.get(name) ?? lookup(s.parent, name)) : undefined)

// ---- clauses ----

type Kind = 'create' | 'on' | 'event' | 'as' | 'begin' | 'end' | 'nocount' | 'set' | 'insert' | 'select' | 'from' | 'join' | 'cond' | 'if' | 'print' | 'update' | 'delete' | 'declare' | 'while' | 'other'

interface Clause {
  kind: Kind
  /** where / and / or / on, for a condition */
  link: string
  /** canonical words; a column is `table.column` */
  words: string[]
  from: number
  to: number
  line: number
  lineTo: number
  depth: number
  /** first and last token */
  a: number
  b: number
}

const JOIN_WORDS = new Set(['left', 'right', 'full', 'cross'])
const STARTS = new Set(['create', 'on', 'instead', 'after', 'for', 'begin', 'end', 'set', 'insert', 'select', 'from', 'join', 'where', 'and', 'or', 'if', 'else', 'print', 'update', 'delete', 'declare', 'while', 'values', 'group', 'order', 'having', 'union', 'nocount', 'rollback', 'return', 'raiserror', 'throw'])

/** Where each clause begins. */
function heads(toks: Tok[]): number[] {
  const out: number[] = [0]
  let between = 0
  let cases = 0
  /** the header of the trigger is not over until its AS */
  let header = toks.some((k, i) => k.t === 'trigger' && toks[i - 1]?.t === 'create')
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i].t
    const prev = toks[i - 1]?.t
    let start = false
    if (toks[i].str) continue
    if (t === 'between') between++
    if (t === 'case') cases++
    if (t === 'end' && cases) {
      cases--
      continue
    }
    if (t === 'and' && between) {
      between--
      continue
    }
    if (t === 'as') {
      start = header && !out.includes(i)
      if (start) {
        out.push(i)
        out.push(i + 1)
        header = false
      }
      continue
    }
    if (t === 'begin') header = false
    if (JOIN_WORDS.has(t) && (toks[i + 1]?.t === 'join' || toks[i + 1]?.t === 'outer')) start = true
    else if (t === 'join') start = !JOIN_WORDS.has(prev ?? '')
    else if (t === '@@rowcount') start = !['if', '=', 'set', 'select', 'while', ',', '(', 'and', 'or', '+', 'return'].includes(prev ?? '')
    else if (STARTS.has(t)) {
      start = true
      if (t === 'on' && (prev === 'nocount' || toks[i - 2]?.t === 'set')) start = false
      if (t === 'nocount' && prev === 'set') start = false
      if ((t === 'insert' || t === 'update' || t === 'delete') && header && (prev === 'of' || prev === 'after' || prev === 'for' || prev === ',')) start = false
      if (t === 'if' && toks[i + 1]?.t === 'exists' && prev === 'drop') start = false
      if (t === 'or' && toks[i + 1]?.t === 'alter') start = false
    }
    if (start) out.push(i)
  }
  return [...new Set(out)].filter((i) => i < toks.length).sort((a, b) => a - b)
}

const COMPARE = new Set(['=', '<>', '<', '>', '<=', '>='])

/** `a >= b` as `b <= a`, and the two sides of `=` in one order. */
function turned(words: string[]): string[] {
  const at = words.findIndex((w) => COMPARE.has(w))
  if (at <= 0 || words.filter((w) => COMPARE.has(w)).length !== 1) return words
  const op = words[at]
  const [l, r] = [words.slice(0, at), words.slice(at + 1)]
  // by column name first, so a column written without its table sorts the same
  const bare = (x: string[]) => `${x.map(columnOf).join(' ')} ${x.join(' ')}`
  if (op === '>' || op === '>=') return [...r, op === '>' ? '<' : '<=', ...l]
  if ((op === '=' || op === '<>') && bare(l) > bare(r)) return [...r, op, ...l]
  return words
}

function clausesOf(toks: Tok[], fallback?: Map<string, string>): Clause[] {
  if (!toks.length) return []
  const { scope, declaredAt } = scopes(toks)
  const depth: number[] = []
  let d = 0
  toks.forEach((k, i) => {
    if (k.t === ')') d = Math.max(0, d - 1)
    depth[i] = d
    if (k.t === '(') d++
  })
  const at = heads(toks)
  return at.map((a, n): Clause => {
    const b = (at[n + 1] ?? toks.length) - 1
    const first = toks[a].t
    let kind: Kind = 'other'
    let link = ''
    if (first === 'create') kind = 'create'
    else if (first === 'on') kind = 'on'
    else if (first === 'instead' || first === 'after' || first === 'for') kind = 'event'
    else if (first === 'where' || first === 'and' || first === 'or') (kind = 'cond'), (link = first)
    else if (first === '@@rowcount') kind = 'if'
    else if (first === 'join' || JOIN_WORDS.has(first)) kind = 'join'
    else if (first === 'set' && toks[a + 1]?.t === 'nocount') kind = 'nocount'
    else if (['as', 'begin', 'end', 'nocount', 'set', 'insert', 'select', 'from', 'if', 'print', 'update', 'delete', 'declare', 'while'].includes(first)) kind = first as Kind
    // `ON` of a trigger names a table, `ON` of a join is a condition
    if (kind === 'on' && !toks.slice(0, a).every((k) => !['from', 'join', 'select', 'insert', 'update'].includes(k.t))) (kind = 'cond'), (link = 'on')

    const words: string[] = []
    // what a message says is the writer's own: that there is one, at this place, is what counts
    const message = first === 'print' || first === 'raiserror' || first === 'throw'
    if (message) words.push(first, 'message')
    for (let i = message ? b + 1 : a; i <= b; i++) {
      const k = toks[i]
      if (declaredAt.has(i) || k.t === '(' || k.t === ')') continue
      if (i === a && (link || first === 'for')) {
        if (first === 'for') words.push('after')
        continue
      }
      if (toks[i + 1]?.t === '.' && toks[i + 2]) {
        const q = k.t
        const real = lookup(scope[i], q) ?? fallback?.get(q) ?? q
        words.push(`${real}.${toks[i + 2].t}`)
        i += 2
      } else words.push(k.t)
    }
    if (kind === 'select' && /^(1|\*|'x'|top)$/.test(words[1] ?? '') && toks[a - 1]?.t === '(' && toks[a - 2]?.t === 'exists') words.splice(1, words.length - 1, '1')
    // UPDATE by a short name is an update of that table
    if (kind === 'update' && words[1]) words[1] = lookup(scope[a + 1] ?? scope[a], words[1]) ?? words[1]
    if (kind === 'event') words.splice(0, words.length, ...words.filter((w) => !['of', ','].includes(w)).sort())
    return { kind, link, words: kind === 'cond' || kind === 'if' ? turned(words) : words, from: toks[a].from, to: toks[b].to, line: toks[a].line, lineTo: toks[b].line, depth: depth[a], a, b }
  })
}

const columnOf = (w: string) => w.slice(w.indexOf('.') + 1)
const sameWord = (a: string, b: string) => a === b || ((!a.includes('.') || !b.includes('.')) && columnOf(a) === columnOf(b) && /^[a-z_]/.test(columnOf(a)))
const sameWords = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => sameWord(w, b[i]))

/** The items of a comma list, brackets aside. */
function items(toks: Tok[], a: number, b: number): [number, number][] {
  const out: [number, number][] = []
  let d = 0
  let from = a
  for (let i = a; i <= b; i++) {
    if (toks[i].t === '(') d++
    else if (toks[i].t === ')') d--
    else if (toks[i].t === ',' && d === 0) {
      out.push([from, i - 1])
      from = i + 1
    }
  }
  out.push([from, b])
  return out
}

function score(s: Clause, d: Clause): number {
  const family = (k: Kind) => (k === 'from' || k === 'join' ? 'from' : k)
  if (family(s.kind) !== family(d.kind)) return 0
  if (sameWords(s.words, d.words) && s.kind === d.kind && !(s.link && d.link && s.link !== 'where' && d.link !== 'where' && s.link !== d.link && s.link !== 'on' && d.link !== 'on')) return 2
  const [x, y] = [s.words.map(columnOf), d.words.map(columnOf)]
  const left = [...y]
  let both = 0
  for (const w of x) {
    const i = left.indexOf(w)
    if (i >= 0) (both++, left.splice(i, 1))
  }
  return (2 * both) / (x.length + y.length || 1) - (s.depth === d.depth ? 0 : 0.05)
}

const ONE_OF: Kind[] = ['create', 'on', 'event', 'nocount', 'insert', 'update', 'delete', 'print', 'if', 'while']

/** Which clause of the draft stands for which of the sample: the equal ones first, then the closest. */
function pair(sample: Clause[], draft: Clause[]): (number | null)[] {
  const all: { s: number; d: number; v: number }[] = []
  sample.forEach((s, i) => draft.forEach((d, j) => {
    const v = score(s, d)
    const only = ONE_OF.includes(s.kind) && s.kind === d.kind
    if (v >= 0.3 || only) all.push({ s: i, d: j, v: only ? Math.max(v, 0.3) : v })
  }))
  all.sort((x, y) => y.v - x.v || Math.abs(x.s / sample.length - x.d / draft.length) - Math.abs(y.s / sample.length - y.d / draft.length))
  const out: (number | null)[] = sample.map(() => null)
  const taken = new Set<number>()
  for (const p of all) {
    if (out[p.s] !== null || taken.has(p.d)) continue
    out[p.s] = p.d
    taken.add(p.d)
  }
  return out
}

/** An INSERT list and the values selected for it, as pairs: the same pairs in another order save the same rows. */
function pairsOf(toks: Tok[], clauses: Clause[], insert: number): { pairs: string[]; columns: number; values: number; select: number } | null {
  const ins = clauses[insert]
  const open = toks.slice(ins.a, ins.b + 1).findIndex((k) => k.t === '(') + ins.a
  const select = clauses.findIndex((c, i) => i > insert && c.kind === 'select' && c.depth === ins.depth)
  if (open < ins.a || select !== insert + 1) return null
  const sel = clauses[select]
  const close = ins.b
  if (toks[close].t !== ')') return null
  const columns = items(toks, open + 1, close - 1)
  const values = items(toks, sel.a + 1, sel.b)
  if (values.some(([a, b]) => toks.slice(a, b + 1).some((k) => k.t === '*' && b === a))) return null
  const text = ([a, b]: [number, number]) => toks.slice(a, b + 1).map((k) => k.t).join(' ')
  return { pairs: columns.map((c, i) => `${text(c)}=${(values[i] ? text(values[i]) : '').replace(/^\w+ \. /, '')}`).sort(), columns: columns.length, values: values.length, select }
}

/** How many bracket pairs hold an OR of their own, not one of a query inside. */
function orBrackets(toks: Tok[]): number {
  const stack: { or: boolean; query: boolean }[] = []
  let n = 0
  toks.forEach((k, i) => {
    if (k.t === '(') stack.push({ or: false, query: toks[i + 1]?.t === 'select' })
    else if (k.t === 'or' && stack.length) stack[stack.length - 1].or = true
    else if (k.t === ')') {
      const top = stack.pop()
      if (top?.or && !top.query) n++
    }
  })
  return n
}

// ---- parts ----

/** The parts of a sample without `blocks`: what each kind of clause is for. */
function ownParts(clauses: Clause[], lines: number): CodeBlock[] {
  const groupOf = (c: Clause, i: number): string => {
    if (c.depth > 0) return ''
    if (['create', 'on', 'event', 'as', 'nocount'].includes(c.kind) || (c.kind === 'begin' && i < 6)) return 'When does the code run?'
    if (['insert', 'update', 'delete', 'set'].includes(c.kind)) return 'What is changed?'
    if (['select', 'from', 'join'].includes(c.kind)) return 'Which rows come in?'
    if (c.kind === 'cond') return 'Which rows are good?'
    if (c.kind === 'if' || c.kind === 'print') return 'What is said afterwards?'
    return ''
  }
  const out: CodeBlock[] = []
  clauses.forEach((c, i) => {
    const q = groupOf(c, i)
    const last = out[out.length - 1]
    if (!last) out.push({ from: c.line, to: c.lineTo, question: q || 'The code', why: '' })
    else if (!q || q === last.question || c.line <= last.to) last.to = Math.max(last.to, c.lineTo)
    else out.push({ from: c.line, to: c.lineTo, question: q, why: '' })
  })
  if (out.length) out[out.length - 1].to = lines
  return out
}

// ---- words ----

const TABLE_OF = (c: Clause) => c.words[c.words.indexOf(c.kind === 'join' ? 'join' : 'from') + 1]

function questionFor(c: Clause, inside: boolean): string {
  switch (c.kind) {
    case 'create': return 'What must the trigger be called? Look at the name the step asks for.'
    case 'on': return 'Which table is the trigger on?'
    case 'event': return 'Does it run instead of the command or after it, and for which command?'
    case 'as': case 'begin': case 'end': return 'What stands between the event and the first statement, and what closes the code?'
    case 'nocount': return 'What stops the extra "rows affected" messages, and where does that line stand?'
    case 'insert': return 'Which table gets the rows, and which columns?'
    case 'update': return 'Which table is changed?'
    case 'delete': return 'Which table do rows leave?'
    case 'set': return 'Which columns change, and to what?'
    case 'select': return inside ? 'What does the query in brackets select? Only whether there is a row counts.' : 'Which values are saved, in the order of the columns?'
    case 'from': return inside ? 'Which table does the query in brackets have to look in?' : 'Where do the rows come from, and under which short name?'
    case 'join': return 'Which other table is needed, and how do its rows find their match?'
    case 'cond': return inside ? 'What must match between the row inside and the new row?' : 'Which rows are good: what must be true of them?'
    case 'if': return 'How do you know that some rows were left out? Compare with which rows?'
    case 'print': return 'What is the person told when rows are left out?'
    default: return 'What is missing at this place?'
  }
}

/** A line of the sample with its names and values as blanks: the shape of the line, not the answer. */
export const skeletonLine = (line: string) =>
  line.replace(/'(?:[^']|'')*'|(?<![@\w])[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?|(?<![@\w.])\d+(?:\.\d+)?/g, (w) => (KEYWORDS.has(w.toLowerCase()) ? w : '____'))

// ---- the review ----

interface Issue {
  /** the line of the sample it belongs to: issues of one line are one note */
  at: number
  to: number
  kind: NoteKind
  line: number | null
  after: number
  question: string
  group?: string
}

/** The trigger of the expected name, else the first, when the text holds more than one. */
function chosen(toks: Tok[], trigger: string | undefined): { toks: Tok[]; aside: string | null } {
  const starts = toks.flatMap((k, i) => (k.t === 'create' && toks[i + 1]?.t === 'trigger' ? [i] : []))
  if (starts.length < 2) return { toks, aside: null }
  const mine = starts.find((i) => toks[i + 2]?.t === trigger?.toLowerCase()) ?? starts[0]
  const next = starts[starts.indexOf(mine) + 1] ?? toks.length
  const cut = toks.slice(mine, next).filter((k) => k.t !== 'go')
  return { toks: cut, aside: `There are ${starts.length} triggers in the editor. Only ${toks[mine + 2]?.t ?? 'the first'} is reviewed.` }
}

export function reviewDraft({ draft, sample, blocks, trigger }: ReviewInput): Review {
  const sampleLines = sample.split('\n')
  const sToks = plainer(lex(sample).toks)
  const s = clausesOf(sToks)
  const parts = (blocks?.length ? [...blocks] : ownParts(s, sampleLines.length)).map((b) => ({ ...b }))
  const partOf = (line: number) => {
    const i = parts.findIndex((p) => line <= p.to)
    return i < 0 ? parts.length - 1 : i
  }
  const view = (state: (i: number) => PartState): ReviewPart[] => parts.map((p, i) => ({ key: p.from, title: p.question, state: state(i), sample: sampleLines.slice(p.from - 1, p.to).join('\n') }))
  const none = (status: Review['status'], aside: string | null): Review => ({ status, parts: view(() => 'missing'), notes: [], aside })
  if (draft.length > REVIEW_MAX) return none('long', `This is more than ${REVIEW_MAX.toLocaleString('en')} characters: too long to review.`)
  const lexed = lex(draft)
  const { toks, aside } = chosen(plainer(lexed.toks), trigger)
  if (!toks.length) return none('empty', null)

  const sampleNames = new Map<string, string>()
  const own = scopes(sToks)
  for (const scope of new Set(own.scope)) for (const [k, v] of scope.names) sampleNames.set(k, v)
  const d = clausesOf(toks, sampleNames)
  const to = pair(s, d)
  /** the line of the draft after which what stands at clause `i` of the sample would be */
  const before = (i: number) => {
    for (let j = i - 1; j >= 0; j--) if (to[j] !== null) return d[to[j]!].lineTo
    return 0
  }
  const issues: Issue[] = []
  const state: ('ok' | 'differs' | 'missing')[] = s.map((c, i) => {
    const j = to[i]
    return j === null ? 'missing' : score(c, d[j]) === 2 ? 'ok' : 'differs'
  })

  // an INSERT list and its SELECT in another order, both together, are the same
  s.forEach((c, i) => {
    if (c.kind !== 'insert' || to[i] === null) return
    const want = pairsOf(sToks, s, i)
    const got = pairsOf(toks, d, to[i]!)
    if (got && got.columns !== got.values) {
      const at = d[got.select]
      issues.push({ at: c.line, to: c.lineTo, kind: 'wrong', line: at.line, after: at.lineTo, group: 'count', question: `The list after INSERT has ${got.columns} columns and the SELECT gives ${got.values} values. Which one is out of step?` })
    } else if (want && got && want.pairs.join('|') === got.pairs.join('|')) {
      state[i] = 'ok'
      const sel = to.indexOf(got.select)
      if (sel >= 0) state[sel] = 'ok'
      if (to[want.select] !== null) state[want.select] = 'ok'
    }
  })

  const add = (i: number, extra?: Partial<Issue>) => {
    const c = s[i]
    const j = to[i]
    const shell = c.kind === 'as' || c.kind === 'begin' || c.kind === 'end'
    // the bracket this clause stands in was opened by the nearest clause before it that is less deep
    const opener = c.depth > 0 ? [...s.slice(0, i)].reverse().find((x) => x.depth < c.depth) : undefined
    const inExists = !!opener?.words.includes('exists')
    const inCount = c.depth > 0 && !inExists && s.slice(0, i).reverse().find((x) => x.depth === 0)?.kind === 'if'
    issues.push({
      at: c.line, to: c.lineTo, kind: j === null ? 'missing' : 'differs', line: j === null ? null : d[j].line, after: j === null ? before(i) : d[j].lineTo,
      question: inCount ? 'How many rows did the command bring? Which table holds them?' : questionFor(c, inExists), group: shell ? 'shell' : undefined, ...extra,
    })
  }

  // ---- what is certain, whatever the sample says ----
  const covered = new Set<number>()
  const byKind = (k: Kind) => s.findIndex((c) => c.kind === k)
  const scriptStep = !trigger
  if (!scriptStep && byKind('create') >= 0) {
    const i = byKind('create')
    const made = toks.findIndex((k, n) => k.t === 'trigger' && toks[n - 1]?.t === 'create')
    const name = made >= 0 ? toks[made + 1]?.t === '.' ? toks[made + 2]?.t : toks[made + 1]?.t : undefined
    if (made < 0) add(i, { kind: 'missing', line: null, after: 0, question: 'How does a command that makes or replaces a trigger begin?' }), covered.add(i)
    else if (name !== trigger.toLowerCase()) add(i, { kind: 'wrong', line: toks[made].line, after: toks[made].line, question: 'What must the trigger be called? Look at the name the step asks for.' }), covered.add(i)
    const on = byKind('on')
    if (made >= 0 && on >= 0 && to[on] === null) add(on, { kind: 'wrong', question: 'Which table is the trigger on? The name of a trigger does not say it.' }), covered.add(on)
    const as = byKind('as')
    if (made >= 0 && as >= 0 && to[as] === null) add(as, { kind: 'wrong' }), covered.add(as)
  }
  const nocount = byKind('nocount')
  const loose = d.find((c) => c.kind === 'nocount' && c.words[0] === 'nocount')
  if (nocount >= 0 && loose) add(nocount, { kind: 'wrong', line: loose.line, after: loose.lineTo, question: 'NOCOUNT is a setting: which word switches it on, and in which place of the code?' }), covered.add(nocount)
  // the words of a message are free, no words at all are not
  const say = s.findIndex((c) => c.kind === 'print' || /^(raiserror|throw)$/.test(c.words[0] ?? ''))
  toks.forEach((k, i) => {
    if (!k.str || !/^n?''$/.test(k.t) || !['print', 'raiserror', 'throw', '('].includes(toks[i - 1]?.t ?? '') || (toks[i - 1].t === '(' && toks[i - 2]?.t !== 'raiserror')) return
    const at = s[say >= 0 ? say : s.length - 1]
    issues.push({ at: at.line, to: at.lineTo, kind: 'differs', line: k.line, after: k.line, group: 'empty-message', question: 'The message is empty: say in a few words what happened.' })
  })
  // BEGIN and END come in pairs; CASE … END has its own
  let cases = 0
  let open = 0
  let extraEnd: Tok | null = null
  const begins: Tok[] = []
  for (const k of toks) {
    if (k.str) continue
    if (k.t === 'case') cases++
    else if (k.t === 'begin') (open++, begins.push(k))
    else if (k.t === 'end') {
      if (cases) cases--
      else if (open) (open--, begins.pop())
      else extraEnd = k
    }
  }
  const pairAt = byKind('begin') >= 0 ? byKind('begin') : 0
  for (const k of [extraEnd, begins[0]]) {
    if (!k) continue
    issues.push({ at: s[pairAt].line, to: s[pairAt].lineTo, kind: 'wrong', line: k.line, after: k.line, group: 'shell', question: k.t === 'end' ? 'This END closes nothing: which BEGIN is missing?' : 'This BEGIN is never closed: which word closes it, and where?' })
  }
  for (const o of lexed.open) issues.push({ at: 0, to: 0, kind: 'wrong', line: o.line, after: o.line, group: 'open', question: o.what })

  // a short name that no FROM or JOIN gives
  const mine = scopes(toks)
  const trg = toks.findIndex((k) => k.t === 'on')
  const table = trg >= 0 ? toks[trg + 1]?.t : undefined
  const sOn = sToks.findIndex((k) => k.t === 'on')
  const sTable = sOn >= 0 ? sToks[sOn + 1]?.t : undefined
  const unknown = new Set<string>()
  toks.forEach((k, i) => {
    if (toks[i + 1]?.t !== '.' || !isName(k) || unknown.has(k.t)) return
    if (lookup(mine.scope[i], k.t) || k.t === table || toks[i - 1]?.t === '.') return
    unknown.add(k.t)
    const j = d.findIndex((c) => i >= c.a && i <= c.b)
    const at = to.indexOf(j)
    const question = `Which table has the short name \`${k.t}\`? No FROM or JOIN at this place gives it.`
    if (at >= 0) add(at, { kind: 'wrong', line: k.line, after: k.line, question }), covered.add(at)
    else issues.push({ at: 1e6 + k.line, to: 0, kind: 'wrong', line: k.line, after: k.line, question })
  })

  // @@ROWCOUNT: asked with IF, and right after the statement it counts
  const rc = toks.findIndex((k) => k.t === '@@rowcount')
  const sIf = s.findIndex((c) => c.kind === 'if')
  if (rc >= 0) {
    const j = d.findIndex((c) => rc >= c.a && rc <= c.b)
    const clause = d[j]
    let question = ''
    if (toks[clause.a].t === '@@rowcount') question = '`@@ROWCOUNT` stands on its own. Which word asks a question about it?'
    else if (clause.kind === 'if') {
      const prior = d.slice(0, j)
      const dml = prior.some((c) => ['insert', 'update', 'delete'].includes(c.kind))
      const last = [...prior].reverse().find((c) => ['insert', 'update', 'delete', 'print', 'nocount', 'declare', 'set'].includes(c.kind))
      if (dml && last && ['print', 'nocount', 'declare'].includes(last.kind)) question = '`@@ROWCOUNT` counts the rows of the statement just before. What stands between it and the statement you mean?'
    }
    if (question) {
      if (sIf >= 0) add(sIf, { kind: 'wrong', line: clause.line, after: clause.lineTo, question }), covered.add(sIf)
      else issues.push({ at: 1e6 + clause.line, to: 0, kind: 'wrong', line: clause.line, after: clause.lineTo, question })
    }
  }

  // ---- what differs from the sample ----
  s.forEach((c, i) => {
    if (state[i] === 'ok' || covered.has(i)) return
    let extra: Partial<Issue> | undefined
    const j = to[i]
    if (j !== null && (c.kind === 'from' || c.kind === 'join') && c.depth > 0 && TABLE_OF(d[j]) === sTable && TABLE_OF(c) !== sTable && [...s.slice(0, i)].reverse().find((x) => x.depth < c.depth)?.words.includes('exists')) extra = { question: `The query in brackets looks in \`${sTable}\`, the table of the trigger. Where do the rows it needs live?` }
    add(i, extra)
  })

  // brackets are not compared, but a lost pair around an OR changes what the condition says
  if (orBrackets(toks) < orBrackets(sToks)) {
    const i = s.findIndex((c) => c.link === 'or')
    if (i >= 0 && to[i] !== null) {
      issues.push({ at: s[i].line, to: s[i].lineTo, kind: 'differs', line: d[to[i]!].line, after: d[to[i]!].lineTo, question: 'AND is applied before OR. Which conditions have to stay together in brackets?' })
      state[i] = 'differs'
    }
  }

  // ---- one note per line of the sample ----
  const groups = new Map<string, Issue[]>()
  for (const x of issues) {
    const key = x.group === 'shell' ? 'shell' : x.group === 'open' ? `open-${x.line}` : x.group === 'empty-message' ? `empty-${x.line}` : `line-${x.at}`
    groups.set(key, [...(groups.get(key) ?? []), x])
  }
  const notes = [...groups].map(([key, list]): ReviewNote & { at: number } => {
    const rank = (k: NoteKind) => (k === 'wrong' ? 0 : k === 'differs' ? 1 : 2)
    const main = [...list].sort((a, b) => rank(a.kind) - rank(b.kind))[0]
    const at = Math.min(...list.map((x) => x.at))
    const lines = [...new Set(list.flatMap((x) => (x.at >= 1 && x.at < 1e6 ? Array.from({ length: x.to - x.at + 1 }, (_, n) => x.at + n) : [])))].sort((a, b) => a - b)
    // the frame of a trigger is said as a frame, whatever stands between in the sample
    const answer = key === 'shell' ? 'AS\nBEGIN\n  ...\nEND' : lines.map((l) => sampleLines[l - 1]).join('\n')
    const questions = [...new Set(list.map((x) => x.question))].slice(0, 2)
    return {
      at: main.group === 'open' ? -1 : at, id: key, kind: list.every((x) => x.kind === 'missing') ? 'missing' : main.kind, part: partOf(lines[0] ?? sampleLines.length),
      line: main.line, after: main.after, question: questions.join(' '), answer, ghost: answer.split('\n').map(skeletonLine).join('\n'),
    }
  })
  notes.sort((a, b) => a.at - b.at)

  const states = (i: number): PartState => {
    const inside = s.flatMap((c, n) => (partOf(c.line) === i ? [n] : []))
    if (inside.length && inside.every((n) => state[n] === 'missing')) return 'missing'
    return inside.every((n) => state[n] === 'ok') && !notes.some((n) => n.part === i && n.kind === 'wrong') ? 'ready' : 'differs'
  }
  return { status: 'done', parts: view(states), notes: notes.map(({ at: _, ...n }) => n), aside }
}

// ---- write the missed parts again ----

/** The draft without the parts named: each is replaced by a comment with its question, to write it again from memory. */
export function withoutParts(input: ReviewInput, keys: readonly number[]): string {
  const { draft, sample, blocks } = input
  const sToks = plainer(lex(sample).toks)
  const s = clausesOf(sToks)
  const parts = blocks?.length ? [...blocks] : ownParts(s, sample.split('\n').length)
  const toks = plainer(lex(draft).toks)
  const names = new Map<string, string>()
  for (const scope of new Set(scopes(sToks).scope)) for (const [k, v] of scope.names) names.set(k, v)
  const d = clausesOf(toks, names)
  const to = pair(s, d)
  const cuts = parts.flatMap((p, i) => {
    if (!keys.includes(p.from)) return []
    const inside = s.flatMap((c, n) => {
      const at = parts.findIndex((x) => c.line <= x.to)
      // BEGIN and END are the frame: they stay, whichever part they were counted with
      return (at < 0 ? parts.length - 1 : at) === i && to[n] !== null && c.kind !== 'begin' && c.kind !== 'end' ? [d[to[n]!]] : []
    })
    return inside.length ? [{ from: Math.min(...inside.map((c) => c.from)), to: Math.max(...inside.map((c) => c.to)), question: p.question }] : []
  })
  cuts.sort((a, b) => a.from - b.from)
  let out = ''
  let at = 0
  for (const c of cuts) {
    const from = Math.max(c.from, at)
    if (c.to <= from) continue
    const before = draft.slice(at, from)
    const lineStart = before.lastIndexOf('\n') + 1
    const indent = /^[ \t]*/.exec(before.slice(lineStart))![0]
    const own = before.slice(lineStart).trim() === ''
    const note = `${own ? '' : '\n' + indent}-- Write again: ${c.question.replace(/[`\n]/g, '')}\n${indent}`
    out += before + note
    at = draft[c.to] === ';' ? c.to + 1 : c.to
  }
  return (out + draft.slice(at)).replace(/\n[ \t]*(?=\n[ \t]*\n)/g, '')
}
