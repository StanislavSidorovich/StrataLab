import { describe, expect, it } from 'vitest'
import { addArrow, BLOCKS, cleanArrows, firstProblem, LEVELS, moments, parseProgress, remarks, run, upstream, type Arrow, type BlockId, type Level } from '../src/core/biPipeline'
import { layout, type Point } from '../src/core/biPipelineLayout'
import { courseFromHash, courseHash } from '../src/core/courseLink'

const [one, two, three] = LEVELS
const without = (level: Level, from: BlockId, to: BlockId) => level.solution.filter(([a, b]) => !(a === from && b === to))

describe('levels', () => {
  it('have 4, 7 and 10 blocks, never shown in a solving order', () => {
    expect(LEVELS.map((l) => l.blocks.length)).toEqual([4, 7, 10])
    for (const l of LEVELS) {
      expect(new Set(l.blocks).size).toBe(l.blocks.length)
      for (const [a, needs] of Object.entries(l.needs)) for (const n of needs) expect(l.blocks).toEqual(expect.arrayContaining([a, n.before]))
      expect(l.question.options.filter((o) => o.right)).toHaveLength(1)
      for (const o of l.question.options) expect(o.why.length).toBeGreaterThan(10)
    }
    expect(new Set(LEVELS.map((l) => l.question.options.findIndex((o) => o.right))).size).toBe(3)
  })

  it('are solvable: the shown order runs clean', () => {
    for (const l of LEVELS) {
      expect(cleanArrows(l, l.solution)).toEqual(l.solution)
      expect(run(l, l.solution)).toMatchObject({ outcome: 'ok', problem: null })
      expect(remarks(l, l.solution)).toEqual([])
    }
  })

  it('accept another right order', () => {
    const chain = (...ids: BlockId[]): Arrow[] => ids.slice(1).map((b, i) => [ids[i], b])
    expect(run(one, chain('clearDw', 'dBike', 'dStation', 'fact')).outcome).toBe('ok')
    expect(remarks(one, chain('clearDw', 'dBike', 'dStation', 'fact'))[0]).toMatch(/side by side/)
    // the warehouse may be emptied while staging is still loading, when there is no gate
    expect(run(two, chain('clearDw', 'clearStg', 'copy', 'dCustomer', 'dStation', 'dBike', 'fact')).outcome).toBe('ok')
    // the Wait block is optional
    const noWait: Arrow[] = [...three.solution.filter(([a, b]) => a !== 'wait' && b !== 'wait'), ['dStation', 'fact'], ['dBike', 'fact'], ['dCustomer', 'fact'], ['dDate', 'fact']]
    expect(run(three, noWait).outcome).toBe('ok')
    expect(remarks(three, noWait).join()).toMatch(/Wait/)
  })
})

describe('mistakes', () => {
  it('each missing or turned arrow of a chain says its own thing', () => {
    const cases: [Level, Arrow[], BlockId][] = [
      [one, without(one, 'clearDw', 'dStation'), 'dStation'],
      [one, without(one, 'clearDw', 'dBike'), 'dBike'],
      [one, without(one, 'dStation', 'fact'), 'fact'],
      [one, without(one, 'dBike', 'fact'), 'fact'],
      [two, without(two, 'clearStg', 'copy'), 'copy'],
      [two, without(two, 'copy', 'clearDw'), 'dStation'],
      [two, without(two, 'dCustomer', 'fact'), 'fact'],
      [three, without(three, 'copy', 'check'), 'check'],
      [three, without(three, 'check', 'clearDw'), 'clearDw'],
      [three, without(three, 'dDate', 'wait'), 'fact'],
    ]
    for (const [level, arrows, block] of cases) expect(run(level, arrows).problem?.block, JSON.stringify(arrows)).toBe(block)
    const messages = cases.map(([level, arrows]) => run(level, arrows).problem!.message)
    expect(new Set(messages).size).toBe(messages.length)
    expect(run(one, without(one, 'dBike', 'fact')).problem!.message).toMatch(/No bike has a surrogate key/)
    expect(run(two, without(two, 'clearStg', 'copy')).problem!.message).toMatch(/loaded twice/)
  })

  it('tells a turned arrow from a missing one', () => {
    const turned: Arrow[] = [...without(one, 'clearDw', 'dStation'), ['dStation', 'clearDw']]
    const p = run(one, cleanArrows(one, turned.reverse())).problem!
    expect(p).toMatchObject({ block: 'dStation', reversed: true })
    expect(p.message).toMatch(/emptied after dim_station/)
  })

  it('stops at the first real problem', () => {
    const r = run(two, without(two, 'clearStg', 'copy'))
    const reached = r.steps.flatMap((s) => Object.keys(s))
    expect(reached).not.toContain('fact')
    expect(r.outcome).toBe('problem')
  })
})

