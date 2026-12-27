// "Data": what a step works on, from anywhere on the page. A panel on the right (on a wide window the page makes room for it), a
// sheet from below on a phone. Tabs: the data, the rule, the recipes.
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { PanelRight, X } from 'lucide-react'
import { PANEL_MAX, PANEL_MIN, useDataPanel, type PanelTab } from './panelStore'

const TABS: [PanelTab, string][] = [['data', 'Data'], ['rule', 'Rule'], ['recipes', 'Recipes']]

export function DataButton({ where }: { where: 'header' | 'map' }) {
  const open = useDataPanel((s) => s.open)
  const set = useDataPanel((s) => s.set)
  return (
    <button type="button" className={`mk-btn tp-data-btn tp-data-${where}`} aria-pressed={open} data-testid={`data-${where}`} title="The data and the rule of this step, beside the page. Esc closes it."
      onClick={(e) => e.detail < 2 && set({ open: !open })}>
      <PanelRight size={15} aria-hidden="true" /> Data
    </button>
  )
}

export function DataPanel({ data, rule, recipes }: { data: ReactNode; rule: ReactNode; recipes: ReactNode }) {
  const { open, tab, width, set } = useDataPanel()
  const panel = useRef<HTMLElement>(null)
  const body = { data, rule, recipes }

  useEffect(() => {
    panel.current?.closest<HTMLElement>('.tp-root')?.style.setProperty('--tp-panel-w', `${width}px`)
  }, [width, open])
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => {
      // Esc in the editor is how the keyboard leaves it
      if (e.key !== 'Escape' || e.defaultPrevented || (e.target instanceof Element && e.target.closest('.cm-editor'))) return
      set({ open: false })
      // the header and the map each have one: the one that is shown takes the focus back
      ;[...document.querySelectorAll<HTMLElement>('.tp-data-btn')].find((b) => b.getClientRects().length)?.focus({ preventScroll: true })
    }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [open, set])

  if (!open) return null
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const grip = e.currentTarget
    const right = panel.current!.getBoundingClientRect().right
    const scale = panel.current!.getBoundingClientRect().width / panel.current!.offsetWidth || 1
    grip.setPointerCapture(e.pointerId)
    const move = (m: globalThis.PointerEvent) => set({ width: (right - m.clientX) / scale })
    const done = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', done)
      grip.removeEventListener('pointercancel', done)
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', done)
    grip.addEventListener('pointercancel', done)
  }
  return (
    <aside className="tp-panel" ref={panel} aria-label="Data of this step" data-testid="data-panel">
      <div className="tp-grip" role="separator" aria-orientation="vertical" aria-label="Width of the panel" aria-valuenow={width} aria-valuemin={PANEL_MIN} aria-valuemax={PANEL_MAX} tabIndex={0}
        onPointerDown={drag} onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          set({ width: width + (e.key === 'ArrowLeft' ? 40 : -40) })
        }} />
      <div className="tp-panel-head">
        <div role="tablist" aria-label="In the panel">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} data-testid={`panel-tab-${id}`} onClick={() => set({ tab: id })}>{label}</button>
          ))}
        </div>
        <button type="button" className="mk-btn mk-close" onClick={() => set({ open: false })} aria-label="Close the panel" title="Close (Esc)"><X size={16} /></button>
      </div>
      <div className="tp-panel-body" role="tabpanel">{body[tab]}</div>
    </aside>
  )
}
