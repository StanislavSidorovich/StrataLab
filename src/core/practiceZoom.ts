// "Text size" under Aa: a few steps over 100%, for a comfortable read; 140% and 160% for a projector or a far screen.
// Reaches the practice pages, the left panel, the editor, the result grid and the AI helper (not the header, menus or the lesson).
// Kept in this browser only; both books (SQL and Python) share the choice.

export const ZOOM_STEPS = [1, 1.05, 1.1, 1.2, 1.4, 1.6] as const

export const ZOOM_KEY = 'stratalab.practiceZoom'

/** A stored value back to one of the steps; anything else is 100%. */
export function parseZoom(raw: string | null): number {
  const n = Number(raw)
  return ZOOM_STEPS.find((z) => z === n) ?? 1
}

export const zoomLabel = (z: number) => `${Math.round(z * 100)}%`
