// Where the blocks of "Build the pipeline" stand and how its arrows go (core/biPipeline.ts). A block's place means nothing,
// so the places are fixed and the arrows run only in the corridors between them: an arrow never crosses a block, and no two
// arrows lie on top of each other.
//
// Grid (wide screens): an arrow leaves the right side of its block and enters the left side of the other, through the
// corridor between columns (and, for a longer way, one between rows). Column (phones, `columns: 1`): arrows leave and enter
// the left side and run in lanes of one gutter.

export interface Box { x: number; y: number; w: number; h: number }
export type Point = [number, number]
export interface Layout {
  boxes: Box[]
  /** one polyline per arrow, from the source's side to the target's */
  paths: Point[][]
  width: number
  height: number
}

/** between two lanes of a corridor */
const LANE = 9
const EDGE = 10
const MIN_CORRIDOR = 30
const ROW_CORRIDOR = 24

/** Lanes of one corridor: spans that overlap get different lanes. */
function lanes(spans: [number, number][]): { lane: number[]; count: number } {
  const ends: number[] = []
  const lane = new Array<number>(spans.length)
  const order = spans.map((_, i) => i).sort((a, b) => spans[a][0] - spans[b][0] || spans[a][1] - spans[b][1])
  for (const i of order) {
    let l = ends.findIndex((end) => end < spans[i][0])
    if (l < 0) l = ends.length
    ends[l] = spans[i][1]
    lane[i] = l
  }
  return { lane, count: ends.length }
}

const corridorWidth = (count: number, min: number) => Math.max(min, count ? (count - 1) * LANE + 2 * EDGE : 0)

/**
 * `count` blocks in `columns` columns of `blockWidth` × `blockHeight`; `arrows` are pairs of block indexes. The height a
 * block needs for its ports is added: they never come closer than 6px. `room` widens the corridors in advance, so that the
 * blocks do not move each time an arrow is drawn.
 */
