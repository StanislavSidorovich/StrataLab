// What can be said of T-SQL at its place before anything runs it: the brackets by their depth, a bracket that has no other half, a
// quote or a comment left open, and a few words that SQL never allows where they stand (a second WHERE). Only what is certain is
// said: a right answer must get no mark. Pure.
import { lex, matchBrackets, type Tok } from './draftReview'

/** Longer than this is not looked at, as by the review. */
const MOST = 20_000

/** Every bracket with the depth of its pair from 0; `bad`: it has no other half. */
export function brackets(code: string): { at: number; depth: number; bad: boolean }[] {
  if (code.length > MOST) return []
  const { pairs, lone, unclosed } = matchBrackets(lex(code).toks)
  return [
    ...pairs.flatMap(([o, c, depth]) => [{ at: o.from, depth, bad: false }, { at: c.from, depth, bad: false }]),
    ...[...lone, ...unclosed].map((k) => ({ at: k.from, depth: 0, bad: true })),
  ].sort((a, b) => a.at - b.at)
}

export interface Slip {
  kind: 'bracket' | 'open' | 'stray' | 'from' | 'block'
  from: number
  to: number
  /** from 1 */
  line: number
  message: string
}

/** How a place is named in a message: "on line 4" unless the screen has its own numbers. */
export type Place = (at: number, line: number) => string
const onLine: Place = (_, line) => `on line ${line}`

/** What starts a new query or command: its WHERE is its own. */
const NEW_COMMAND = new Set(['select', 'insert', 'update', 'delete', 'union', 'except', 'intersect', ';', 'begin', 'end', 'if', 'else', 'print', 'set', 'declare', 'values', 'go', 'create', 'alter', 'drop', 'while', 'return', 'rollback', 'commit', 'merge', 'when', 'then', 'throw', 'raiserror', 'exec', 'execute', 'truncate', 'open', 'fetch', 'with', 'for'])

/** Words SQL never allows where they stand. */
function strays(toks: readonly Tok[]): Slip[] {
  const out: Slip[] = []
  const say = (k: Tok, message: string) => out.push({ kind: 'stray', from: k.from, to: k.to, line: k.line, message })
  /** per bracket level: the query here already has its WHERE */
  const where = [false]
  let cases = 0
  toks.forEach((k, i) => {
    if (k.str || k.quoted) return
    const prev = toks[i - 1] && !toks[i - 1].str && !toks[i - 1].quoted ? toks[i - 1].t : ''
    if (k.t === '(') return void where.push(false)
    if (k.t === ')') {
      if (prev === 'and' || prev === 'or') say(toks[i - 1], `Nothing follows ${prev.toUpperCase()} before the closing bracket: a condition is missing, or ${prev.toUpperCase()} is one too many.`)
      if (where.length > 1) where.pop()
      return
    }
    if (k.t === 'case') return void cases++
    if (cases) {
      if (k.t === 'end') cases--
      return
    }
    if (k.t === 'from' && prev === ',') say(toks[i - 1], 'A comma stands before FROM: remove it, or write the next column after it.')
    if (k.t === 'where') {
      if (prev === 'where') say(k, 'WHERE is written twice: one is enough.')
      else if (prev === 'and' || prev === 'or' || where[where.length - 1]) say(k, `There is already a WHERE here. The next condition starts after ${prev === 'or' ? 'OR' : 'AND'}, without WHERE.`)
      where[where.length - 1] = true
    } else if (NEW_COMMAND.has(k.t)) where[where.length - 1] = false
  })
  return out
}

