// Width of the section list on the left of a practice page. A handle on its right edge drags it; the choice is kept in this
// browser. Under 768 px the list is hidden (a select takes its place) and none of this applies.

export const NAV_KEY = 'lab.practice.navWidth'
/** 12rem, 18rem, 28rem */
export const NAV_MIN = 192
export const NAV_DEFAULT = 288
export const NAV_MAX = 448
/** the column with the text keeps at least this much (28rem), as long as the list can stay at its minimum */
export const NAV_MAIN_MIN = 448
/** arrow keys on the handle */
export const NAV_STEP = 16

/** The widest the list may be: `room` is the page's width less the Tables panel; 0 means not measured yet. */
export function maxNavWidth(room: number): number {
  if (!(room > 0)) return NAV_MAX
  return Math.max(NAV_MIN, Math.min(NAV_MAX, Math.floor(room) - NAV_MAIN_MIN))
}

export function clampNavWidth(w: number, room: number): number {
  const n = Number.isFinite(w) ? w : NAV_DEFAULT
  return Math.round(Math.min(maxNavWidth(room), Math.max(NAV_MIN, n)))
}

/** A stored value back to a width; nothing usable (empty, text, out of range) is null: the default applies. */
export function parseNavWidth(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= NAV_MIN && n <= NAV_MAX ? Math.round(n) : null
}

/** What a key on the handle does: Right widens, Left narrows. Other keys: null. */
export function keyNavWidth(key: string, current: number, room: number): number | null {
  if (key === 'ArrowRight') return clampNavWidth(current + NAV_STEP, room)
  if (key === 'ArrowLeft') return clampNavWidth(current - NAV_STEP, room)
  if (key === 'Home') return NAV_MIN
  if (key === 'End') return maxNavWidth(room)
  return null
}
