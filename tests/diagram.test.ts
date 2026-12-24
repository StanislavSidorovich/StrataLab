import { describe, expect, it } from 'vitest'
import { arrowLanes, diagramLevels, diagramWords, gapTargets, orderedBoxes, ordinal, passHeight } from '../src/core/diagram'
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

describe('the columns of the wide picture', () => {
  const boxes = (...ids: string[]) => ids.map((id) => ({ id, title: id }))
  const ids = (d: Parameters<typeof diagramLevels>[0]) => diagramLevels(d)?.map((c) => c.map((b) => b.id)) ?? null
  const arrows = (...pairs: string[]) => pairs.map((p) => ({ from: p[0], to: p[1] }))

  it('puts a box one column after the furthest box it refers to, in the order of the numbers', () => {
    expect(ids(diagram)).toEqual([['m'], ['b'], ['l']])
    const shop = {
      boxes: [{ id: 'o', title: 'orders', order: 4 }, { id: 'c', title: 'cities', order: 1 }, { id: 's', title: 'shops', order: 3 }, { id: 'p', title: 'people', order: 2 }],
      arrows: arrows('sc', 'oc', 'os', 'op'),
    }
    expect(ids(shop)).toEqual([['c', 'p'], ['s'], ['o']])
  })
  it('keeps a box with no arrows in the first column', () => {
    expect(ids({ boxes: boxes('a', 'b', 'x'), arrows: arrows('ba') })).toEqual([['a', 'x'], ['b']])
  })
  it('has no columns for a ring, a box that refers to itself, or one box', () => {
    expect(ids({ boxes: boxes('a', 'b'), arrows: arrows('ab', 'ba') })).toBeNull()
    expect(ids({ boxes: boxes('a', 'b', 'c', 'd'), arrows: arrows('ab', 'bc', 'cd', 'db') })).toBeNull()
    expect(ids({ boxes: boxes('a', 'b'), arrows: arrows('ba', 'bb') })).toBeNull()
    expect(ids({ boxes: boxes('a'), arrows: arrows('aa') })).toBeNull()
    expect(ids({ boxes: boxes('a', 'b'), arrows: [] })).toBeNull()
  })
  it('takes two arrows between the same boxes, and ten boxes', () => {
    expect(ids({ boxes: boxes('a', 'b'), arrows: arrows('ba', 'ba') })).toEqual([['a'], ['b']])
    const many = boxes(...'abcdefghij')
    expect(ids({ boxes: many, arrows: arrows(...'bcdefghij'.split('').map((x) => `${x}a`)) })!.map((c) => c.length)).toEqual([1, 9])
  })
  it('counts the arrows of each gap, one for each box they point at', () => {
    const d = { boxes: boxes('a', 'b', 'c', 'd'), arrows: arrows('ba', 'cb', 'da', 'ca') }
    expect(gapTargets(d, diagramLevels(d)!)).toEqual([['a'], ['b', 'a']])
  })
  it('finds a way past the boxes between two ends', () => {
    const inTheWay = [{ top: 0, bottom: 100 }]
    expect(passHeight(150, 20, inTheWay)).toBe(150) // straight on under the box
    expect(passHeight(20, 30, inTheWay)).toBe(105) // under it: there is no room above
    expect(passHeight(150, 20, [])).toBeGreaterThanOrEqual(20)
    expect(passHeight(120, 130, inTheWay)).toBe(130) // nothing to go round
    expect(passHeight(60, 60, [{ top: 0, bottom: 40 }, { top: 80, bottom: 200 }])).toBe(60) // between two boxes
    expect(passHeight(20, 30, inTheWay, [105])).toBe(113) // not on top of another line
    for (const y of [passHeight(50, 50, inTheWay), passHeight(50, 50, inTheWay, [105, 113])]) expect(y).toBeGreaterThanOrEqual(104)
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
