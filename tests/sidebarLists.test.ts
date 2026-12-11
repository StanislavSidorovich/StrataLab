import { describe, expect, it } from 'vitest'
import { LIST_LIMITS, NO_PREFS, RECENT_KEPT, arrangeList, forget, noteUsed, orderItems, readPrefs, renamed, toggleExpanded, toggleFavourite, usedBySql, type ListPrefs } from '../src/core/sidebarLists'

const list = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)
const arrange = (items: string[], more: Partial<Parameters<typeof arrangeList<string>>[1]> = {}) =>
  arrangeList(items, { id: (x) => x, name: (x) => x, prefs: NO_PREFS, limit: 4, expanded: false, ...more })
const prefs = (p: Partial<ListPrefs>): ListPrefs => ({ ...NO_PREFS, ...p })

describe('the order of a list', () => {
  it('puts favourites first, then the recent ones newest first, then the rest as they came', () => {
    const p = prefs({ favourites: ['t5', 't2'], recent: ['t4', 't2', 't3'] })
    expect(orderItems(list(6), (x) => x, p)).toEqual(['t2', 't5', 't4', 't3', 't1', 't6'])
  })

  it('ignores ids that are no longer there', () => {
    expect(orderItems(list(3), (x) => x, prefs({ favourites: ['gone'], recent: ['old', 't3'] }))).toEqual(['t3', 't1', 't2'])
  })

  it('keys by the full id, so the same name in two databases is two items', () => {
    const items = [{ schema: 'a', name: 'cars' }, { schema: 'b', name: 'cars' }]
    const out = orderItems(items, (t) => `${t.schema}.${t.name}`, prefs({ favourites: ['b.cars'] }))
    expect(out.map((t) => t.schema)).toEqual(['b', 'a'])
  })
})

describe('the limit', () => {
  it('shows nothing and no button for an empty list', () => {
    expect(arrange([])).toEqual({ shown: [], toggle: null, filterable: false, noMatches: false })
  })

  it('has no button at exactly the limit, and one past it', () => {
    expect(arrange(list(4)).toggle).toBeNull()
    expect(arrange(list(5))).toMatchObject({ shown: list(4), toggle: 'all' })
    expect(arrange(list(5), { expanded: true })).toMatchObject({ shown: list(5), toggle: 'less' })
  })

  it('keeps a pinned item visible past the limit', () => {
    expect(arrange(list(8), { pinned: ['t7'] }).shown).toEqual(['t1', 't2', 't3', 't4', 't7'])
    // nothing left to show: no button
    expect(arrange(list(5), { pinned: ['t5'] }).toggle).toBeNull()
  })

  it('shows everything while the tree is searched', () => {
    expect(arrange(list(20), { everything: true })).toMatchObject({ shown: list(20), toggle: null, filterable: false })
  })

  it('has the numbers asked for', () => {
    expect(LIST_LIMITS).toEqual({ datasets: 4, databases: 5, tables: 8 })
  })
})

describe('the filter', () => {
  it('appears only past 10 items', () => {
    expect(arrange(list(10)).filterable).toBe(false)
    expect(arrange(list(11)).filterable).toBe(true)
  })

  it('matches any part of the name, whatever the case, past the limit too', () => {
    expect(arrange(list(12), { filter: ' T1 ' })).toMatchObject({ shown: ['t1', 't10', 't11', 't12'], toggle: null })
  })

  it('says when nothing matches', () => {
    expect(arrange(list(12), { filter: 'zzz' })).toMatchObject({ shown: [], noMatches: true })
  })

  it('is ignored once the list is short again and the field is gone', () => {
    expect(arrange(list(3), { filter: 'zzz' }).shown).toEqual(list(3))
  })
})

describe('what is remembered', () => {
  it('starts from defaults when nothing or nonsense was saved', () => {
    for (const text of [null, '', 'not json', '5', '{"favourites":"a"}']) expect(readPrefs(text)).toEqual(NO_PREFS)
    expect(readPrefs('{"favourites":["a",1,"a"],"recent":["b"]}')).toEqual(prefs({ favourites: ['a'], recent: ['b'] }))
  })

  it('toggles a star and a "Show all"', () => {
    const p = toggleFavourite(NO_PREFS, 'a')
    expect(p.favourites).toEqual(['a'])
    expect(toggleFavourite(p, 'a').favourites).toEqual([])
    expect(toggleExpanded(NO_PREFS, 'main').expanded).toEqual(['main'])
  })

  it('moves what was used to the front, once, and keeps only so many', () => {
    expect(noteUsed(prefs({ recent: ['a', 'b', 'c'] }), ['c', 'd']).recent).toEqual(['c', 'd', 'a', 'b'])
    expect(noteUsed(NO_PREFS, list(30)).recent).toHaveLength(RECENT_KEPT)
  })

  it('forgets what was removed', () => {
    const p = prefs({ favourites: ['a', 'b'], recent: ['a'], expanded: ['a'] })
    expect(forget(p, ['a'])).toEqual(prefs({ favourites: ['b'] }))
    expect(forget(p, ['zzz'])).toBe(p)
  })

  it('carries a star over a rename', () => {
    expect(renamed(prefs({ favourites: ['a'], recent: ['a', 'b'] }), 'a', 'z')).toEqual(prefs({ favourites: ['z'], recent: ['z', 'b'] }))
  })
})

describe('what a Run used', () => {
  const tables = [
    { schema: 'main', name: 'orders' },
    { schema: 'demo', name: 'customers' },
    { schema: 'chinook', name: 'Album' },
    { schema: 'Garage', name: 'cars' },
    { schema: 'Garage', name: 'orders' },
  ]
  const schemas = ['chinook', 'Garage']
  const used = (sql: string, database?: string) => {
    const r = usedBySql(sql, tables, schemas, database)
    return [r.tables.map((t) => `${t.schema}.${t.name}`), r.schemas]
  }

  it('finds the tables after FROM and JOIN, and their schemas', () => {
    expect(used('select * from chinook.album a join customers c on 1=1')).toEqual([['chinook.Album', 'demo.customers'], ['chinook']])
  })

  it('reads USE, dbo and brackets', () => {
    expect(used('use [Garage]\ngo\nselect * from dbo.orders')).toEqual([['Garage.orders'], ['Garage']])
    expect(used('select * from Garage.dbo."cars"')).toEqual([['Garage.cars'], ['Garage']])
    expect(used('select * from orders', 'Garage')).toEqual([['Garage.orders'], ['Garage']])
    expect(used('select * from orders')).toEqual([['main.orders'], []])
  })

  it('does not count comments, strings or names the database does not have', () => {
    expect(used("-- from chinook.Album\nselect 'from orders' /* join customers */ from nowhere")).toEqual([[], []])
    expect(used('')).toEqual([[], []])
  })
})
