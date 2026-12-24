// "Text size" under Aa: the size of the whole workbench (header, menus, tabs, buttons, dialogs, panels, editor, grid, practice pages),
// as one CSS zoom on the app's root (App.tsx). 100% (real 1.2) when nothing is chosen; up to 200% for a projector.
// The lesson slide is left out (its own zoom; App.tsx sets the root to 100% there). Kept in this browser only.

// Since v0.107.0 the labels are relative to the old 120%: "100%" is the size that used to be called 120% (owner, 2026-12-09, for a projector).
// The CSS zoom stays the real number, label x 1.2; the label is only what the button says.
export const ZOOM_STEPS = [1, 1.08, 1.2, 1.32, 1.5, 1.68, 1.92, 2.16, 2.4] as const

/** the size for a browser that never chose one: the real 1.2, labelled 100% */
export const DEFAULT_ZOOM = 1.2

/** on a practice page (long text to read) a browser that never chose one gets 125% */
export const PRACTICE_ZOOM = 1.5

export const defaultZoom = (practice: boolean) => (practice ? PRACTICE_ZOOM : DEFAULT_ZOOM)

/** v2 key: the real zoom of one of ZOOM_STEPS. The old key (labels were the real zoom: 1, 1.05 ... 1.6) is moved over once. */
export const ZOOM_KEY = 'stratalab.practiceZoom.v2'
export const OLD_ZOOM_KEY = 'stratalab.practiceZoom'

/** A stored value back to one of the steps, or null when nothing (or nothing sensible) is stored. */
export function savedZoom(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return ZOOM_STEPS.find((z) => z === n) ?? null
}

/** An old-format value (the real zoom 1 ... 1.6) to the nearest new step, so nobody's text jumps; null for nothing sensible. */
export function migrateOldZoom(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1 || n > 2) return null
  // the two smaller steps came later: an old value never lands on them
  return ZOOM_STEPS.filter((z) => z >= DEFAULT_ZOOM).reduce<number>((best, z) => (Math.abs(z - n) < Math.abs(best - n) ? z : best), DEFAULT_ZOOM)
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** The chosen step from storage (moving an old-format value over once), null when none; throws when storage is unavailable. */
export function loadZoom(store: Store): number | null {
  const v2 = store.getItem(ZOOM_KEY)
  if (v2 !== null) return savedZoom(v2)
  const old = store.getItem(OLD_ZOOM_KEY)
  if (old === null) return null
  const moved = migrateOldZoom(old)
  try {
    if (moved !== null) store.setItem(ZOOM_KEY, String(moved))
    store.removeItem(OLD_ZOOM_KEY)
  } catch {
    /* read-only storage: the migration repeats next time */
  }
  return moved
}

/** The size to show: the stored step, else the default. */
export function parseZoom(raw: string | null): number {
  return savedZoom(raw) ?? DEFAULT_ZOOM
}

/** Clamp a size read back from CSS (or anything else) to a sensible zoom; outside 1..2.5 is 1. */
export function sensibleZoom(n: number): number {
  return Number.isFinite(n) && n >= 1 && n <= 2.5 ? n : 1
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

/** the button label: relative to the default step (real 1.2 = 100%) */
export const zoomLabel = (z: number) => `${Math.round((z / 1.2) * 100)}%`