/** `EXISTS (SELECT kayaks …` with no FROM in the brackets: a table is named where only a value can stand. */
function noFrom(toks: readonly Tok[], tables: readonly string[], place: Place): Slip[] {
  const known = new Set([...tables.map((t) => t.toLowerCase()), 'inserted', 'deleted'])
  const out: Slip[] = []
  toks.forEach((k, i) => {
    if (k.str || k.quoted || k.t !== 'exists' || toks[i + 1]?.t !== '(' || toks[i + 2]?.t !== 'select') return
    let at = i + 3
    while (toks[at]?.t === 'dbo' && toks[at + 1]?.t === '.') at += 2
    const name = toks[at]
    if (!name || name.str || !known.has(name.t) || toks[at + 1]?.t === '.') return
    let depth = 0
    for (let j = at; j < toks.length && depth >= 0; j++) {
      const t = toks[j]
      if (t.str || t.quoted) continue
      if (t.t === '(') depth++
      else if (t.t === ')') depth--
      else if (t.t === 'from' && !depth) return
    }
    out.push({ kind: 'from', from: name.from, to: name.to, line: name.line, message: `EXISTS ${place(k.from, k.line)}: FROM is missing before ${name.t}. Inside EXISTS write SELECT 1 FROM and then the table.` })
  })
  return out
}

/** BEGIN, CASE and END without their other half. `BEGIN TRAN` opens no block. */
function blocksOf(toks: readonly Tok[], place: Place): Slip[] {
  const stack: Tok[] = []
  const out: Slip[] = []
  const say = (k: Tok, message: string) => out.push({ kind: 'block', from: k.from, to: k.to, line: k.line, message })
  toks.forEach((k, i) => {
    if (k.str || k.quoted || toks[i - 1]?.t === '.') return
    const next = toks[i + 1]?.t ?? ''
    if (k.t === 'case') stack.push(k)
    else if (k.t === 'begin' && !/^(tran|transaction|distributed)$/.test(next)) stack.push(k)
    else if (k.t === 'end' && next !== 'conversation' && !stack.pop()) say(k, `The END ${place(k.from, k.line)} has no BEGIN or CASE before it.`)
  })
  for (const k of stack) {
    const word = k.t.toUpperCase()
    say(k, `The ${word} opened ${place(k.from, k.line)} is not closed: it needs an END.`)
  }
  return out
}

/** `tables`: the names of the project's tables. */
export function codeSlips(code: string, place: Place = onLine, tables: readonly string[] = []): Slip[] {
  if (code.length > MOST) return []
  const { toks, open } = lex(code)
  const lines = code.split('\n')
  const startOf = (line: number) => lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0)
  // a quote or a comment left open swallows the brackets behind it: only that is said
  const left = open.filter((o) => !/bracket/i.test(o.what))
  if (left.length)
    return left.map((o) => {
      const from = startOf(o.line) + Math.max(0, lines[o.line - 1].search(/'|\/\*|\[|"/))
      const what = o.what.startsWith('A comment') ? 'comment' : 'quote'
      return { kind: 'open', from, to: from + 1, line: o.line, message: `The ${what} opened ${place(from, o.line)} is not closed.` }
    })
  const { lone, unclosed } = matchBrackets(toks)
  const bracket = (k: Tok, message: string): Slip => ({ kind: 'bracket', from: k.from, to: k.to, line: k.line, message })
  return [
    ...unclosed.map((k) => bracket(k, `The bracket opened ${place(k.from, k.line)} is not closed.`)),
    ...lone.map((k) => bracket(k, `The bracket closed ${place(k.from, k.line)} has no opening bracket.`)),
    // with a bracket missing, a CASE or BEGIN count would only say the same again
    ...(unclosed.length || lone.length ? [] : blocksOf(toks, place)),
    ...strays(toks),
    ...noFrom(toks, tables, place),
  ].sort((a, b) => a.from - b.from)
}

/** What makes the code impossible to run, the first that matters: a quote or a comment, then a bracket, then BEGIN, CASE and END. */
export function brokenShape(code: string, place: Place = onLine): Slip | null {
  const slips = codeSlips(code, place)
  return (['open', 'bracket', 'block'] as const).map((kind) => slips.find((s) => s.kind === kind)).find(Boolean) ?? null
}
