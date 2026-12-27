// The rows one command is about, as a table to look at beside "Guess first": what an INSERT sends, what an UPDATE would change, what
// a DELETE would remove. Nothing is written by hand: the command runs on the project's own rows, where no trigger stands, and the
// table before and after are compared. Pure.
import type { SetupTable } from './projectSchema'
import { nameQuery } from './projectNames'

export interface Command {
  kind: 'insert' | 'update' | 'delete'
  table: string
  /** the columns the command writes */
  columns: string[]
  where: string | null
}

type Value = string | number | null
export type Rows = { header: string[]; rows: Value[][] }

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Comments out, so that a word in one is not read as part of the command. */
const plain = (sql: string) => sql.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith("'") ? m : ' ')).trim().replace(/;\s*$/, '')

/** Where `word` stands outside texts and brackets, -1 when it does not. */
function top(sql: string, word: RegExp): number {
  let depth = 0
  let quoted = false
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]
    if (c === "'") quoted = !quoted
    else if (!quoted && c === '(') depth++
    else if (!quoted && c === ')') depth--
    else if (!quoted && !depth && word.test(sql.slice(i, i + 8)) && !/\w/.test(sql[i - 1] ?? '')) return i
  }
  return -1
}

/** One INSERT, UPDATE or DELETE of one table; null for anything else. */
export function commandOf(statement: string): Command | null {
  const sql = plain(statement)
  const head = /^(insert\s+into|update|delete\s+from|delete)\s+(?:dbo\.)?\[?(\w+)\]?\s*/i.exec(sql)
  if (!head) return null
  const kind = head[1][0].toLowerCase() === 'i' ? 'insert' : head[1][0].toLowerCase() === 'u' ? 'update' : 'delete'
  const rest = sql.slice(head[0].length)
  const table = head[2]
  if (kind === 'insert') {
    const list = /^\(([^)]*)\)/.exec(rest)
    return { kind, table, columns: list ? list[1].split(',').map((c) => c.trim().replace(/[[\]]/g, '')) : [], where: null }
  }
  const at = top(rest, /^where\b/i)
  const where = at < 0 ? null : rest.slice(at + 5).trim()
  if (kind === 'delete') return { kind, table, columns: [], where }
  const set = (at < 0 ? rest : rest.slice(0, at)).replace(/^set\s+/i, '')
  // a join in the command: its condition is not one on the table alone
  if (top(set, /^from\b/i) >= 0) return { kind, table, columns: [...set.matchAll(/(\w+)\s*=/g)].map((m) => m[1]), where: null }
  let depth = 0
  let quoted = false
  const parts = ['']
  for (const c of set) {
    if (c === "'") quoted = !quoted
    else if (!quoted && c === '(') depth++
    else if (!quoted && c === ')') depth--
    if (c === ',' && !depth && !quoted) parts.push('')
    else parts[parts.length - 1] += c
  }
  return { kind, table, columns: parts.map((p) => /^\s*(?:\w+\.)?\[?(\w+)\]?\s*=/.exec(p)?.[1]).filter((c): c is string => !!c), where }
}

/** The queries needed beside the rows: the keys the command's condition picks, and a name for every linked id. */
export function commandQueries(command: Command, tables: readonly SetupTable[]): { all: string; picked: string | null; names: Record<string, string> } | null {
  const t = tables.find((x) => same(x.name, command.table))
  if (!t || !t.key.length) return null
  const names: Record<string, string> = {}
  for (const l of t.links) {
    const q = l.columns.length === 1 ? nameQuery(tables, t.name, l.columns[0]) : null
    if (q) names[l.columns[0].toLowerCase()] = q
  }
  return {
    all: `SELECT * FROM ${t.name} ORDER BY ${t.key.join(', ')}`,
    picked: command.where ? `SELECT ${t.key.join(', ')} FROM ${t.name} WHERE ${command.where}` : null,
    names,
  }
}

export interface CommandTable {
  kind: Command['kind']
  columns: string[]
  /** `was`: what stands there now, when the command would change it */
  rows: { key: string; cells: { value: string | null; was?: string | null }[] }[]
}

const WIDEST = 8
const isTime = (v: Value) => typeof v === 'string' && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(v)
const shown = (v: Value) => (v === null ? null : isTime(v) ? String(v).slice(0, 16).replace('T', ' ') : String(v))

