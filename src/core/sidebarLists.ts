// The tree's long lists, kept short: favourites first, then the recently used, then the rest;
// only the first few until "Show all", and a filter field once a list is long.

/** How many items a list shows before "Show all". Tables: per schema or database. */
export const LIST_LIMITS = { datasets: 4, databases: 5, tables: 8 } as const
/** A list with more items than this gets its own filter field. */
export const FILTER_OVER = 10
/** How many recently used items are remembered, per kind. */
export const RECENT_KEPT = 20

export type ListKind = keyof typeof LIST_LIMITS

/** What this browser remembers about one kind of list. Ids are full ones (a table's has its schema). */
export interface ListPrefs {
  favourites: string[]
  /** most recent first */
  recent: string[]
  /** the lists left on "Show all" */
  expanded: string[]
}

export const NO_PREFS: ListPrefs = { favourites: [], recent: [], expanded: [] }

/** Reads what was saved; anything missing or broken is left at its default. */
export function readPrefs(text: string | null): ListPrefs {
  let raw: unknown
  try {
    raw = JSON.parse(text ?? 'null')
  } catch {
    raw = null
  }
  const strings = (key: keyof ListPrefs) => {
    const v = (raw as Record<string, unknown> | null)?.[key]
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []
  }
  return { favourites: strings('favourites'), recent: strings('recent'), expanded: strings('expanded') }
}

const toggled = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

export const toggleFavourite = (p: ListPrefs, id: string): ListPrefs => ({ ...p, favourites: toggled(p.favourites, id) })

export const toggleExpanded = (p: ListPrefs, list: string): ListPrefs => ({ ...p, expanded: toggled(p.expanded, list) })

/** `ids` were just used; the first of them ends up the most recent. */
export function noteUsed(p: ListPrefs, ids: string[]): ListPrefs {
  if (ids.length === 0) return p
  const recent = [...new Set([...ids, ...p.recent])].slice(0, RECENT_KEPT)
  return recent.join('\n') === p.recent.join('\n') ? p : { ...p, recent }
}

/** What was removed from the database leaves favourites, recents and its own "Show all". */
export function forget(p: ListPrefs, ids: string[]): ListPrefs {
  const gone = new Set(ids)
  const keep = (l: string[]) => l.filter((x) => !gone.has(x))
  const next = { favourites: keep(p.favourites), recent: keep(p.recent), expanded: keep(p.expanded) }
  const same = next.favourites.length === p.favourites.length && next.recent.length === p.recent.length && next.expanded.length === p.expanded.length
  return same ? p : next
}

/** A renamed item keeps its star and its place among the recent ones. */
export function renamed(p: ListPrefs, from: string, to: string): ListPrefs {
  const swap = (l: string[]) => [...new Set(l.map((x) => (x === from ? to : x)))]
  return { favourites: swap(p.favourites), recent: swap(p.recent), expanded: swap(p.expanded) }
}

/** Favourites (in the list's own order), then recently used (newest first), then the rest as they came. */
export function orderItems<T>(items: T[], id: (t: T) => string, prefs: ListPrefs): T[] {
  const favourites = new Set(prefs.favourites)
  const recency = new Map(prefs.recent.map((x, i) => [x, i]))
  const starred = items.filter((t) => favourites.has(id(t)))
  const recent = items.filter((t) => !favourites.has(id(t)) && recency.has(id(t))).sort((a, b) => recency.get(id(a))! - recency.get(id(b))!)
  const rest = items.filter((t) => !favourites.has(id(t)) && !recency.has(id(t)))
  return [...starred, ...recent, ...rest]
}

export interface ArrangedList<T> {
  /** what to draw, in order */
  shown: T[]
  /** the button under the list, if any */
  toggle: 'all' | 'less' | null
  /** whether the list is long enough for a filter field */
  filterable: boolean
  noMatches: boolean
}

export function arrangeList<T>(
  items: T[],
  o: {
    id: (t: T) => string
    name: (t: T) => string
    prefs: ListPrefs
    limit: number
    expanded: boolean
    filter?: string
    /** ids that stay visible even past the limit: the database in use, the table clicked last */
    pinned?: string[]
    /** everything, no button or filter: the tree's search is on, or tables are being ticked */
    everything?: boolean
  },
): ArrangedList<T> {
  const ordered = orderItems(items, o.id, o.prefs)
  if (o.everything) return { shown: ordered, toggle: null, filterable: false, noMatches: false }
  const filterable = items.length > FILTER_OVER
  const q = filterable ? (o.filter ?? '').trim().toLowerCase() : ''
  if (q) {
    const found = ordered.filter((t) => o.name(t).toLowerCase().includes(q))
    return { shown: found, toggle: null, filterable, noMatches: found.length === 0 }
  }
  if (ordered.length <= o.limit) return { shown: ordered, toggle: null, filterable, noMatches: false }
  if (o.expanded) return { shown: ordered, toggle: 'less', filterable, noMatches: false }
  const pinned = new Set(o.pinned)
  const shown = ordered.filter((t, i) => i < o.limit || pinned.has(o.id(t)))
  return { shown, toggle: shown.length < ordered.length ? 'all' : null, filterable, noMatches: false }
}

export interface NamedTable {
  schema: string
  name: string
}

const PART = String.raw`(?:\[[^\]]+\]|"[^"]+"|[\p{L}_#][\p{L}\p{N}_$]*)`
const REFERENCE = new RegExp(String.raw`\b(from|join|into|update|table|use|summarize|describe)\s+(?:if\s+(?:not\s+)?exists\s+)?(${PART}(?:\s*\.\s*${PART}){0,2})`, 'giu')

/**
 * The tables and schemas a script names, in the order it names them: what "recently used" learns
 * from a Run. A reading of the text, not a parser: a name after FROM, JOIN, INTO, UPDATE, TABLE or
 * USE counts when the database has it; comments and strings don't. `database`: the one a T-SQL tab is in.
 */
export function usedBySql<T extends NamedTable>(sql: string, tables: T[], schemas: string[], database?: string): { tables: T[]; schemas: string[] } {
  const code = sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, ' ')
  const usedTables = new Set<T>()
  const usedSchemas = new Set<string>()
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const schemaNamed = (s: string) => schemas.find((x) => same(x, s))
  let current = database
  for (const m of code.matchAll(REFERENCE)) {
    const parts = [...m[2].matchAll(new RegExp(PART, 'gu'))].map(([p]) => (/^[["]/.test(p) ? p.slice(1, -1) : p))
    if (m[1].toLowerCase() === 'use') {
      const s = schemaNamed(parts[0])
      current = s
      if (s) usedSchemas.add(s)
      continue
    }
    const name = parts[parts.length - 1]
    let schema = parts.length > 1 ? parts[0] : undefined
    if (schema && same(schema, 'dbo')) schema = undefined
    // Without a schema: the database in use, else the user's own tables, then the demo shop, then the exam library.
    const places = schema ? [schema] : current ? [current] : ['main', 'demo', 'exam']
    const found = places.flatMap((p) => tables.filter((t) => same(t.schema, p) && same(t.name, name)))[0]
    if (!found) continue
    usedTables.add(found)
    const s = schemaNamed(found.schema)
    if (s) usedSchemas.add(s)
  }
  return { tables: [...usedTables], schemas: [...usedSchemas] }
}
