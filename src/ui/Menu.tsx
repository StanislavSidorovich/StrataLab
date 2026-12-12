// A small drop-down of actions: under a ⋯ button, or where the user right-clicked (a context menu).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { zoomOf } from './useTextZoom'

/** An action (with a line of explanation under it, a fainter note under that, or a tick), a line between groups, or a small heading. */
export type MenuItem = [label: string, run: () => void, opts?: { disabled?: boolean; keys?: string; hint?: string; note?: string; checked?: boolean }] | 'separator' | { heading: string }

/**
 * With `danger`, the last item is set apart in red. With `at`, the menu opens at that point of
 * the window (kept inside it); else under its parent, which is `position: relative`, lined up
 * with its right edge (or its left one, with `align="left"`). `at` is in window pixels (clientX/Y); under the workbench's zoom
 * (Aa, App.tsx) the menu's own pixels are larger, so the point and the window are divided by the zoom it is drawn at.
 */
export function Menu({ items, close, danger = false, at, label, align = 'right', focusFirst = false, scroll = false }: { items: MenuItem[]; close: () => void; danger?: boolean; at?: { x: number; y: number }; label?: string; align?: 'left' | 'right'; /** the first item takes the focus when it opens (a menu opened from the keyboard) */ focusFirst?: boolean; /** a menu taller than the window scrolls inside itself */ scroll?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(at)
  const [shift, setShift] = useState({ dx: 0, dy: 0 })
  useEffect(() => {
    const onDown = (e: Event) => {
      const target = e.target as Node
      if (ref.current?.contains(target)) return
      // The ⋯ button that opened it toggles it: closing here would let its click open the menu again.
      if (!at && ref.current?.parentElement?.contains(target)) return
      close()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', close)
    }
  }, [close])
  useEffect(() => {
    if (focusFirst) ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()
  }, [focusFirst])
  useLayoutEffect(() => {
    if (!ref.current) return
    if (!at) {
      // Under a button: slide it back inside the window if the parent's edge puts it partly outside.
      const el = ref.current
      el.style.transform = ''
      const z = zoomOf(el)
      const r = el.getBoundingClientRect()
      const dx = r.left < 4 ? 4 - r.left : r.right > innerWidth - 4 ? Math.max(4 - r.left, innerWidth - 4 - r.right) : 0
      const dy = r.bottom > innerHeight - 4 ? Math.min(0, Math.max(4 - r.top, innerHeight - 4 - r.bottom)) : 0
      setShift({ dx: dx / z, dy: dy / z })
      return
    }
    const z = zoomOf(ref.current)
    const { width, height } = ref.current.getBoundingClientRect()
    setPos({ x: Math.max(4, Math.min(at.x, innerWidth - width - 4)) / z, y: Math.max(4, Math.min(at.y, innerHeight - height - 4)) / z })
  }, [at, items])
  /** Arrow keys, Home and End move between the items (Esc is handled above). */
  const arrows = (e: React.KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])]
    if (!all.length) return
    e.preventDefault()
    const now = all.indexOf(document.activeElement as HTMLElement)
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : e.key === 'ArrowDown' ? (now + 1) % all.length : (now <= 0 ? all.length : now) - 1
    all[to].focus()
  }
  const last = items.length - 1
  const wide = items.some((i) => typeof i !== 'string' && !('heading' in i) && i[2]?.hint)
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={`${at ? 'fixed' : align === 'left' ? 'absolute left-0 top-9' : 'absolute right-0 top-7'} z-50 rounded-lg py-1 shadow-lg ${scroll ? 'overflow-y-auto max-h-[calc((100vh_-_4.5rem)_/_var(--root-zoom,1))] ' : ''}${wide ? 'w-80 max-w-[calc(100vw_/_var(--root-zoom,1)_-_1.5rem)]' : 'min-w-56'}`}
      style={{ background: 'var(--panel)', border: '1px solid var(--line)', fontSize: 13, fontWeight: 400, letterSpacing: 0, color: 'var(--text)', ...(pos ? { left: pos.x, top: pos.y } : shift.dx || shift.dy ? { transform: `translate(${shift.dx}px, ${shift.dy}px)` } : {}) }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={arrows}
    >
      {items.map((item, i) =>
        item === 'separator' ? (
          <div key={i} className="my-1" style={{ borderTop: '1px solid var(--line)' }} />
        ) : 'heading' in item ? (
          <div key={i} className="px-3 pt-1.5 pb-0.5 font-semibold" style={{ color: 'var(--muted)', fontSize: 11, letterSpacing: 0.4 }}>
            {item.heading}
          </div>
        ) : (
          <button
            key={item[0]}
            role="menuitem"
            disabled={item[2]?.disabled}
            className="flex w-full items-start gap-4 text-left px-3 py-1.5 hover:bg-[var(--panel-2)] disabled:opacity-40 disabled:hover:bg-transparent"
            style={danger && i === last ? { color: 'var(--danger)', borderTop: '1px solid var(--line)' } : undefined}
            onClick={() => {
              close()
              item[1]()
            }}
          >
            <span className="flex-1">
              <span style={item[2]?.checked ? { fontWeight: 600 } : undefined}>{item[0]}</span>
              {item[2]?.hint && (
                <span className="block" style={{ color: 'var(--muted)', fontSize: 11.5, lineHeight: 1.35 }}>
                  {item[2].hint}
                </span>
              )}
              {item[2]?.note && (
                <span className="block mt-0.5" style={{ color: 'var(--muted)', opacity: 0.8, fontSize: 11, lineHeight: 1.35 }}>
                  {item[2].note}
                </span>
              )}
            </span>
            {item[2]?.checked && <Check size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />}
            {item[2]?.keys && (
              <span style={{ color: 'var(--muted)', fontSize: 11 }}>{item[2].keys}</span>
            )}
          </button>
        ),
      )}
    </div>
  )
}

/** Opens a context menu on a long press too: iPhones and iPads send no contextmenu event. */
export function useLongPress(open: (at: { x: number; y: number }) => void) {
  const timer = useRef<number | null>(null)
  const start = useRef({ x: 0, y: 0 })
  const fired = useRef(false)
  const cancel = () => {
    if (timer.current != null) clearTimeout(timer.current)
    timer.current = null
  }
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') return
      const at = (start.current = { x: e.clientX, y: e.clientY })
      cancel()
      fired.current = false
      timer.current = window.setTimeout(() => {
        fired.current = true
        open(at)
      }, 550)
    },
    // Lifting the finger after the menu opened must not click (and so close it, or pick the item under it).
    onTouchEnd: (e: React.TouchEvent) => {
      if (fired.current) e.preventDefault()
      fired.current = false
    },
    onPointerUp: cancel,
    // A finger never stays quite still; scrolling the tab strip cancels.
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerCancel: cancel,
  }
}