export function commandTable(command: Command, table: SetupTable, before: Rows, after: Rows, picked: Value[][] | null, names: Record<string, Map<string, string>>): CommandTable | null {
  const at = (rows: Rows, column: string) => rows.header.findIndex((h) => same(h, column))
  const keyed = (rows: Rows) => new Map(rows.rows.map((r) => [table.key.map((k) => String(r[at(rows, k)])).join('/'), r]))
  const [was, now] = [keyed(before), keyed(after)]
  const chosen = picked && new Set(picked.map((r) => r.map(String).join('/')))
  const changed = (k: string) => JSON.stringify(was.get(k)) !== JSON.stringify(now.get(k))
  const keys = command.kind === 'insert' ? [...now.keys()].filter((k) => !was.has(k))
    : command.kind === 'delete' ? [...was.keys()].filter((k) => !now.has(k))
    : [...was.keys()].filter((k) => (chosen ? chosen.has(k) : changed(k)))
  if (!keys.length) return null
  const all = before.header.length ? before.header : after.header
  const written = new Set(command.columns.map((c) => c.toLowerCase()))
  const linked = new Set(table.links.flatMap((l) => l.columns.map((c) => c.toLowerCase())))
  const rowOf = (k: string) => (command.kind === 'insert' ? now.get(k)! : was.get(k)!)
  // the number, who it is about, what is written, the status, the times: the order they are asked about
  const worth = (c: string) => table.key.some((x) => same(x, c)) ? 0 : linked.has(c.toLowerCase()) ? 1 : written.has(c.toLowerCase()) ? (keys.some((k) => isTime((now.get(k) ?? was.get(k))![at(now.has(k) ? after : before, c)])) ? 4 : 2) : /status|state/i.test(c) ? 3 : keys.some((k) => isTime(rowOf(k)[at(command.kind === 'insert' ? after : before, c)])) ? 4 : 9
  const columns = all.filter((c) => worth(c) < 9).sort((a, b) => worth(a) - worth(b)).slice(0, WIDEST)
  const said = (column: string, v: Value) => {
    const name = v === null ? undefined : names[column.toLowerCase()]?.get(String(v))
    return name ? `${v} · ${name}` : shown(v)
  }
  return {
    kind: command.kind,
    columns,
    rows: keys.map((k) => ({
      key: k,
      cells: columns.map((c) => {
        const old = was.get(k)?.[at(before, c)] ?? null
        const next = now.get(k)?.[at(after, c)] ?? null
        if (command.kind === 'insert') return { value: said(c, next) }
        if (command.kind === 'delete' || old === next) return { value: said(c, old) }
        return { value: said(c, next), was: said(c, old) }
      }),
    })),
  }
}

/** The rows of `INSERT … VALUES` as they are written, for a command that cannot run without its trigger (two of its rows clash
 *  with each other). null where a value is not a plain number, text or NULL. */
export function writtenRows(command: Command, table: SetupTable, statement: string, names: Record<string, Map<string, string>>): CommandTable | null {
  const body = /\bvalues\b([\s\S]*)$/i.exec(plain(statement))?.[1]
  if (command.kind !== 'insert' || !command.columns.length || !body) return null
  const value = /\s*(?:N?'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|(null))\s*/iy
  const rows: Value[][] = []
  for (let i = body.indexOf('('); i >= 0; i = body.indexOf('(', i)) {
    const row: Value[] = []
    for (let next = ','; next === ','; next = body[i]) {
      value.lastIndex = i + 1
      const m = value.exec(body)
      if (!m) return null
      row.push(m[3] ? null : m[2] !== undefined ? Number(m[2]) : m[1].replace(/''/g, "'"))
      i = value.lastIndex
    }
    if (body[i] !== ')' || row.length !== command.columns.length) return null
    rows.push(row)
  }
  if (!rows.length) return null
  // numbered by their place in the command: two of them may carry one key
  const header = ['#', ...command.columns]
  const sent = { header, rows: rows.map((r, n) => [n + 1, ...r]) }
  const key = ['#']
  return commandTable(command, { ...table, key }, { header, rows: [] }, sent, null, names)
}
