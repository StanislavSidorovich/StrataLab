// The section list's width and the drag handle on its right edge. Pure rules are in src/core/practiceNavWidth.ts.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { NAV_DEFAULT, NAV_KEY, NAV_MIN, clampNavWidth, keyNavWidth, maxNavWidth, parseNavWidth } from '../core/practiceNavWidth'
import { zoomOf } from './useTextZoom'

function readSaved(): number | null {
  try {
    return parseNavWidth(localStorage.getItem(NAV_KEY))
  } catch {
    return null
  }
}

/** The list with its handle. `reserved`: pixels the Tables panel takes beside the text. `fallback`: its width until the learner drags it. Hidden under 768 px. */
export function PracticeNav({ reserved, fallback = NAV_DEFAULT, children }: { reserved: number; fallback?: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [saved, setSaved] = useState<number | null>(readSaved)
  const [row, setRow] = useState(0)

  useLayoutEffect(() => {
    const parent = box.current?.parentElement
    if (!parent) return
    // in the page's own pixels: it may be zoomed under Aa
    const measure = () => setRow(parent.getBoundingClientRect().width / zoomOf(parent))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])

  const room = row ? Math.max(1, row - reserved) : 0
  // a narrow window pulls the list in; the saved width stays, so a wider one gives it back
  const width = clampNavWidth(saved ?? fallback, room)

  const save = (w: number | null) => {
    setSaved(w)
    try {
      if (w === null) localStorage.removeItem(NAV_KEY)
      else localStorage.setItem(NAV_KEY, String(w))
    } catch {
      /* no storage: the width holds until the page closes */
    }
  }

  const start = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const x0 = e.clientX
    const z = zoomOf(e.currentTarget)
    const move = (ev: PointerEvent) => save(clampNavWidth(width + (ev.clientX - x0) / z, room))
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const key = (e: KeyboardEvent<HTMLElement>) => {
    const next = keyNavWidth(e.key, width, room)
    if (next === null) return
    e.preventDefault()
    save(next)
  }

  return (
    <div ref={box} className="hidden md:flex relative shrink-0" style={{ width }}>
      <nav aria-label="Sections" className="flex flex-col w-full min-w-0 overflow-y-auto p-2" style={{ background: 'var(--panel)', borderRight: '1px solid var(--line)' }}>
        {children}
      </nav>
      <div
        className="absolute top-0 right-0 h-full w-1.5 -mr-[3px] z-30 cursor-col-resize touch-none outline-none hover:bg-[var(--accent)] focus-visible:bg-[var(--accent)]"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the section list"
        aria-valuemin={NAV_MIN}
        aria-valuemax={maxNavWidth(room)}
        aria-valuenow={width}
        tabIndex={0}
        title="Drag to resize; ← → keys; double-click to reset"
        data-testid="practice-nav-handle"
        onPointerDown={start}
        onKeyDown={key}
        onDoubleClick={() => save(null)}
      />
    </div>
  )
}
