// The size of a lesson slide in board mode (the projector): CSS zoom on `.lesson-inner`. 1.4 was set on a 1366x768 screen at 100%.
// Windows scaling (125%, 150%) makes the same screen 1093x614 or 911x512 CSS px, and 1.4 on top of it pushed the options, the vote
// count and Download scores below the window. So the zoom shrinks with the window: the slide keeps the size it has at 1366x768 / 100%
// on the wall, and lays out the same at any scaling. Never above 1.4 (a big screen is left as it was), never below 0.9 (text stays
// readable), and phone widths keep 1.4 (board mode is for the projector; the phone layout is not touched).

export const BOARD_ZOOM = 1.4
export const BOARD_MIN_ZOOM = 0.9
/** the screen the board size was made on */
export const BOARD_SCREEN = { width: 1366, height: 768 } as const
/** at or under this width the page uses its phone layout (lesson.css @media max-width 760px) */
export const PHONE_MAX_WIDTH = 760

/** The board zoom for a window of w x h CSS px. Non-finite or non-positive sizes give the plain 1.4. */
export function boardZoom(w: number, h: number): number {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || w <= PHONE_MAX_WIDTH) return BOARD_ZOOM
  const fit = Math.min(1, w / BOARD_SCREEN.width, h / BOARD_SCREEN.height)
  return Math.max(BOARD_MIN_ZOOM, Math.round(BOARD_ZOOM * fit * 100) / 100)
}