describe('the quality gate', () => {
  it('stops a bad file and counts it as the pipeline working', () => {
    const r = run(three, three.solution, true)
    expect(r.outcome).toBe('gated')
    const state = Object.assign({}, ...r.steps) as Record<BlockId, string>
    expect(state.check).toBe('fail')
    for (const id of ['clearDw', 'dStation', 'dDate', 'wait', 'fact'] as BlockId[]) expect(state[id]).toBe('skip')
  })

  it('does not call a pipeline safe that empties the warehouse beside the checks', () => {
    const beside: Arrow[] = [...without(three, 'check', 'clearDw'), ['copy', 'clearDw']]
    expect(run(three, beside, true)).toMatchObject({ outcome: 'problem', problem: { block: 'clearDw', kind: 'gate' } })
  })

  it('has no bad file on a level without checks', () => {
    expect(run(one, one.solution, true).outcome).toBe('ok')
  })
})

describe('edge cases', () => {
  it('no arrows: everything starts at once and the run says so', () => {
    for (const l of LEVELS) {
      const r = run(l, [])
      expect(r).toMatchObject({ outcome: 'problem', unordered: true })
      expect(r.steps).toHaveLength(1)
    }
  })

  it('refuses a block to itself, the same arrow twice and a loop', () => {
    const a: Arrow[] = [['clearDw', 'dStation'], ['dStation', 'fact']]
    expect(addArrow(a, 'fact', 'fact')).toEqual({ arrows: a, refused: 'self' })
    expect(addArrow(a, 'clearDw', 'dStation')).toEqual({ arrows: a, refused: 'twice' })
    expect(addArrow(a, 'fact', 'clearDw')).toEqual({ arrows: a, refused: 'loop' })
  })

  it('a block left unconnected starts first and breaks', () => {
    const r = run(one, [['clearDw', 'dStation'], ['dStation', 'fact']])
    expect(r.problem?.block).toBe('dBike')
  })

  it('running twice gives the same run', () => {
    expect(run(three, three.solution)).toEqual(run(three, three.solution))
  })

  it('a foreign loop does not hang', () => {
    expect(moments(['dStation', 'dBike'], [['dStation', 'dBike'], ['dBike', 'dStation']]).flat()).toHaveLength(2)
    expect(upstream([['dStation', 'dBike'], ['dBike', 'dStation']], 'dBike').has('dStation')).toBe(true)
  })

  it('has no problem to help with when the order is right', () => {
    expect(firstProblem(three, three.solution)).toBeNull()
  })
})

describe('saved progress', () => {
  it('reads nothing, rubbish and foreign arrows as a fresh start', () => {
    for (const raw of [null, '', 'no', 'null', '5', '{"solved":"x","arrows":7}']) expect(parseProgress(raw)).toEqual({ solved: [], arrows: {}, intro: false })
    const p = parseProgress(JSON.stringify({ solved: [2, 2, 9], intro: true, arrows: { 1: [['clearDw', 'dStation'], ['clearDw', 'dStation'], ['x', 'fact'], ['wait', 'fact'], ['dStation', 'clearDw']], 9: [] } }))
    expect(p).toEqual({ solved: [2], intro: true, arrows: { 1: [['clearDw', 'dStation']] } })
  })
})

