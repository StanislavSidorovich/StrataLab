// The size chosen under Aa ("Text size", the CSS variable --practice-zoom on <html>) as a number: App.tsx zooms the workbench's root
// by it, and code that turns pointer or window coordinates into layout pixels divides by it. Appearance.tsx fires TEXT_ZOOM_EVENT on a
// change. Before Appearance has set the variable (the first render) the stored choice, else the default, is read.
import { useEffect, useState } from 'react'
import { fitZoom, parseZoom, sensibleZoom, ZOOM_KEY } from '../core/practiceZoom'

export const TEXT_ZOOM_EVENT = 'stratalab-text-zoom'

function readZoom(): number {
  const css = getComputedStyle(document.documentElement).getPropertyValue('--practice-zoom').trim()
  if (css) return sensibleZoom(parseFloat(css))
  try {
    return parseZoom(localStorage.getItem(ZOOM_KEY))
  } catch {
    return parseZoom(null)
  }
}

export function useTextZoom(): number {
  const [z, setZ] = useState(readZoom)
  useEffect(() => {
    const on = () => setZ(readZoom())
    on()
    window.addEventListener(TEXT_ZOOM_EVENT, on)
    return () => window.removeEventListener(TEXT_ZOOM_EVENT, on)
  }, [])
  return z
}

/** The window's width in px, kept current. */
export function useViewportWidth(): number {
  const [w, setW] = useState(() => window.innerWidth)
  useEffect(() => {
    const f = () => setW(window.innerWidth)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return w
}

/** The zoom the workbench is drawn at outside a lesson: the chosen size, lowered in a narrow window (fitZoom). */
export function useFittedZoom(): number {
  return fitZoom(useTextZoom(), useViewportWidth())
}

/** The zoom an element is drawn at (CSS `zoom` of it and its ancestors), to turn clientX/Y and window sizes into its layout pixels. */
export function zoomOf(el: Element | null | undefined): number {
  const z = (el as (Element & { currentCSSZoom?: number }) | null | undefined)?.currentCSSZoom
  return typeof z === 'number' && z > 0 ? z : 1
}
