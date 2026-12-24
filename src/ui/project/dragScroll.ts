// While something is dragged, the page scrolls when the pointer comes near the top or bottom edge of the window: a blank that is
// off screen can then be reached. An edge counts only after the pointer has been away from it, so a tile taken from a bar at the
// bottom does not set the page moving before it has gone anywhere. Over a blank nothing moves: it would slide from under the tile.
// Near an edge the browser scrolls a box by itself too, so while the pointer rests on a blank both places are put back every frame;
// without that the blank slips away by a few pixels, and this code, no longer seeing it, scrolls on. A turn of the wheel is the
// student scrolling, so it is left alone.
import { useCallback, useEffect, useRef, type DragEvent as ReactDragEvent } from 'react'
import { edgeStep } from '../../core/dragScroll'

/** How far a resting hand may tremble, in px. */
const STILL = 3
/** How long after a turn of the wheel nothing is put back, in ms: a smooth scroll takes a few frames. */
const WHEEL = 400

export function useDragScroll() {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  return useCallback((start: ReactDragEvent) => {
    stop.current?.()
    const source = start.currentTarget
    const page = source.closest<HTMLElement>('.tp-root')
    if (!page) return
    let x = start.clientX
    let y = start.clientY
    let armed = { top: false, bottom: false }
    let inner = { top: false, bottom: false }
    // on a wide screen the code scrolls in a box of its own
    const code = page.querySelector<HTMLElement>('.tp-codecard .tp-desk-main')
    let frame = 0
    let wheeled = -WHEEL
    // the pointer resting on a blank: where it is, and where the page and the code box stood when it got there
    let rest: { x: number; y: number; page: number; code: number } | null = null
    // dragenter too: on a new element it can arrive before (or, driven by a tool, without) a dragover
    const over = (e: DragEvent) => {
      x = e.clientX
      y = e.clientY
    }
    const wheel = () => {
      wheeled = performance.now()
      rest = null
    }
    const tick = () => {
      if (rest && Math.abs(x - rest.x) <= STILL && Math.abs(y - rest.y) <= STILL) {
        if (page.scrollTop !== rest.page) page.scrollTop = rest.page
        if (code && code.scrollTop !== rest.code) code.scrollTop = rest.code
        frame = requestAnimationFrame(tick)
        return
      }
      rest = null
      const box = page.getBoundingClientRect()
      const step = edgeStep(y - box.top, box.height, armed)
      armed = step.armed
      let by = step.by
      // asked every frame, not on dragover: what lies under a still pointer changes as soon as something scrolls
      const under = document.elementFromPoint(x, y)?.closest('[data-blank]')
      const held = !!under && under !== source
      if (held && performance.now() - wheeled > WHEEL) rest = { x, y, page: page.scrollTop, code: code?.scrollTop ?? 0 }
      if (code && code.scrollHeight > code.clientHeight) {
        const at = code.getBoundingClientRect()
        const near = edgeStep(y - at.top, at.height, inner)
        inner = near.armed
        // the page only to bring the box into sight: once it is there, every blank is reached by scrolling the box
        const cover = Math.max(box.top, ...['.tp-map', '.tp-code-head'].map((q) => page.querySelector(q)?.getBoundingClientRect().bottom ?? 0))
        if (by > 0 ? at.bottom <= box.bottom : at.top >= cover - 1) by = 0
        // the box first; the page only when the box is at its end
        if (!held && near.by && (near.by < 0 ? code.scrollTop > 0 : code.scrollTop + code.clientHeight < code.scrollHeight - 1)) {
          code.scrollTop += near.by
          by = 0
        }
      }
      if (by && !held) page.scrollTop += by
      frame = requestAnimationFrame(tick)
    }
    const end = () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('dragover', over)
      document.removeEventListener('dragenter', over)
      document.removeEventListener('wheel', wheel)
      document.removeEventListener('drop', end)
      source.removeEventListener('dragend', end)
      stop.current = null
    }
    document.addEventListener('dragover', over)
    document.addEventListener('dragenter', over)
    document.addEventListener('wheel', wheel, { passive: true })
    document.addEventListener('drop', end)
    source.addEventListener('dragend', end)
    stop.current = end
    frame = requestAnimationFrame(tick)
  }, [])
}
