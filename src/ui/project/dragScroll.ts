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
    let frame = 0
    const over = (e: DragEvent) => void (y = e.clientY)
    const tick = () => {
      const box = page.getBoundingClientRect()
      const step = edgeStep(y - box.top, box.height, armed)
      armed = step.armed
      if (step.by) page.scrollTop += step.by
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
