// The tables of a rule as a picture beside the code: columns and keys read from the project's `setup`, the boxes and arrows of
// that picture (with the new row, `inserted`), the same tables for Quaera Model, and which table the cursor's alias means. Pure.
import type { Diagram } from '../data/triggerProject/types'
import type { ModelTable } from './modelLink'
import { scriptForeignKeys } from './packSchema'

export interface SetupTable {
  name: string
  columns: { name: string; type: string; notNull: boolean }[]
  key: string[]
  links: { columns: string[]; to: string; toColumns: string[] }[]
}

/** The columns of a box before "all columns". */
export const FEW = 5

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const bare = (s: string) => s.trim().replace(/^[["]|[\]"]$/g, '')
const names = (s: string) => s.split(',').map((c) => bare(c.trim().split(/\s+/)[0])).filter(Boolean)
const NAME = String.raw`(?:(?:\[\w+\]|"\w+"|\w+)\s*\.\s*)?(\[[^\]]+\]|"[^"]+"|\w+)`

/** Split at the commas that are not inside brackets. */
function parts(body: string): string[] {
  const out = ['']
  let depth = 0
  for (const c of body) {
    if (c === ',' && !depth) out.push('')
    else {
      depth += c === '(' ? 1 : c === ')' ? -1 : 0
      out[out.length - 1] += c
    }
  }
  return out.map((p) => p.trim()).filter(Boolean)
}

/** Every `CREATE TABLE` of the script, with the keys written in it or added by `ALTER TABLE`. */
export function setupTables(setup: string): SetupTable[] {
  // texts and comments first: a bracket or a comma inside one is not part of the table
  const text = setup.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, (m) => (m.startsWith("'") ? "''" : ' '))
  const out: SetupTable[] = []
  for (const m of text.matchAll(new RegExp(String.raw`\bcreate\s+table\s+${NAME}\s*\(`, 'gi'))) {
    let k = m.index + m[0].length
    const start = k
    for (let depth = 1; k < text.length && depth > 0; k++) depth += text[k] === '(' ? 1 : text[k] === ')' ? -1 : 0
    const t: SetupTable = { name: bare(m[1]), columns: [], key: [], links: [] }
    for (const part of parts(text.slice(start, k - 1))) {
      const rest = part.replace(/^constraint\s+(\[[^\]]+\]|"[^"]+"|\w+)\s+/i, '')
      const key = /^primary\s+key[^(]*\(([^)]*)\)/i.exec(rest)
      const foreign = new RegExp(String.raw`^foreign\s+key\s*\(([^)]*)\)\s*references\s+${NAME}\s*(?:\(([^)]*)\))?`, 'i').exec(rest)
      if (key) t.key = names(key[1])
      else if (foreign) t.links.push({ columns: names(foreign[1]), to: bare(foreign[2]), toColumns: names(foreign[3] ?? '') })
      else if (!/^(unique|check|index)\b/i.test(rest)) {
        const column = /^(\[[^\]]+\]|"[^"]+"|\w+)\s+(\w+(?:\s*\(\s*[\w\s,]+\))?)([\s\S]*)$/.exec(part)
        if (!column) continue
        const name = bare(column[1])
        const after = column[3]
        const primary = /\bprimary\s+key\b/i.test(after)
        t.columns.push({ name, type: column[2].replace(/\s+/g, ''), notNull: primary || /\bnot\s+null\b/i.test(after) })
        if (primary) t.key = [name]
        const ref = new RegExp(String.raw`\breferences\s+${NAME}\s*(?:\(([^)]*)\))?`, 'i').exec(after)
        if (ref) t.links.push({ columns: [name], to: bare(ref[1]), toColumns: names(ref[2] ?? '') })
      }
    }
    out.push(t)
  }
  for (const c of scriptForeignKeys(text)) {
    const t = out.find((x) => same(x.name, c.table))
    if (t && !t.links.some((l) => same(l.columns.join(), c.columns.join()))) t.links.push({ columns: c.columns, to: c.refTable!, toColumns: c.refColumns ?? [] })
  }
  // a reference that names no column means the key of the other table
  for (const t of out) for (const l of t.links) if (!l.toColumns.length) l.toColumns = out.find((x) => same(x.name, l.to))?.key ?? []
  return out
}

/** What a link means, from the name of its column: `RECEPTIONIST_ID` → "receptionist"; nothing when that only repeats the table. */
export function wordsOfLink(column: string, to: string): string {
  const words = column.replace(/_?(id|code)$/i, '').replace(/_+/g, ' ').trim().toLowerCase()
  const table = to.toLowerCase()
  return !words || [table, table.replace(/s$/, ''), table.replace(/es$/, '')].includes(words.replace(/ /g, '_')) ? '' : words
}

/** The keys first, then the columns the step shows its rows with, then the others as written, up to `FEW`. */
export function keyColumns(t: SetupTable, shown: readonly string[] = []): string[] {
  const linked = t.links.flatMap((l) => l.columns)
  const must = [...t.key, ...linked]
  const pick = [...must, ...shown, ...t.columns.map((c) => c.name)].map((n) => t.columns.find((c) => same(c.name, n))?.name).filter((n): n is string => !!n)
  const few = [...new Set(pick)].slice(0, Math.max(FEW, new Set(must.map((n) => n.toLowerCase())).size))
  return t.columns.map((c) => c.name).filter((n) => few.includes(n))
}

export const INSERTED = 'inserted'

