// DML through views, for the T-SQL interpreter (src/core/tsqlRun.ts). DuckDB cannot INSERT / UPDATE / DELETE a view, SQL
// Server can when the view is simple (one base table, no aggregates / DISTINCT / GROUP BY). Pure: the view's DuckDB
// definition and the DuckDB statement in, DuckDB statements on the base table (or SQL Server's error) out.
//
// How rows are found: the view's SELECT is written again as a derived table that also carries the base table's `rowid`
// (`__lab_rid`), so a user's WHERE and SET expressions, which speak in the view's column names, mean what they mean
// in SQL Server; the base table is then changed by rowid. A view over a view nests the derived tables.
import { lex, unquote, type Token } from './tsqlScript'
import type { DmlShape } from './tsqlTriggers'

export interface ViewItem {
  /** the name the view gives the column ('' when it has none) */
  name: string
  /** the column of the FROM relation it is, or null for an expression / constant / aggregate */
  base: string | null
  /** the item as written in the select list */
  text: string
  /** `*` or `t.*` */
  star: boolean
  /** the table or alias in front of the column (`c` in `c.DURATION`), null when none is written */
  qual?: string | null
}

/** One table of a join's FROM. */
export interface JoinRel {
  name: string
  alias: string
}

export interface ViewDef {
  from: { name: string; alias: string | null } | null
  items: ViewItem[]
  where: string
  /** more than one table in FROM */
  join: boolean
  /** aggregates, DISTINCT, GROUP BY, HAVING or a window function */
  grouped: boolean
  /** Lab does not follow this SELECT: why (UNION, TOP, a subquery in FROM, …) */
  other: string | null
  /** a join: its tables and the FROM text as written (an UPDATE that changes one table's columns is allowed) */
  rels?: JoinRel[]
  fromText?: string
}

const AGGREGATES = new Set(['COUNT', 'COUNT_STAR', 'SUM', 'AVG', 'MIN', 'MAX', 'STDDEV', 'STDDEV_POP', 'STDDEV_SAMP', 'VARIANCE', 'VAR_POP', 'VAR_SAMP', 'STRING_AGG', 'LIST', 'ARRAY_AGG', 'GROUP_CONCAT', 'MEDIAN', 'MODE', 'ANY_VALUE', 'FIRST', 'LAST', 'BOOL_AND', 'BOOL_OR', 'COUNT_BIG', 'CHECKSUM_AGG'])
const ENDS_FROM = ['WHERE', 'GROUP', 'HAVING', 'ORDER', 'LIMIT', 'OFFSET', 'QUALIFY', 'WINDOW', 'UNION', 'INTERSECT', 'EXCEPT']
const isName = (t: Token | undefined) => !!t && (t.type === 'word' || t.type === 'name')

/** The last part of a dotted name: 'main.emp' → 'emp'. */
export const lastPart = (name: string): string => {
  const parts = lex(name).filter((t) => t.text !== '.')
  return parts.length ? unquote(parts[parts.length - 1].text) : name
}

