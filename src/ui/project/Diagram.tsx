// A `diagram` block (src/core/diagram.ts): boxes, each with a line per thing it refers to, and the arrows from that line to the
// head of the box. Wide: the boxes in columns by level, the arrows in the gaps between the columns. Narrow: one column, the
// arrows in a margin on the left. The boxes are ordinary text; only their places are measured.
import { useLayoutEffect, useRef, useState } from 'react'
import { arrowLanes, diagramLevels, diagramWords, gapTargets, orderedBoxes, ordinal, passHeight } from '../../core/diagram'
import { langOf } from '../../core/projectTranslation'
import type { Diagram, DiagramBox } from '../../data/triggerProject/types'
import { Words } from './Words'

/** The narrowest a box of the wide picture may be, in the page's own pixels (so a larger "Aa" falls back to one column sooner). */
const MIN_BOX = 200

export function DiagramView({ diagram, label, lit }: { diagram: Diagram; label: string; /** the box and column to mark */ lit?: { box: string; column?: string } | null }) {
  const boxes = orderedBoxes(diagram.boxes)
  const levels = diagramLevels(diagram)
  const lanes = arrowLanes(diagram)
  const laneStep = Math.min(14, 84 / Math.max(1, lanes.size))
  const gutter = Math.ceil(lanes.size * laneStep) + 14
  const gaps = levels ? gapTargets(diagram, levels) : []
  const most = Math.max(1, ...gaps.map((g) => g.length))
  const step = Math.min(14, 84 / Math.max(1, most - 1))
  const gap = Math.max(48, Math.ceil(28 + (most - 1) * step))
  const title = new Map(boxes.map((b) => [b.id, b.title]))
  const figure = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  const [paths, setPaths] = useState<string[]>([])
  const columns = wide && levels ? levels : [boxes]
  const spread = columns.length > 1

  useLayoutEffect(() => {
    const el = canvas.current!
    const boxEls = () => [...el.querySelectorAll<HTMLElement>('.tp-dia-box')]
    // offsets, not getBoundingClientRect: Lab zooms the page, and the lines are drawn in unzoomed units
    const mid = (e: HTMLElement) => Math.round(e.offsetTop + e.offsetHeight / 2)
    const found = () =>
      diagram.arrows.flatMap((a, i) => {
        const port = el.querySelector<HTMLElement>(`[data-port="${i}"]`)
        const box = boxEls().find((e) => e.dataset.box === a.to)
        const head = box?.querySelector<HTMLElement>('.tp-dia-head')
        return a.from === a.to || !port || !box || !head ? [] : [{ a, port, box, y1: mid(port), y2: mid(head) }]
      })

    const inOneColumn = () =>
      found().map(({ a, y1, y2 }) => {
        const x = gutter - 8 - lanes.get(a.to)! * laneStep
        return `M ${gutter} ${y1} H ${x} V ${y2} H ${gutter - 1} m -5 -4 l 5 4 l -5 4`
      })

    const inColumns = () => {
      const cols = [...el.querySelectorAll<HTMLElement>('.tp-dia-col')]
      const rects = cols.map((c) => [...c.querySelectorAll<HTMLElement>('.tp-dia-box')].map((b) => ({ top: b.offsetTop, bottom: b.offsetTop + b.offsetHeight })))
      const at = (e: Element) => cols.findIndex((c) => c.contains(e))
      const arrows = found().map((f) => ({ ...f, source: at(f.port), target: at(f.box) }))
      // gap g is the one right of column g; the arrows into one box share a lane in it
      const inGap = gaps.map((g) => [...g].sort((p, q) => lanes.get(p)! - lanes.get(q)!))
      const laneX = (g: number, to: string) => Math.round(cols[g].offsetLeft + cols[g].offsetWidth + gap / 2 + ((inGap[g].length - 1) / 2 - inGap[g].indexOf(to)) * step)
      const taken = new Map<number, string>()
      return arrows.map(({ a, port, box, y1, y2, source, target }) => {
        const start = port.closest<HTMLElement>('.tp-dia-box')!.offsetLeft
        const end = box.offsetLeft + box.offsetWidth
        const x = laneX(source - 1, a.to)
        let way = `M ${start} ${y1} H ${x}`
        if (source - target > 1) {
          // a line at the height of another arrowhead, or of a line another arrow starts on, would read as going there
          const others = [...taken, ...arrows.flatMap((f) => [[f.y2, f.a.to], ...(f.port === port ? [] : [[f.y1, f.a.to]])] as [number, string][])].filter(([, to]) => to !== a.to).map(([y]) => y)
          const y = Math.round(passHeight(y1, y2, rects.slice(target + 1, source).flat(), others))
          taken.set(y, a.to)
          way += ` V ${y} H ${laneX(target, a.to)}`
        }
        return `${way} V ${y2} H ${end + 1} m 5 -4 l -5 4 l 5 4`
      })
    }

    const draw = () => {
      const room = figure.current!.clientWidth
      const fits = !!levels && room >= levels.length * MIN_BOX + (levels.length - 1) * gap
      if (fits !== wide) return setWide(fits)
      const next = spread ? inColumns() : inOneColumn()
      setPaths((was) => (was.join() === next.join() ? was : next))
    }
    draw()
    const seen = new ResizeObserver(draw)
    for (const e of [figure.current!, el, ...boxEls()]) seen.observe(e)
    return () => seen.disconnect()
  })

  const numbered = boxes.some((b) => b.order)
  const drawBox = (b: DiagramBox) => (
    <div key={b.id} className="tp-dia-box" data-box={b.id} data-lit={lit?.box === b.id || undefined}>
      <div className="tp-dia-head" data-head={b.id}>
        {b.order && <span className="tp-dia-order" title={`filled ${ordinal(b.order)}`}>{b.order}</span>}
        <b className="mono" lang={langOf(b.title)}>{b.title}</b>
      </div>
      {b.about && <p className="mk-muted"><Words text={b.about} /></p>}
      {!!b.rows?.length && <ul>{b.rows.map((r, i) => <li key={i} className="mono" lang={langOf(r)} data-lit={(lit?.box === b.id && lit.column?.toLowerCase() === r.split(' ')[0].toLowerCase()) || undefined}>{r}</li>)}</ul>}
      {diagram.arrows.map((a, i) => a.from === b.id && (
        <div key={i} className="tp-dia-port" data-port={i}>{a.to === b.id ? '↻ itself' : <>→ <span className="mono">{title.get(a.to)}</span></>}{a.label && <span className="mk-muted" lang={langOf(a.label)}> {a.label}</span>}</div>
      ))}
    </div>
  )

  return (
    <figure className="tp-diagram" data-testid="diagram" data-layout={spread ? 'columns' : 'stack'} ref={figure}>
      <div className="tp-dia" ref={canvas} style={spread ? { columnGap: gap, paddingBottom: 6 * lanes.size + 6 } : { paddingLeft: gutter }} aria-hidden="true">
        <svg className="tp-dia-lines" width={spread ? '100%' : gutter} height="100%">{paths.map((d, i) => <path key={i} d={d} />)}</svg>
        {columns.map((c, i) => <div key={i} className="tp-dia-col">{c.map(drawBox)}</div>)}
      </div>
      <ul className="sr-only" aria-label={`${label}: the tables and what they refer to`}>{diagramWords(diagram).map((s, i) => <li key={i}>{s}</li>)}</ul>
      <figcaption className="mk-muted">An arrow goes from the table that refers to the one it refers to.{numbered && ' The number is the order the tables are filled in.'}</figcaption>
    </figure>
  )
}
