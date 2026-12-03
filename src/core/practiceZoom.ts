// "Text size" under Aa: the size of the whole workbench (header, menus, tabs, buttons, dialogs, panels, editor, grid, practice pages),
// as one CSS zoom on the app's root (App.tsx). 120% when nothing is chosen; 140% and 160% for a projector or a far screen.
// The lesson slide is left out (its own zoom; App.tsx sets the root to 100% there). Kept in this browser only.

export const ZOOM_STEPS = [1, 1.05, 1.1, 1.2, 1.4, 1.6] as const

/** the size for a browser that never chose one: 100-110% read as too small on a laptop (owner, 2026-12-03) */
export const DEFAULT_ZOOM = 1.2

export const ZOOM_KEY = 'stratalab.practiceZoom'

/** A stored value back to one of the steps, or null when nothing (or nothing sensible) is stored. */
export function savedZoom(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return ZOOM_STEPS.find((z) => z === n) ?? null
}

/** The size to show: the stored step, else the default (120%). */
export function parseZoom(raw: string | null): number {
  return savedZoom(raw) ?? DEFAULT_ZOOM
}

/** Clamp a size read back from CSS (or anything else) to a sensible zoom; outside 1..2 is 1. */
export function sensibleZoom(n: number): number {
  return Number.isFinite(n) && n >= 1 && n <= 2 ? n : 1
}

/** the narrowest page each layout was made for: the phone layout (under 768 px) and the desktop one (sidebar, editor, panel) */
export const MIN_PAGE_NARROW = 375
export const MIN_PAGE_WIDE = 768

/**
 * The zoom actually used in a window `viewport` px wide: the chosen one, lowered (never under 100%) so the page keeps at least the width
 * its layout was made for. Without it a phone at 120% loses the header's last buttons, Aa among them, and a 1000 px window at 160%
 * squeezes the desktop layout into 625 px. 1366 px at 160% (854 px) is left alone.
 */
export function fitZoom(chosen: number, viewport: number): number {
  if (!(viewport > 0)) return chosen
  const min = viewport >= MIN_PAGE_WIDE ? MIN_PAGE_WIDE : MIN_PAGE_NARROW
  return Math.max(1, Math.min(chosen, Math.floor((viewport / min) * 100) / 100))
}

export const zoomLabel = (z: number) => `${Math.round(z * 100)}%`