describe('address', () => {
  it('round trip', () => {
    expect(courseFromHash('#course=bi&build=1')).toMatchObject({ course: 'bi', build: true })
    expect(courseFromHash('#course=bi&build=1&level=3')).toMatchObject({ build: true, level: 3 })
    expect(courseFromHash('#course=bi&build=1&level=9')?.level).toBeUndefined()
    expect(courseHash({ course: 'bi', build: true, level: 2 })).toBe('#course=bi&build=1&level=2')
    // only Business Intelligence has the page, and a theory address stays one
    expect(courseFromHash('#course=bpm&build=1')?.build).toBeUndefined()
    expect(courseFromHash('#course=bi&theory=ch1&build=1')?.build).toBeUndefined()
  })
})

// ---- layout -------------------------------------------------------------------------------------------------------

type Segment = [Point, Point]
const segments = (p: Point[]): Segment[] => p.slice(1).map((b, i) => [p[i], b])
/** two pieces on one line that share more than a point */
function overlap([a, b]: Segment, [c, d]: Segment) {
  for (const axis of [0, 1]) {
    const other = 1 - axis
    if (a[axis] === b[axis] && c[axis] === d[axis] && Math.abs(a[axis] - c[axis]) < 3) {
      const lo = Math.max(Math.min(a[other], b[other]), Math.min(c[other], d[other]))
      const hi = Math.min(Math.max(a[other], b[other]), Math.max(c[other], d[other]))
      if (hi - lo > 1) return true
    }
  }
  return false
}

describe('layout', () => {
  const pairs = (l: Level, arrows: Arrow[]) => arrows.map(([a, b]) => [l.blocks.indexOf(a), l.blocks.indexOf(b)] as [number, number])
  // every order of every pair, as far as a learner could draw it without a loop
  const many = (l: Level, seed: number): Arrow[] => {
    let list: Arrow[] = []
    let x = seed
    for (let i = 0; i < 60 && list.length < 16; i++) {
      x = (x * 48271) % 2147483647
      const a = l.blocks[x % l.blocks.length]
      x = (x * 48271) % 2147483647
      list = addArrow(list, a, l.blocks[x % l.blocks.length]).arrows
    }
    return list
  }

  it('keeps arrows off the blocks and apart from each other', () => {
    for (const l of LEVELS) {
      for (const arrows of [l.solution, many(l, 7), many(l, 99), many(l, 1234)]) {
        for (const columns of [1, 2, 3, 4]) {
          const out = layout(l.blocks.length, pairs(l, arrows), columns, 180, 90)
          const all = out.paths.map(segments)
          all.forEach((path, i) => {
            for (const [a, b] of path) {
              for (const box of out.boxes) {
                const inside = Math.max(a[0], b[0]) > box.x && Math.min(a[0], b[0]) < box.x + box.w && Math.max(a[1], b[1]) > box.y && Math.min(a[1], b[1]) < box.y + box.h
                expect(inside, `level ${l.n}, ${columns} columns, arrow ${arrows[i]}`).toBe(false)
              }
              for (const x of [a[0], b[0]]) expect(x >= 0 && x <= out.width).toBe(true)
              for (let j = i + 1; j < all.length; j++) for (const s of all[j]) expect(overlap([a, b], s), `level ${l.n}, ${columns} columns, ${arrows[i]} on ${arrows[j]}`).toBe(false)
            }
          })
        }
      }
    }
  })

  it('names every block', () => {
    for (const l of LEVELS) for (const b of l.blocks) expect(BLOCKS[b].name.length).toBeLessThanOrEqual(34)
  })
})
