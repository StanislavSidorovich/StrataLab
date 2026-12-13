// One by one: how the page's width is shared between the topic's card (theory, tables) and the task. A handle between them drags
// it; the choice is kept in this browser. The share is the card's, in percent of the two columns. Only on a wide page (two columns).

export const SPLIT_KEY = 'lab.practice.stepSplit'
/** 5fr : 7fr, as the columns were before the handle */
export const SPLIT_DEFAULT = 41.7
export const SPLIT_MIN = 25
export const SPLIT_MAX = 75
/** arrow keys on the handle */
export const SPLIT_STEP = 3

export function clampSplit(p: number): number {
  const n = Number.isFinite(p) ? p : SPLIT_DEFAULT
  return Math.round(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, n)) * 10) / 10
}

/** A stored value back to a share; nothing usable (empty, text, out of range) is null: the default applies. */
export function parseSplit(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= SPLIT_MIN && n <= SPLIT_MAX ? Math.round(n * 10) / 10 : null
}

/** The pointer at `x` over a row from `left` and `width` wide: the card's share. A row with no width changes nothing. */
export function splitAt(x: number, left: number, width: number, current: number): number {
  return width > 0 ? clampSplit(((x - left) / width) * 100) : current
}

/** What a key on the handle does: Right widens the card, Left narrows it. Other keys: null. */
export function keySplit(key: string, current: number): number | null {
  if (key === 'ArrowRight') return clampSplit(current + SPLIT_STEP)
  if (key === 'ArrowLeft') return clampSplit(current - SPLIT_STEP)
  if (key === 'Home') return SPLIT_MIN
  if (key === 'End') return SPLIT_MAX
  return null
}
