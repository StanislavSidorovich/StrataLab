// A `diagram` block (src/core/diagram.ts): boxes in one column, each with a line per thing it refers to, and the arrows drawn in
// the margin on the left from that line to the head of the box. The boxes are ordinary text; only the lines are measured.
import { useLayoutEffect, useRef, useState } from 'react'
import { arrowLanes, diagramWords, orderedBoxes, ordinal } from '../../core/diagram'
import { langOf } from '../../core/projectTranslation'
import type { Diagram } from '../../data/triggerProject/types'
import { Words } from './Words'

export function DiagramView({ diagram, label }: { diagram: Diagram; label: string }) {
  const boxes = orderedBoxes(diagram.boxes)
  const lanes = arrowLanes(diagram)
  const step = Math.min(14, 84 / Math.max(1, lanes.size))
  const gutter = Math.ceil(lanes.size * step) + 14
  const title = new Map(boxes.map((b) => [b.id, b.title]))
  const canvas = useRef<HTMLDivElement>(null)
  const [paths, setPaths] = useState<string[]>([])

  useLayoutEffect(() => {
    const el = canvas.current!
    const draw = () => {
      // offsets, not getBoundingClientRect: Lab zooms the page, and the lines are drawn in unzoomed units
      const mid = (e: HTMLElement) => Math.round(e.offsetTop + e.offsetHeight / 2)
      const next = diagram.arrows.flatMap((a, i) => {
        const port = el.querySelector<HTMLElement>(`[data-port="${i}"]`)
        const target = el.querySelector<HTMLElement>(`[data-head="${boxes.findIndex((b) => b.id === a.to)}"]`)
        if (a.from === a.to || !port || !target) return []
        const x = gutter - 8 - lanes.get(a.to)! * step
        const [y1, y2] = [mid(port), mid(target)]
        return [`M ${gutter} ${y1} H ${x} V ${y2} H ${gutter - 1} m -5 -4 l 5 4 l -5 4`]
      })
      setPaths((was) => (was.join() === next.join() ? was : next))
    }
    draw()
    const seen = new ResizeObserver(draw)
    seen.observe(el)
    return () => seen.disconnect()
  })

  const numbered = boxes.some((b) => b.order)
  return (
    <figure className="tp-diagram" data-testid="diagram">
      <div className="tp-dia" ref={canvas} style={{ paddingLeft: gutter }} aria-hidden="true">
        <svg className="tp-dia-lines" width={gutter} height="100%">{paths.map((d, i) => <path key={i} d={d} />)}</svg>
        {boxes.map((b, n) => (
          <div key={b.id} className="tp-dia-box" data-box={b.id}>
            <div className="tp-dia-head" data-head={n}>
              {b.order && <span className="tp-dia-order" title={`filled ${ordinal(b.order)}`}>{b.order}</span>}
              <b className="mono" lang={langOf(b.title)}>{b.title}</b>
            </div>
            {b.about && <p className="mk-muted"><Words text={b.about} /></p>}
            {!!b.rows?.length && <ul>{b.rows.map((r, i) => <li key={i} className="mono" lang={langOf(r)}>{r}</li>)}</ul>}
            {diagram.arrows.map((a, i) => a.from === b.id && (
              <div key={i} className="tp-dia-port" data-port={i}>{a.to === b.id ? '↻ itself' : <>→ <span className="mono">{title.get(a.to)}</span></>}{a.label && <span className="mk-muted" lang={langOf(a.label)}> {a.label}</span>}</div>
            ))}
          </div>
        ))}
      </div>
      <ul className="sr-only" aria-label={`${label}: the tables and what they refer to`}>{diagramWords(diagram).map((s, i) => <li key={i}>{s}</li>)}</ul>
      <figcaption className="mk-muted">An arrow goes from the table that refers to the one it refers to.{numbered && ' The number is the order the tables are filled in.'}</figcaption>
    </figure>
  )
}
