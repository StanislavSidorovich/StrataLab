// While something is dragged, the page scrolls when the pointer comes near the top or bottom edge of the window: a blank that is
// off screen can then be reached. An edge counts only after the pointer has been away from it, so a tile taken from a bar at the
// bottom does not set the page moving before it has gone anywhere.
import { useCallback, useEffect, useRef, type DragEvent as ReactDragEvent } from 'react'
import { edgeStep } from '../../core/dragScroll'

export function useDragScroll() {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  return useCallback((start: ReactDragEvent) => {
    stop.current?.()
    const source = start.currentTarget
    const page = source.closest<HTMLElement>('.tp-root')
    if (!page) return
    let y = start.clientY
    let armed = { top: false, bottom: false }
    let inner = { top: false, bottom: false }
    // on a wide screen the code scrolls in a box of its own
    const code = page.querySelector<HTMLElement>('.tp-codecard .tp-desk-main')
    let frame = 0
    const over = (e: DragEvent) => void (y = e.clientY)
    const tick = () => {
      const box = page.getBoundingClientRect()
      const step = edgeStep(y - box.top, box.height, armed)
      armed = step.armed
      let by = step.by
      if (code && code.scrollHeight > code.clientHeight) {
        const at = code.getBoundingClientRect()
        const near = edgeStep(y - at.top, at.height, inner)
        inner = near.armed
        // the box first; the page only when the box is at its end
        if (near.by && (near.by < 0 ? code.scrollTop > 0 : code.scrollTop + code.clientHeight < code.scrollHeight - 1)) {
          code.scrollTop += near.by
          by = 0
        }
      }
      if (by) page.scrollTop += by
      frame = requestAnimationFrame(tick)
    }
    const end = () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('dragover', over)
      document.removeEventListener('drop', end)
      source.removeEventListener('dragend', end)
      stop.current = null
    }
    document.addEventListener('dragover', over)
    document.addEventListener('drop', end)
    source.addEventListener('dragend', end)
    stop.current = end
    frame = requestAnimationFrame(tick)
  }, [])
}
