// One main mistake in plain words, when the database has refused the code and the cause can be told for certain from the text: a
// comma missing in SET, `_` where a dot belongs, a table that is not in the FROM of its UPDATE. Said only beside the database's own
// words and only after it refused the code, so code that runs never gets one. Anything else: null, and the database's words stand
// alone. Pure.
import { lex, type Tok } from './draftReview'

export interface PlainError {
  /** from 1 */
  line: number
  message: string
}

type Table = { name: string; columns: string }

const word = (k: Tok | undefined) => !!k && !k.str && /^[a-z_#]/.test(k.t)
const is = (k: Tok | undefined, t: string) => !!k && !k.str && !k.quoted && k.t === t

/** What ends the statement an UPDATE began: the start of the next one, outside brackets and CASE. */
const NEXT = new Set([';', 'update', 'insert', 'delete', 'if', 'print', 'begin', 'declare', 'return', 'rollback', 'raiserror', 'throw', 'go', 'exec'])

interface Update {
  a: number
  b: number
  /** the table or short name after UPDATE */
  target: string
}

function updates(toks: readonly Tok[]): Update[] {
  const out: Update[] = []
  toks.forEach((k, i) => {
    if (!is(k, 'update') || !word(toks[i + 1]) || ['instead', 'after', 'for', 'or', ','].includes(toks[i - 1]?.t ?? '') || toks[i + 1].t === 'on') return
    let at = i + 1
    while (toks[at + 1]?.t === '.') at += 2
    let depth = 0
    let cases = 0
    let b = at + 1
    for (; b < toks.length; b++) {
      const t = toks[b]
      if (t.str || t.quoted) continue
      if (t.t === '(') depth++
      else if (t.t === ')') { if (!depth) break; depth-- }
      else if (t.t === 'case') cases++
      else if (t.t === 'end') { if (!cases) break; cases-- }
      else if (!depth && !cases && NEXT.has(t.t)) break
    }
    out.push({ a: i, b, target: toks[at].t })
  })
  return out
}

/** `SET a = 1 b = 2`: inside SET, a new `column =` with no comma before it. */
function comma(toks: readonly Tok[], code: string): PlainError | null {
  for (const u of updates(toks)) {
    let set = false
    let assigned = false
    let depth = 0
    let cases = 0
    for (let i = u.a; i < u.b; i++) {
      const k = toks[i]
      if (k.str) continue
      if (k.t === '(') depth++
      else if (k.t === ')') depth--
      else if (k.t === 'case') cases++
      else if (k.t === 'end' && cases) cases--
      if (depth || cases) continue
      if (k.t === 'set') set = true
      else if (k.t === 'where' || k.t === 'from') break
      else if (set && word(k) && toks[i + 1]?.t === '=') {
        const prev = toks[i - 1]
        const ends = prev && (prev.str || /^\d/.test(prev.t) || prev.t === ')' || prev.t === 'end' || (word(prev) && !['set', 'and', 'or', 'not', 'then', 'else', 'when'].includes(prev.t)))
        if (assigned && ends && prev.t !== '.') return { line: prev.line, message: `A comma is missing before ${code.slice(k.from, k.to)}: in SET, one comma stands between two changes.` }
        assigned = true
      }
    }
  }
  return null
}

/** The short names the code gives, and the tables, in lower case: name → table. */
function names(toks: readonly Tok[], tables: readonly Table[], own: string | null): Map<string, string> {
  const out = new Map<string, string>(tables.map((t) => [t.name.toLowerCase(), t.name.toLowerCase()]))
  if (own) for (const p of ['inserted', 'deleted']) out.set(p, own)
  toks.forEach((k, i) => {
    if (!is(k, 'from') && !is(k, 'join')) return
    let at = i + 1
    while (toks[at + 1]?.t === '.') at += 2
    if (!word(toks[at])) return
    const table = out.get(toks[at].t) ?? toks[at].t
    const alias = is(toks[at + 1], 'as') ? toks[at + 2] : toks[at + 1]
    if (word(alias) && !['on', 'where', 'join', 'left', 'right', 'inner', 'full', 'cross', 'group', 'order'].includes(alias!.t)) out.set(alias!.t, table)
  })
  return out
}

/** `a_kayak_id` for `a.kayak_id`: a name that is no column and is a short name, `_` and a column of that table. */
function underscore(toks: readonly Tok[], tables: readonly Table[], known: Map<string, string>, code: string): PlainError | null {
  const columns = new Map(tables.map((t) => [t.name.toLowerCase(), t.columns.split(',').map((c) => c.trim().split(/\s/)[0].toLowerCase())]))
  const all = new Set([...columns.values()].flat())
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i]
    if (!word(k) || k.quoted || all.has(k.t) || known.has(k.t) || toks[i - 1]?.t === '.') continue
    for (let at = k.t.indexOf('_'); at > 0; at = k.t.indexOf('_', at + 1)) {
      const table = known.get(k.t.slice(0, at))
      if (!table || !columns.get(table)?.includes(k.t.slice(at + 1))) continue
      const text = code.slice(k.from, k.to)
      return { line: k.line, message: `${text} is read as one name. A dot is needed, not _: ${text.slice(0, at)}.${text.slice(at + 1)}.` }
    }
  }
  return null
}

/** `rentals.hours` inside an UPDATE whose FROM and JOIN name no `rentals`. */
function outside(toks: readonly Tok[], known: Map<string, string>, code: string): PlainError | null {
  const all = updates(toks)
  for (const u of all) {
    const here = new Set<string>([u.target])
    for (let i = u.a; i < u.b; i++) {
      if (!is(toks[i], 'from') && !is(toks[i], 'join')) continue
      let at = i + 1
      while (toks[at + 1]?.t === '.') at += 2
      if (!word(toks[at])) continue
      here.add(toks[at].t)
      const alias = is(toks[at + 1], 'as') ? toks[at + 2] : toks[at + 1]
      if (word(alias)) here.add(alias!.t)
    }
    for (let i = u.a + 2; i < u.b - 2; i++) {
      const k = toks[i]
      if (!word(k) || toks[i + 1]?.t !== '.' || toks[i - 1]?.t === '.' || !known.has(k.t) || here.has(k.t) || k.t === 'dbo') continue
      const text = code.slice(k.from, toks[i + 2].to)
      return { line: k.line, message: `${text} is used here, but it is not in the FROM of this UPDATE. Add it to FROM or to a JOIN, with the condition that links it.` }
    }
  }
  return null
}

export function plainError(code: string, tables: readonly Table[]): PlainError | null {
  const { toks } = lex(code)
  const own = /\btrigger\s+[\w.[\]]+\s+on\s+(?:\[?dbo\]?\.)?\[?(\w+)/i.exec(code)?.[1]?.toLowerCase() ?? null
  const known = names(toks, tables, own)
  return comma(toks, code) ?? underscore(toks, tables, known, code) ?? outside(toks, known, code)
}