/** Reads the SELECT of a view as DuckDB keeps it (`CREATE VIEW v AS SELECT …`, or the SELECT alone). */
export function parseView(sql: string): ViewDef {
  const all = lex(sql).filter((t) => t.text !== ';')
  const asAt = all[0]?.up === 'CREATE' ? all.findIndex((t) => t.up === 'AS') : -1
  const t = all.slice(asAt + 1)
  const def: ViewDef = { from: null, items: [], where: '', join: false, grouped: false, other: null }
  if (t[0]?.up !== 'SELECT') return { ...def, other: 'it does not start with SELECT' }
  const at = (words: string[], from: number, to = t.length) => {
    let depth = 0
    for (let k = from; k < to; k++) {
      if (t[k].text === '(') depth++
      else if (t[k].text === ')') depth--
      else if (!depth && words.includes(t[k].up)) return k
    }
    return -1
  }
  if (at(['UNION', 'INTERSECT', 'EXCEPT'], 0) >= 0) return { ...def, other: 'it is a UNION' }
  const fromAt = at(['FROM'], 1)
  if (fromAt < 0) return { ...def, other: 'it has no FROM' }
  let i = 1
  if (t[i]?.up === 'DISTINCT') {
    def.grouped = true
    i++
  } else if (t[i]?.up === 'ALL') i++
  // The select list: items split at commas outside brackets.
  let depth = 0
  let from = i
  for (let k = i; k <= fromAt; k++) {
    if (k < fromAt) {
      if (t[k].text === '(') depth++
      else if (t[k].text === ')') depth--
    }
    if (k === fromAt || (!depth && t[k].text === ',')) {
      if (k > from) def.items.push(item(sql, t.slice(from, k)))
      from = k + 1
    }
  }
  for (let k = i; k < fromAt; k++) if ((AGGREGATES.has(t[k].up) && t[k + 1]?.text === '(') || t[k].up === 'OVER') def.grouped = true
  const endAt = (() => {
    const e = at(ENDS_FROM, fromAt + 1)
    return e < 0 ? t.length : e
  })()
  const rel = t.slice(fromAt + 1, endAt)
  if (at(['JOIN', 'CROSS', 'NATURAL'], fromAt + 1, endAt) >= 0 || rel.some((x, k) => x.text === ',' && !rel.slice(0, k).reduce((d, y) => d + (y.text === '(' ? 1 : y.text === ')' ? -1 : 0), 0))) {
    def.join = true
    const rels = joinRels(sql, rel)
    if (rels) {
      def.rels = rels
      def.fromText = sql.slice(rel[0].start, rel[rel.length - 1].end)
    }
  }
  else if (rel[0]?.text === '(') return { ...def, other: 'its FROM is a subquery' }
  else if (isName(rel[0])) {
    let k = 1
    while (rel[k]?.text === '.' && isName(rel[k + 1])) k += 2
    const name = sql.slice(rel[0].start, rel[k - 1].end)
    let alias: string | null = null
    if (rel[k]?.up === 'AS' && isName(rel[k + 1])) alias = unquote(rel[k + 1].text)
    else if (isName(rel[k])) alias = unquote(rel[k].text)
    def.from = { name, alias }
  } else return { ...def, other: 'its FROM is not a table' }
  const clauses = ['GROUP', 'HAVING', 'ORDER', 'LIMIT', 'OFFSET', 'QUALIFY', 'WINDOW']
  const w = at(['WHERE'], endAt)
  const after = at(clauses, endAt)
  if (at(['GROUP', 'HAVING', 'QUALIFY', 'WINDOW'], endAt) >= 0) def.grouped = true
  if (at(['LIMIT', 'OFFSET'], endAt) >= 0) return { ...def, other: 'it has TOP / OFFSET' }
  if (w === endAt) {
    const stop = after < 0 ? t.length : after
    def.where = sql.slice(t[w + 1].start, t[stop - 1].end)
  }
  return def
}

/** The tables of a join's FROM (`a, b AS x` or `a JOIN b x ON …`), or null when one is a subquery or something else. */
function joinRels(sql: string, rel: Token[]): JoinRel[] | null {
  const out: JoinRel[] = []
  let k = 0
  let expect = true
  let depth = 0
  while (k < rel.length) {
    const w = rel[k]
    if (w.text === '(') depth++
    else if (w.text === ')') depth--
    if (depth) {
      k++
      continue
    }
    if (expect) {
      while (['INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL', 'JOIN'].includes(rel[k]?.up)) k++
      if (!isName(rel[k])) return null
      let e = k + 1
      while (rel[e]?.text === '.' && isName(rel[e + 1])) e += 2
      const name = sql.slice(rel[k].start, rel[e - 1].end)
      let alias = lastPart(name)
      if (rel[e]?.up === 'AS' && isName(rel[e + 1])) {
        alias = unquote(rel[e + 1].text)
        e += 2
      } else if (isName(rel[e]) && !['ON', 'USING', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'NATURAL', 'JOIN', 'OUTER'].includes(rel[e].up)) {
        alias = unquote(rel[e].text)
        e++
      }
      out.push({ name, alias })
      k = e
      expect = false
      continue
    }
    if (w.text === ',' || w.up === 'JOIN') expect = true
    k++
  }
  return out.length ? out : null
}