export function layout(count: number, arrows: [number, number][], columns: number, blockWidth: number, blockHeight: number, room = { x: MIN_CORRIDOR, y: ROW_CORRIDOR }): Layout {
  const single = columns <= 1
  const cols = single ? 1 : columns
  const rows = Math.ceil(count / cols)
  const col = (i: number) => i % cols
  const row = (i: number) => Math.floor(i / cols)

  // every arrow has two ports; the ports of one side of one block share its height
  const side = (block: number, end: 'out' | 'in') => (single ? 'l' : end === 'out' ? 'r' : 'l') + block
  const onSide = new Map<string, number>()
  const port = arrows.map(([a, b]) => {
    return ([side(a, 'out'), side(b, 'in')] as const).map((k) => {
      const n = onSide.get(k) ?? 0
      onSide.set(k, n + 1)
      return { key: k, n }
    })
  })
  const h = Math.max(blockHeight, ...[...onSide.values()].map((n) => (n + 1) * (single ? 7 : 15)))
  // In the grid the ways out keep to the upper half of a block and the ways in to the lower: the pieces that lead from two
  // blocks into one corridor then never share a line.
  const offset = (p: { key: string; n: number }) => {
    const at = (p.n + 1) / (onSide.get(p.key)! + 1)
    return single ? h * at : h * (p.key.startsWith('r') ? 0.06 + 0.42 * at : 0.52 + 0.42 * at)
  }

  if (single) {
    const y = (i: number) => EDGE + i * (h + ROW_CORRIDOR)
    const ends = arrows.map(([a, b], k) => [y(a) + offset(port[k][0]), y(b) + offset(port[k][1])] as const)
    // short arrows take the lanes next to the blocks, so fewer of them cross
    const order = ends.map((_, k) => k).sort((a, b) => Math.abs(ends[a][1] - ends[a][0]) - Math.abs(ends[b][1] - ends[b][0]))
    const spans = order.map((k) => [Math.min(...ends[k]), Math.max(...ends[k])] as [number, number])
    const taken: [number, number][][] = []
    const laneOf = new Array<number>(arrows.length)
    spans.forEach(([lo, hi], i) => {
      let l = taken.findIndex((list) => list.every(([a, b]) => hi < a || lo > b))
      if (l < 0) l = taken.push([]) - 1
      taken[l].push([lo, hi])
      laneOf[order[i]] = l
    })
    const gutter = corridorWidth(taken.length, room.x)
    const boxes = Array.from({ length: count }, (_, i) => ({ x: gutter, y: y(i), w: blockWidth, h }))
    const paths = ends.map(([y1, y2], k): Point[] => {
      const x = gutter - EDGE - laneOf[k] * LANE
      return [[gutter, y1], [x, y1], [x, y2], [gutter, y2]]
    })
    return { boxes, paths, width: gutter + blockWidth + 4, height: y(count - 1) + h + EDGE }
  }

  // corridor c stands left of column c (0 … cols), corridor r above row r (0 … rows)
  const ways = arrows.map(([a, b]) => {
    const from = col(a) + 1
    const to = col(b)
    // neighbouring columns: one vertical piece; else over a corridor between rows, on the side of the target
    const over = from === to ? null : row(b) > row(a) ? row(a) + 1 : row(b) < row(a) ? row(a) : row(a) + 1
    return { from, to, over }
  })
  // rough heights first (rows are one corridor apart), only to tell which pieces overlap
  const rough = (i: number) => row(i) * (h + 1000)
  const roughOver = (r: number) => r * (h + 1000) - 500
  const vertical = Array.from({ length: cols + 1 }, () => [] as { k: number; end: 0 | 1; span: [number, number] }[])
  const horizontal = Array.from({ length: rows + 1 }, () => [] as { k: number; span: [number, number] }[])
  arrows.forEach(([a, b], k) => {
    const w = ways[k]
    const y1 = rough(a) + offset(port[k][0])
    const y2 = rough(b) + offset(port[k][1])
    const put = (c: number, end: 0 | 1, p: number, q: number) => vertical[c].push({ k, end, span: [Math.min(p, q), Math.max(p, q)] })
    if (w.over === null) put(w.from, 0, y1, y2)
    else {
      put(w.from, 0, y1, roughOver(w.over))
      put(w.to, 1, roughOver(w.over), y2)
      horizontal[w.over].push({ k, span: [Math.min(w.from, w.to), Math.max(w.from, w.to)] })
    }
  })
  const vLane = arrows.map(() => [0, 0])
  const widths = vertical.map((list) => {
    const l = lanes(list.map((x) => x.span))
    list.forEach((x, i) => (vLane[x.k][x.end] = l.lane[i]))
    return corridorWidth(l.count, room.x)
  })
  const hLane = arrows.map(() => 0)
  const heights = horizontal.map((list) => {
    const l = lanes(list.map((x) => x.span))
    list.forEach((x, i) => (hLane[x.k] = l.lane[i]))
    return corridorWidth(l.count, room.y)
  })

  const xs: number[] = []
  for (let c = 0, x = 0; c <= cols; c++) {
    xs.push(x)
    x += widths[c] + blockWidth
  }
  const ys: number[] = []
  for (let r = 0, y = 0; r <= rows; r++) {
    ys.push(y)
    y += heights[r] + h
  }
  const boxes = Array.from({ length: count }, (_, i) => ({ x: xs[col(i)] + widths[col(i)], y: ys[row(i)] + heights[row(i)], w: blockWidth, h }))
  const paths = arrows.map(([a, b], k): Point[] => {
    const w = ways[k]
    const p = boxes[a]
    const q = boxes[b]
    const y1 = p.y + offset(port[k][0])
    const y2 = q.y + offset(port[k][1])
    const x1 = xs[w.from] + EDGE + vLane[k][0] * LANE
    if (w.over === null) return [[p.x + p.w, y1], [x1, y1], [x1, y2], [q.x, y2]]
    const x2 = xs[w.to] + EDGE + vLane[k][1] * LANE
    const mid = ys[w.over] + EDGE + hLane[k] * LANE
    return [[p.x + p.w, y1], [x1, y1], [x1, mid], [x2, mid], [x2, y2], [q.x, y2]]
  })
  return { boxes, paths, width: xs[cols] + widths[cols], height: ys[rows] + heights[rows] }
}

/** A polyline with rounded corners, as SVG path data. */
export function roundedPath(points: Point[], radius = 5): string {
  let d = `M${points[0][0]} ${points[0][1]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    const [cx, cy] = points[i + 1]
    const r1 = Math.min(radius, Math.hypot(bx - ax, by - ay) / 2)
    const r2 = Math.min(radius, Math.hypot(cx - bx, cy - by) / 2)
    d += `L${bx - Math.sign(bx - ax) * r1} ${by - Math.sign(by - ay) * r1}Q${bx} ${by} ${bx + Math.sign(cx - bx) * r2} ${by + Math.sign(cy - by) * r2}`
  }
  const last = points[points.length - 1]
  return `${d}L${last[0]} ${last[1]}`
}
