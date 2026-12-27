// A text that is written into a table is stored as it is typed: `'repair'` is not `'Repair'` afterwards, although a WHERE finds
// both. This finds the texts in places that write (SET, VALUES, the list of an INSERT … SELECT) that differ from a known value only
// in capitals. Pure.
import { lex, type Tok } from './draftReview'

export interface CaseSlip {
  from: number
  to: number
  line: number
  /** the text as written, and as the project writes it, without quotes */
  wrote: string
  want: string
}

const COMPARES = new Set(['=', '<>', '<', '>', '<=', '>=', 'like', 'in', 'when', 'between', 'and', 'or', 'not'])

/** The string tokens that are written somewhere. */
function written(toks: readonly Tok[]): Tok[] {
  const out: Tok[] = []
  let mode: 'none' | 'set' | 'values' | 'list' = 'none'
  let depth = 0
  let base = 0
  let insert = false
  toks.forEach((k, i) => {
    if (k.str) {
      if (mode === 'none') return
      const prev = toks[i - 1]?.t ?? ''
      // in SET `column = 'x'` writes; inside CASE or a list, a text beside a comparison is only compared
      if (mode === 'set' && depth > base) return
      if (mode === 'set' && prev === '=' && !toks.slice(0, i - 1).slice(-4).some((t) => t.t === 'when')) out.push(k)
      else if (mode === 'set' && (prev === 'then' || prev === 'else')) out.push(k)
      else if (mode !== 'set' && !COMPARES.has(prev)) out.push(k)
      else if (mode === 'list' && (prev === 'then' || prev === 'else')) out.push(k)
      return
    }
    if (k.quoted) return
    if (k.t === '(') depth++
    else if (k.t === ')') depth--
    if (k.t === 'insert') { insert = true; mode = 'none' }
    else if (k.t === 'values' && insert) { mode = 'values'; insert = false; base = depth }
    else if (k.t === 'select' && insert) { mode = 'list'; insert = false; base = depth }
    else if (k.t === 'set' && !toks[i + 1]?.t.startsWith('@')) { mode = 'set'; base = depth }
    else if ((k.t === 'from' || k.t === 'where') && depth <= base) mode = 'none'
    else if (['update', 'delete', 'if', 'print', 'raiserror', 'throw', 'declare', ';', 'begin'].includes(k.t)) mode = 'none'
    else if (mode === 'values' && depth < base) mode = 'none'
  })
  return out
}

const inner = (s: string) => s.replace(/^N?'/i, '').replace(/'$/, '')

/** `values`: the texts the project is known to store (the CHECK lists, the sample's own written texts). */
export function caseSlips(code: string, values: readonly string[]): CaseSlip[] {
  const known = new Set(values)
  const by = new Map(values.map((v) => [v.toLowerCase(), v]))
  return written(lex(code).toks).flatMap((k) => {
    const wrote = inner(code.slice(k.from, k.to))
    const want = by.get(wrote.toLowerCase())
    return want !== undefined && !known.has(wrote) ? [{ from: k.from, to: k.to, line: k.line, wrote, want }] : []
  })
}

/** The texts a piece of code writes, as written. */
export const writtenTexts = (code: string): string[] => written(lex(code).toks).map((k) => inner(code.slice(k.from, k.to)))

export const caseSlipText = (s: CaseSlip) => `Right, but write '${s.want}': this text is stored.`

/** The code with those texts written as the project writes them. */
export const fixCase = (code: string, slips: readonly CaseSlip[]): string =>
  [...slips].sort((a, b) => b.from - a.from).reduce((out, s) => out.slice(0, s.from) + out.slice(s.from, s.to).replace(s.wrote, s.want) + out.slice(s.to), code)