function item(sql: string, t: Token[]): ViewItem {
  const text = sql.slice(t[0].start, t[t.length - 1].end)
  if (t[t.length - 1].text === '*' && (t.length === 1 || (t.length === 3 && t[1].text === '.'))) return { name: '*', base: '*', text, star: true }
  // [a.]b [[AS] alias]
  let k = 0
  while (isName(t[k]) && t[k + 1]?.text === '.' && isName(t[k + 2])) k += 2
  if (isName(t[k])) {
    const column = unquote(t[k].text)
    const rest = t.slice(k + 1)
    const qual = k >= 2 ? unquote(t[k - 2].text) : null
    if (!rest.length) return { name: column, base: column, text, star: false, qual }
    if (rest.length === 2 && rest[0].up === 'AS' && isName(rest[1])) return { name: unquote(rest[1].text), base: column, text, star: false, qual }
    if (rest.length === 1 && isName(rest[0]) ) return { name: unquote(rest[0].text), base: column, text, star: false, qual }
  }
  // An expression: its name is the alias after AS, if any.
  const n = t.length
  const name = n >= 3 && t[n - 2].up === 'AS' && isName(t[n - 1]) ? unquote(t[n - 1].text) : ''
  return { name, base: null, text, star: false }
}

export interface ViewCtx {
  /** the definition of a view by the name FROM uses, or undefined for a table */
  def(name: string): ViewDef | undefined
  /** the columns of a table or view, in order */
  columns(name: string): string[]
}

export interface FlatView {
  /** the base table as the innermost FROM writes it */
  table: string
  /** the view's columns in order */
  names: string[]
  /** lower-case view column → column of the base table, or null (derived) */
  map: Map<string, string | null>
  grouped: boolean
  join: boolean
  other: string | null
  /** SELECT __lab_rid, <the view's columns> FROM …: a derived table of the view that knows each row's rowid */
  inline: string
  /** a join view: the one-table view an UPDATE of these columns acts on, or SQL Server's refusal */
  narrow?: (touched: string[]) => FlatView | ViewFailure
}

/** The view written down to its base table (through views over views). */
export function flatten(name: string, ctx: ViewCtx, depth = 0): FlatView {
  const flat: FlatView = { table: '', names: [], map: new Map(), grouped: false, join: false, other: null, inline: '' }
  const d = ctx.def(name)
  if (!d || depth > 32) return { ...flat, other: 'it could not be read' }
  flat.grouped = d.grouped
  flat.join = d.join
  if (d.other) return { ...flat, other: d.other }
  if (!d.from) {
    // A join: only the columns are told (an unqualified `*` is not followed).
    for (const it of d.items) {
      if (it.star || !it.name) continue
      flat.names.push(it.name)
      flat.map.set(it.name.toLowerCase(), it.base)
    }
    if (d.rels && d.fromText && !d.grouped && !d.items.some((it) => it.star)) flat.narrow = (touched) => narrowJoin(flat, d, ctx, touched)
    return flat
  }
  const rel = d.from.name
  const alias = d.from.alias ?? lastPart(rel)
  const innerDef = ctx.def(rel)
  const inner = innerDef ? flatten(rel, ctx, depth + 1) : null
  if (inner) {
    flat.grouped ||= inner.grouped
    flat.join ||= inner.join
    flat.other = inner.other
  }
  flat.table = inner ? inner.table : rel
  const parts: string[] = []
  for (const it of d.items) {
    if (it.star) {
      const qual = it.text.includes('.') ? it.text.slice(0, it.text.lastIndexOf('.') + 1) : ''
      parts.push(`${qual}*${inner ? ' EXCLUDE (__lab_rid)' : ''}`)
      for (const c of ctx.columns(rel)) {
        flat.names.push(c)
        flat.map.set(c.toLowerCase(), inner ? (inner.map.get(c.toLowerCase()) ?? null) : c)
      }
      continue
    }
    parts.push(it.text)
    if (!it.name) continue
    flat.names.push(it.name)
    flat.map.set(it.name.toLowerCase(), it.base == null ? null : inner ? (inner.map.get(it.base.toLowerCase()) ?? null) : it.base)
  }
  const source = inner ? `(${inner.inline}) AS ${alias}` : `${rel}${d.from.alias ? ` AS ${d.from.alias}` : ''}`
  flat.inline = `SELECT ${alias}.${inner ? '__lab_rid' : 'rowid'} AS __lab_rid, ${parts.join(', ')} FROM ${source}${d.where ? ` WHERE ${d.where}` : ''}`
  return flat
}

