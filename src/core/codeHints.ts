// Questions about code that is legal T-SQL and may well be right, so they are asked only when something shows it is not: the
// brackets do not match, or a Check has failed. A hint names the likely cause at its place and never gives the answer. Pure.
import { lex, matchBrackets, type Tok } from './draftReview'
import type { Place } from './codeSlips'

/** Longer than this is not looked at, as by the review. */
const MOST = 20_000

export interface CodeHint {
  kind: 'nested' | 'andor'
  from: number
  to: number
  line: number
  message: string
}

const onLine: Place = (_, line) => `on line ${line}`

/** An EXISTS joined by AND or OR that stands inside the brackets of another EXISTS: often the first one was not closed. */
function nested(toks: readonly Tok[], place: Place): CodeHint[] {
  /** per open bracket: the EXISTS it belongs to */
  const open: (Tok | null)[] = []
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i]
    if (k.str || k.quoted) continue
    if (k.t === '(') open.push(toks[i - 1]?.t === 'exists' ? toks[i - 1] : null)
    else if (k.t === ')') open.pop()
    else if (k.t === 'exists') {
      const before = toks[i - 1]?.t === 'not' ? toks[i - 2]?.t : toks[i - 1]?.t
      const outer = [...open].reverse().find((x) => x)
      if (outer && (before === 'and' || before === 'or'))
        return [{ kind: 'nested', from: k.from, to: k.to, line: k.line, message: `EXISTS ${place(k.from, k.line)} is inside the EXISTS ${place(outer.from, outer.line)}. Is it a separate question? Then close that bracket before ${before.toUpperCase()}.` }]
    }
  }
  return []
}

/** What ends a condition: the AND and OR before and after it are not of one level. */
const BREAKS = new Set(['where', 'on', 'if', 'having', 'select', 'from', 'join', 'group', 'order', 'set', 'begin', 'union', 'insert', 'update', 'delete', 'print', 'declare', 'values', ';', 'when', 'then', 'else', 'trigger', 'return', 'while'])

/** AND and OR on one level, with no brackets to say what belongs together: said at the first such OR. */
function mixed(toks: readonly Tok[]): CodeHint[] {
  interface Level {
    and: boolean
    or: Tok | null
    between: number
    said: boolean
  }
  const fresh = (): Level => ({ and: false, or: null, between: 0, said: false })
  const levels: Level[] = [fresh()]
  const out: CodeHint[] = []
  let cases = 0
  toks.forEach((k, i) => {
    if (k.str || k.quoted) return
    const top = levels[levels.length - 1]
    if (k.t === '(' || k.t === 'case') {
      if (k.t === 'case') cases++
      levels.push(fresh())
      return
    }
    if (k.t === ')' || (k.t === 'end' && cases)) {
      if (k.t === 'end') cases--
      if (levels.length > 1) levels.pop()
      return
    }
    if (BREAKS.has(k.t) || k.t === 'end') return void (levels[levels.length - 1] = fresh())
    if (k.t === 'between') top.between++
    else if (k.t === 'and') {
      if (top.between) top.between--
      else top.and = true
    } else if (k.t === 'or' && toks[i + 1]?.t !== 'alter') top.or ??= k
    if (top.and && top.or && !top.said) {
      top.said = true
      out.push({ kind: 'andor', from: top.or.from, to: top.or.to, line: top.or.line, message: 'AND is applied before OR: which conditions belong together?' })
    }
  })
  return out
}

/** `failed`: a Check of exactly this code did not pass. */
export function codeHints(code: string, { failed = false, place = onLine }: { failed?: boolean; place?: Place } = {}): CodeHint[] {
  if (code.length > MOST) return []
  const { toks, open } = lex(code)
  // a quote or a comment left open swallows what follows: only that is said
  if (open.some((o) => !/bracket/i.test(o.what))) return []
  const { lone, unclosed } = matchBrackets(toks)
  const unpaired = lone.length > 0 || unclosed.length > 0
  return [...(failed || unpaired ? nested(toks, place) : []), ...(failed ? mixed(toks) : [])].sort((a, b) => a.from - b.from)
}

/** Whether the code compares by order, where a row exactly on the border is easy to get wrong. */
export const comparesByOrder = (code: string): boolean => lex(code).toks.some((k) => !k.str && !k.quoted && ['<', '>', '<=', '>=', 'between'].includes(k.t))
