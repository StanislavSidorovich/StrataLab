// Favourites, recently used and "Show all" of the tree's lists, kept in this browser. Without
// localStorage they work the same and last until the page is closed. Rules: src/core/sidebarLists.ts.
import { create } from 'zustand'
import { forget, noteUsed, readPrefs, renamed, toggleExpanded, toggleFavourite, usedBySql, type ListKind, type ListPrefs } from '../core/sidebarLists'
import type { TableInfo } from '../db/catalog'

const key = (kind: ListKind) => `stratalab.sidebar.${kind}`

function load(kind: ListKind): ListPrefs {
  try {
    return readPrefs(localStorage.getItem(key(kind)))
  } catch {
    return readPrefs(null)
  }
}

type SidebarState = Record<ListKind, ListPrefs> & {
  /** the table clicked last in the tree (its id): it stays visible in a shortened list */
  selected: string | null
}

export const useSidebarPrefs = create<SidebarState>(() => ({ datasets: load('datasets'), databases: load('databases'), tables: load('tables'), selected: null }))

function change(kind: ListKind, f: (p: ListPrefs) => ListPrefs) {
  const before = useSidebarPrefs.getState()[kind]
  const after = f(before)
  if (after === before) return
  useSidebarPrefs.setState({ [kind]: after })
  try {
    localStorage.setItem(key(kind), JSON.stringify(after))
  } catch {
    /* no storage: remembered until the page is closed */
  }
}

/** A table's id in these lists: with its schema, and PostgreSQL's apart from DuckDB's. */
export const tableId = (t: { schema: string; name: string }, postgres = false) => `${postgres ? 'pg:' : ''}${t.schema}/${t.name}`

export const star = (kind: ListKind, id: string) => change(kind, (p) => toggleFavourite(p, id))
export const showAll = (kind: ListKind, list: string) => change(kind, (p) => toggleExpanded(p, list))
export const used = (kind: ListKind, ids: string[]) => change(kind, (p) => noteUsed(p, ids))
export const selectTable = (id: string) => useSidebarPrefs.setState({ selected: id })

export function renameTableInPrefs(schema: string, from: string, to: string) {
  change('tables', (p) => renamed(p, tableId({ schema, name: from }), tableId({ schema, name: to })))
}

/** A renamed dataset keeps its star, and so do its tables. */
export function renameSchemaInPrefs(from: string, to: string, tables: string[]) {
  change('datasets', (p) => renamed(p, from, to))
  change('tables', (p) => tables.reduce((q, name) => renamed(q, tableId({ schema: from, name }), tableId({ schema: to, name })), renamed(p, from, to)))
}

/** The tables and schemas a Run named become the recently used ones. */
export function noteRun(sql: string, catalog: { tables: TableInfo[]; schemas: string[]; databases: string[] }, database?: string, postgres = false) {
  const r = usedBySql(sql, catalog.tables, catalog.schemas, database)
  used('tables', r.tables.map((t) => tableId(t, postgres)))
  if (postgres) return
  used('datasets', r.schemas.filter((s) => !catalog.databases.includes(s)))
  used('databases', r.schemas.filter((s) => catalog.databases.includes(s)))
}

type Catalog = { tables: TableInfo[]; schemas: string[]; databases: string[] }

/**
 * After the catalog was read again: what is gone leaves the favourites and recents, and what has
 * just been made (a new dataset or database, an imported table) counts as used, so it is in sight.
 */
export function noteCatalogChange(before: Catalog, after: Catalog) {
  const ids = (c: Catalog) => new Set(c.tables.map((t) => tableId(t)))
  const [had, has] = [ids(before), ids(after)]
  const goneTables = [...had].filter((x) => !has.has(x))
  const goneSchemas = before.schemas.filter((s) => !after.schemas.includes(s))
  change('tables', (p) => forget(p, [...goneTables, ...goneSchemas]))
  change('datasets', (p) => forget(p, goneSchemas))
  change('databases', (p) => forget(p, goneSchemas))

  const newSchemas = after.schemas.filter((s) => !before.schemas.includes(s))
  // a restored backup brings many at once: none of them is "the one just made"
  if (newSchemas.length === 1) used(after.databases.includes(newSchemas[0]) ? 'databases' : 'datasets', newSchemas)
  const newTables = after.tables.filter((t) => !had.has(tableId(t)) && (t.schema === 'main' || before.schemas.includes(t.schema)))
  if (newTables.length <= 3) used('tables', newTables.map((t) => tableId(t)))
}