export interface ViewFailure {
  message: string
  number: number
}

/**
 * UPDATE through a join view: allowed when every column it sets belongs to one table (SQL Server). The result is the
 * view seen as that table's rows: rowid of the table, the view's own SELECT around it.
 */
function narrowJoin(flat: FlatView, d: ViewDef, ctx: ViewCtx, touched: string[]): FlatView | ViewFailure {
  const rels = d.rels ?? []
  const owners = new Set<JoinRel>()
  for (const c of touched) {
    const it = d.items.find((x) => x.name.toLowerCase() === c.toLowerCase())
    if (!it || it.base == null) continue
    const own = it.qual
      ? rels.find((r) => r.alias.toLowerCase() === it.qual!.toLowerCase())
      : (() => {
          const hit = rels.filter((r) => ctx.columns(r.name).some((x) => x.toLowerCase() === it.base!.toLowerCase()))
          return hit.length === 1 ? hit[0] : undefined
        })()
    if (!own) return { number: 50000, message: `Lab could not tell which table of the join view the column '${c}' belongs to. Change the base table, or make an INSTEAD OF trigger.` }
    owners.add(own)
  }
  if (owners.size !== 1) return { number: 4405, message: `View or function '${'$VIEW'}' is not updatable because the modification affects multiple base tables.` }
  const target = [...owners][0]
  if (ctx.def(target.name)) return { number: 50000, message: `Lab does not change data through a join view that joins another view ('${target.name}'). Change the base table, or make an INSTEAD OF trigger.` }
  const parts = d.items.map((x) => x.text)
  const inline = `SELECT ${target.alias}.rowid AS __lab_rid, ${parts.join(', ')} FROM ${d.fromText}${d.where ? ` WHERE ${d.where}` : ''}`
  const map = new Map<string, string | null>()
  for (const x of d.items) if (x.name) map.set(x.name.toLowerCase(), x.base)
  return { ...flat, join: false, table: target.name, map, inline, narrow: undefined }
}

const q = (name: string) => `"${name.replace(/"/g, '""')}"`

/**
 * SQL Server's refusal of a DML statement on a view, or null when Lab can carry it out. `name` is the view as the
 * statement wrote it, `touched` the view columns an INSERT lists or an UPDATE sets.
 */
export function viewFailure(verb: string, name: string, flat: FlatView, touched: string[]): ViewFailure | null {
  const bad = touched.find((c) => !flat.map.has(c.toLowerCase()))
  if (bad !== undefined) return { number: 207, message: `Invalid column name '${bad}'.` }
  if (verb !== 'DELETE' && touched.some((c) => flat.map.get(c.toLowerCase()) == null)) return { number: 4406, message: `Update or insert of view or function '${name}' failed because it contains a derived or constant field.` }
  if (flat.other) return { number: 50000, message: `Lab cannot change data through the view '${name}': ${flat.other}. Change the base table, or make an INSTEAD OF trigger.` }
  if (flat.grouped) return { number: 4403, message: `Cannot update the view or function '${name}' because it contains aggregates, or a DISTINCT or GROUP BY clause, or PIVOT or UNPIVOT operator.` }
  if (flat.join) {
    if (verb === 'UPDATE' && touched.length && flat.narrow) {
      const n = flat.narrow(touched)
      return 'inline' in n ? null : { ...n, message: n.message.replace('$VIEW', name) }
    }
    if (verb === 'UPDATE' && touched.length) return { number: 50000, message: `Lab does not change data through the join view '${name}' with this SELECT (SQL Server allows it when one table's columns change). Change the base table, or make an INSTEAD OF trigger.` }
    return { number: 4405, message: `View or function '${name}' is not updatable because the modification affects multiple base tables.` }
  }
  return null
}