export interface MapOptions {
  /** the table the trigger is on; none: the step's code is a script, there is no new row */
  on: string | null
  all?: boolean
  /** only the columns that make a link: PK and FK */
  keys?: boolean
  /** per table, the columns the step shows first */
  shown?: Record<string, readonly string[] | undefined>
  /** `TABLE.COLUMN` → what the link means */
  words?: Record<string, string>
}

/** The boxes and arrows of the rule's tables, plus `inserted`, which refers to what its table refers to. */
export function tableMap(tables: readonly SetupTable[], rule: readonly string[], { on, all, keys, shown, words }: MapOptions): Diagram {
  const mine = tables.filter((t) => [...rule, ...(on ? [on] : [])].some((n) => same(n, t.name)))
  const said = (t: SetupTable, column: string, to: string) => Object.entries(words ?? {}).find(([k]) => same(k, `${t.name}.${column}`))?.[1] ?? wordsOfLink(column, to)
  const box = (id: string, title: string, t: SetupTable) => {
    const linking = [...t.key, ...t.links.flatMap((l) => l.columns)]
    const columns = all ? t.columns.map((c) => c.name) : keys ? t.columns.map((c) => c.name).filter((c) => linking.some((k) => same(k, c))) : keyColumns(t, shown?.[t.name])
    const rows = columns.map((c) => `${c}${t.key.some((k) => same(k, c)) ? ' PK' : ''}${t.links.some((l) => l.columns.some((x) => same(x, c))) ? ' FK' : ''}`)
    const left = t.columns.length - columns.length
    return { id, title, rows: left && !keys ? [...rows, `… ${left} more`] : rows }
  }
  // the trigger's table and the new row first: they are what is written about
  const boxes = [...mine].sort((a, b) => Number(!!on && same(b.name, on)) - Number(!!on && same(a.name, on))).map((t) => box(t.name, t.name, t))
  const base = on ? mine.find((t) => same(t.name, on)) : undefined
  if (base) boxes.splice(1, 0, { ...box(INSERTED, INSERTED, base), rows: box(INSERTED, INSERTED, base).rows.map((r) => r.replace(/ PK\b/, '')) })
  const arrows = [...mine.map((t) => [t.name, t] as const), ...(base ? [[INSERTED, base] as const] : [])].flatMap(([from, t]) =>
    t.links.flatMap((l) => {
      const to = mine.find((x) => same(x.name, l.to))
      if (!to) return []
      const word = said(t, l.columns[0], to.name)
      return [{ from, to: to.name, label: `${l.columns.join(', ')} → ${l.toColumns.join(', ')}${word ? ` (${word})` : ''}` }]
    }))
  return { boxes, arrows }
}

const DUCK: Record<string, string> = { int: 'INTEGER', bigint: 'BIGINT', smallint: 'SMALLINT', tinyint: 'TINYINT', bit: 'BOOLEAN', money: 'DECIMAL(19,4)', float: 'DOUBLE', real: 'FLOAT', date: 'DATE', time: 'TIME', datetime: 'TIMESTAMP', datetime2: 'TIMESTAMP', smalldatetime: 'TIMESTAMP', char: 'VARCHAR', varchar: 'VARCHAR', nchar: 'VARCHAR', nvarchar: 'VARCHAR', text: 'VARCHAR' }

/** The rule's tables for Quaera Model (src/core/modelLink.ts). */
export function modelTables(tables: readonly SetupTable[], rule: readonly string[]): ModelTable[] {
  return tables.filter((t) => rule.some((n) => same(n, t.name))).map((t) => ({
    name: t.name,
    columns: t.columns.map((c) => {
      const [base, size = ''] = c.type.toLowerCase().split(/(?=\()/)
      const type = base === 'decimal' || base === 'numeric' ? `DECIMAL${size || '(18,0)'}` : DUCK[base] === 'VARCHAR' && /^\(\d+\)$/.test(size) ? `VARCHAR${size}` : DUCK[base] ?? c.type.toUpperCase()
      return { name: c.name, notNull: c.notNull, type }
    }),
    primaryKey: t.key,
    uniques: [],
    foreignKeys: t.links.map((l) => ({ columns: l.columns, refTable: l.to, refColumns: l.toColumns })),
    checks: [],
  }))
}

const NOT_ALIAS = /^(as|on|where|join|inner|left|right|full|cross|set|group|order|having|select|from|values|and|or|begin|end|for|after|instead|union|output|with)$/i

/** The box and column the word at the cursor stands for: `a.`, `a.col` or an alias alone. null: no table of the picture. */
export function litAt(sql: string, before: string, after: string, tables: readonly string[]): { box: string; column?: string } | null {
  const word = /[\w.]*$/.exec(before)![0] + /^[\w.]*/.exec(after)![0]
  if (!word) return null
  const [head, column] = word.split('.')
  const alias = new Map<string, string>([[INSERTED, INSERTED], ['i', INSERTED]])
  for (const t of tables) alias.set(t.toLowerCase(), t)
  for (const m of sql.matchAll(/\b(?:from|join|update|into)\s+(?:dbo\.)?\[?(\w+)\]?(?:[ \t]+(?:as[ \t]+)?(\w+))?/gi)) {
    const box = m[1].toLowerCase() === INSERTED ? INSERTED : tables.find((t) => same(t, m[1]))
    if (box && m[2] && !NOT_ALIAS.test(m[2])) alias.set(m[2].toLowerCase(), box)
  }
  const box = alias.get(head.toLowerCase())
  return box ? { box, column: column || undefined } : null
}
