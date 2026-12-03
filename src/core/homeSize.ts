// Text size of the homework screens. The base is 20% larger than the first version; Lab's own "Aa" size (which already zooms the whole
// workbench, 120% by default since v0.85.0) counts only above that base, not on top of it; the three buttons in the homework header
// (A, A+, A++) multiply the result. The step is kept in this browser (`lab.home.size`); without storage it
// works for the page's life. Pure.

/** the base: the first version looked small, so every homework screen starts 20% larger */
export const BASE_ZOOM = 1.2

export const SIZE_KEY = 'lab.home.size'

/** the three steps of the header buttons, as a share of the base */
export const SIZE_STEPS = [
  { label: 'A', title: 'Text size: normal', zoom: 1 },
  { label: 'A+', title: 'Text size: 120%', zoom: 1.2 },
  { label: 'A++', title: 'Text size: 140%', zoom: 1.4 },
] as const

/** A stored value back to a step index; anything else is the first step. */
export function parseSize(raw: string | null): number {
  const i = Number(raw)
  return Number.isInteger(i) && i >= 0 && i < SIZE_STEPS.length ? i : 0
}

/**
 * The zoom the page is seen at: the larger of the base and Lab's Aa size, times the chosen step (Aa is read as 1 when it is not a
 * sensible number). The base and Aa do not multiply: both answer "the text is small", so Aa 120% gives 120% here, not 144%.
 */
export function totalZoom(step: number, aa: number): number {
  const s = SIZE_STEPS[Math.max(0, Math.min(step, SIZE_STEPS.length - 1))].zoom
  return Math.round(Math.max(BASE_ZOOM, sensibleAa(aa)) * s * 1000) / 1000
}

/** The zoom the page sets on itself, inside the workbench's root that is already zoomed by Aa: total / Aa. */
export function pageZoom(step: number, aa: number): number {
  return Math.round((totalZoom(step, aa) / sensibleAa(aa)) * 10000) / 10000
}

const sensibleAa = (aa: number) => (Number.isFinite(aa) && aa >= 1 && aa <= 2 ? aa : 1)

/**
 * How wide the page is in the units it is laid out in (the screen divided by the zoom), as a size class. The layout rules of the page
 * (tables beside the question, smaller cards) follow it, not the screen: at 140% on a laptop the page is as narrow as a tablet.
 * 'l' > 1000, 'm' 701..1000, 's' <= 700 (the breakpoints the page always had).
 */
export function widthClass(screenPx: number, zoom: number): 's' | 'm' | 'l' {
  const w = screenPx / (zoom > 0 ? zoom : 1)
  return w <= 700 ? 's' : w <= 1000 ? 'm' : 'l'
}