/** The names an INSERT through a view lists, in order: its column list, or all the view's columns. null: not an INSERT shape Lab reads. */
export function insertColumns(sql: string, s: DmlShape, names: string[]): { columns: string[]; listed: boolean; rest: string } | null {
  const t = lex(sql)
  const after = t.findIndex((x) => x.start >= s.targetEnd)
  if (after < 0 || t[after].text !== '(') return { columns: names, listed: false, rest: sql.slice(s.targetEnd) }
  let depth = 0
  let close = -1
  for (let k = after; k < t.length; k++) {
    if (t[k].text === '(') depth++
    else if (t[k].text === ')' && !--depth) {
      close = k
      break
    }
  }
  if (close < 0) return null
  const head = t[after + 1]?.up
  if (head === 'SELECT' || head === 'WITH' || head === 'VALUES') return { columns: names, listed: false, rest: sql.slice(s.targetEnd) }
  const columns: string[] = []
  for (let k = after + 1; k < close; k += 2) {
    if (!isName(t[k])) return null
    columns.push(unquote(t[k].text))
  }
  return { columns, listed: true, rest: sql.slice(t[close].end) }
}

/** The DuckDB statement on the base table that does what the statement on the view asks (the view must be updatable). */
export function viewRewrite(sql: string, s: DmlShape, flat: FlatView, view: string): string | null {
  const baseRef = lastPart(flat.table)
  if (s.verb === 'INSERT') {
    const ins = insertColumns(sql, s, flat.names)
    if (!ins) return null
    const cols = ins.columns.map((c) => q(flat.map.get(c.toLowerCase())!))
    return `${sql.slice(0, s.targetStart)}${flat.table} (${cols.join(', ')})${ins.rest}`
  }
  const alias = s.alias ?? lastPart(view)
  const extra = s.from ? `, ${s.from}` : ''
  const where = s.where ? ` WHERE ${s.where}` : ''
  if (s.verb === 'DELETE') return `DELETE FROM ${flat.table} WHERE rowid IN (SELECT __lab_rid FROM (${flat.inline}) AS ${alias}${extra}${where})`
  const sets = s.sets.map((x, n) => ({ base: q(flat.map.get(x.column)!), name: `__lab_n${n}`, expr: x.expr }))
  const picked = sets.map((x) => `(${x.expr}) AS ${x.name}`).join(', ')
  const assign = sets.map((x) => `${x.base} = __lab_u.${x.name}`).join(', ')
  return `UPDATE ${flat.table} SET ${assign} FROM (SELECT __lab_rid, ${picked} FROM (${flat.inline}) AS ${alias}${extra}${where}) AS __lab_u WHERE ${baseRef}.rowid = __lab_u.__lab_rid`
}

/** The names a script's INSERT / UPDATE / DELETE statements aim at, as typed ('v_it', 'dbo.v_it'), to see whether one is a view. */
export function dmlTargets(sql: string): string[] {
  const t = lex(sql)
  const out: string[] = []
  for (let i = 0; i < t.length; i++) {
    const v = t[i].up
    if (v !== 'INSERT' && v !== 'UPDATE' && v !== 'DELETE') continue
    let k = i + 1
    if (v === 'INSERT' && t[k]?.up === 'INTO') k++
    else if (v === 'DELETE' && t[k]?.up === 'FROM') k++
    if (!isName(t[k])) continue
    let e = k + 1
    while (t[e]?.text === '.' && isName(t[e + 1])) e += 2
    out.push(sql.slice(t[k].start, t[e - 1].end))
  }
  return out
}

/** The views a script makes itself (CREATE [OR ALTER] VIEW, ALTER VIEW), by their last name part, lower case. */
export function createdViews(sql: string): string[] {
  const t = lex(sql)
  const out: string[] = []
  for (let i = 0; i < t.length; i++) {
    if (t[i].up !== 'CREATE' && t[i].up !== 'ALTER') continue
    let k = i + 1
    if (t[k]?.up === 'OR' && t[k + 1]?.up === 'ALTER') k += 2
    if (t[k]?.up !== 'VIEW' || !isName(t[k + 1])) continue
    k++
    while (t[k + 1]?.text === '.' && isName(t[k + 2])) k += 2
    out.push(unquote(t[k].text).toLowerCase())
  }
  return out
}
