// How far a page scrolls, per frame, while something is dragged near the top or bottom edge of the window. Pure.

/** The height of a zone at an edge, and the most a frame moves. */
export const EDGE = 90
export const EDGE_SPEED = 16

export interface Armed {
  top: boolean
  bottom: boolean
}

/** `y` is the pointer below the top of the scrolled page, `height` the page's. An edge is armed once the pointer has been outside its zone: only then does it scroll. */
export function edgeStep(y: number, height: number, armed: Armed): { by: number; armed: Armed } {
  const top = EDGE - y
  const bottom = y - (height - EDGE)
  const next = { top: armed.top || top <= 0, bottom: armed.bottom || bottom <= 0 }
  const speed = (into: number) => Math.ceil((Math.min(into, EDGE) / EDGE) * EDGE_SPEED)
  if (top > 0 && next.top) return { by: -speed(top), armed: next }
  if (bottom > 0 && next.bottom) return { by: speed(bottom), armed: next }
  return { by: 0, armed: next }
}
