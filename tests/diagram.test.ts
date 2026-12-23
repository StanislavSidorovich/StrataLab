import { describe, expect, it } from 'vitest'
import { arrowLanes, diagramWords, orderedBoxes, ordinal } from '../src/core/diagram'
import { readProjectFile } from '../src/core/projectFile'
import { tinyLevels } from './helpers/tinyLevels'

const diagram = {
  boxes: [{ id: 'l', title: 'loans', order: 3 }, { id: 'm', title: 'models', order: 1 }, { id: 'b', title: 'bikes', order: 2, rows: ['bike_id'] }],
  arrows: [{ from: 'l', to: 'b', label: 'bike_id' }, { from: 'l', to: 'm' }, { from: 'b', to: 'm' }],
}

describe('diagram', () => {
  it('orders the boxes by their number, the others after them', () => {
    expect(orderedBoxes(diagram.boxes).map((b) => b.id)).toEqual(['m', 'b', 'l'])
    expect(orderedBoxes([{ id: 'x', title: 'x' }, { id: 'y', title: 'y', order: 1 }, { id: 'z', title: 'z' }]).map((b) => b.id)).toEqual(['y', 'x', 'z'])
  })
  it('gives one lane to each box that is referred to, the shortest way inside', () => {
    expect([...arrowLanes(diagram)]).toEqual([['b', 0], ['m', 1]])
    expect(arrowLanes({ boxes: diagram.boxes, arrows: [{ from: 'b', to: 'b' }] }).size).toBe(0)
  })
  it('says the picture in words', () => {
    expect(diagramWords(diagram)).toEqual(['models, filled 1st.', 'bikes, filled 2nd. In it: bike_id. Refers to models.', 'loans, filled 3rd. Refers to bikes (bike_id), models.'])
    expect([4, 11, 12, 13, 21].map(ordinal)).toEqual(['4th', '11th', '12th', '13th', '21st'])
  })
})

describe('a diagram in a project file', () => {
  const read = (d: unknown) => {
    const p = tinyLevels()
    const blocks = (p.project.steps[0] as { read: { blocks: object[] } }).read.blocks
    blocks.splice(0, blocks.length, d === undefined ? { title: 'No drawing' } : { title: 'Drawn', diagram: d })
    const out = readProjectFile(JSON.stringify(p))
    return out.ok ? [] : out.errors
  }
  it('opens, and a file without one still does', () => {
    expect(read(diagram)).toEqual([])
    expect(read(undefined)).toEqual([])
  })
  it('names what is wrong', () => {
    expect(read({ ...diagram, arrows: [{ from: 'l', to: 'gone' }] }).join()).toContain('diagram.arrows[1]: there is no box "gone".')
    expect(read({ ...diagram, boxes: [...diagram.boxes, diagram.boxes[0]] }).join()).toContain('The box id "l" is there twice.')
    expect(read({ boxes: [], arrows: diagram.arrows }).join()).toContain('boxes needs at least 1 entry.')
    expect(read({ ...diagram, arrows: [] }).join()).toContain('arrows needs at least 1 entry.')
    expect(read({ ...diagram, boxes: [{ id: 'a', title: 'a', order: 0 }] }).join()).toContain('order should be a whole number from 1.')
  })
})
