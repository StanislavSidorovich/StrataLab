import { describe, expect, it } from 'vitest'
import { diagramLevels } from '../src/core/diagram'
import { originOf } from '../src/core/projectOrigin'
import { splitSetup } from '../src/core/projectTimeline'
import { isShort, readRows, splitOf } from '../src/core/readLayout'
import type { ProjectStep } from '../src/data/triggerProject/types'
import { tinyLevels } from './helpers/tinyLevels'

const short = { title: 'a', text: ['one line'] }
const long = { title: 'b', text: ['x'.repeat(800)] }
const table = { title: 'c', table: { columns: ['a'], rows: [['1']] }, after: ['look'] }

describe('how blocks to read share the width', () => {
  it('puts up to three short neighbours in a row, four two and two', () => {
    expect(readRows([short, short, long, short, short, short])).toEqual([[0, 1], [2], [3, 4, 5]])
    expect(readRows([table, short, short, short])).toEqual([[0, 1], [2, 3]])
    expect(readRows([])).toEqual([])
    expect(isShort({ title: 'code', code: 'SELECT 1' })).toBe(false)
  })
  it('splits a table or a picture from its words, and nothing that has no words', () => {
    expect(splitOf(table)).toBe('table')
    expect(splitOf({ title: 'd', text: ['t'], flow: [['a', 'b']] })).toBe('picture')
    expect(splitOf({ title: 'e', table: table.table })).toBeNull()
    expect(splitOf(short)).toBeNull()
  })
})

describe('boxes stand level with what they refer to', () => {
  it('so two arrows do not cross', () => {
    const box = (id: string) => ({ id, title: id })
    const levels = diagramLevels({ boxes: ['a', 'b', 'x', 'y'].map(box), arrows: [{ from: 'x', to: 'b' }, { from: 'y', to: 'a' }] })!
    expect(levels[1].map((b) => b.id)).toEqual(['y', 'x'])
  })
})

describe('where it all came from', () => {
  it('counts the tables, the commands, the rules and the cases', () => {
    const { project } = tinyLevels()
    const links = originOf(project.database, splitSetup(project.setup), project.steps as ProjectStep[])
    expect(links).toHaveLength(5)
    expect(links[1].result).toBe('2 tables, all empty')
    expect(links[3].result).toContain('2 rules')
  })
})
