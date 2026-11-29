// The last day of a homework test. The deadline is the END of the chosen calendar day in Lisbon (23:59:59 Lisbon time, one second
// before midnight, summer time and winter time included), so it is one fixed moment whatever the time zone of the lecturer or of a
// student. The server stores it as a timestamptz; every screen shows it in the viewer's own time ("Fri 6 Dec, 23:59"). Pure.
import { HOME_LIMITS } from './homeApi'

export const DEADLINE_ZONE = 'Europe/Lisbon'
/** the first choice on the create screen */
export const DEFAULT_DAYS = 7
/** the quick buttons: days after today (Lisbon), the deadline being the end of that day */
export const QUICK_DAYS = [
  { days: 1, label: '1 day' },
  { days: 3, label: '3 days' },
  { days: 7, label: '1 week' },
  { days: 14, label: '2 weeks' },
] as const

export interface Ymd {
  y: number
  m: number
  d: number
}

const pad = (n: number) => String(n).padStart(2, '0')
export const ymdString = (v: Ymd): string => `${v.y}-${pad(v.m)}-${pad(v.d)}`

export function parseYmd(day: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return null
  const v = { y: +m[1], m: +m[2], d: +m[3] }
  const t = new Date(Date.UTC(v.y, v.m - 1, v.d))
  return t.getUTCFullYear() === v.y && t.getUTCMonth() === v.m - 1 && t.getUTCDate() === v.d ? v : null
}

export function addDays(v: Ymd, n: number): Ymd {
  const t = new Date(Date.UTC(v.y, v.m - 1, v.d + n))
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

const wall = (at: number, zone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(at))
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { y: g('year'), m: g('month'), d: g('day'), h: g('hour'), min: g('minute'), s: g('second') }
}

/** The calendar day it is in Lisbon at that moment. */
export function lisbonDay(now: number = Date.now()): Ymd {
  const w = wall(now, DEADLINE_ZONE)
  return { y: w.y, m: w.m, d: w.d }
}

/** The moment of 23:59:59 on that day by Lisbon's clock (one step to the offset, one to check it: right on the days the clocks change). */
export function endOfDayLisbon(v: Ymd): Date {
  const asUtc = Date.UTC(v.y, v.m - 1, v.d, 23, 59, 59)
  let at = asUtc
  for (let i = 0; i < 2; i++) {
    const w = wall(at, DEADLINE_ZONE)
    const shown = Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s)
    at += asUtc - shown // what the clock showed is off by the zone's offset: move by the difference
  }
  return new Date(at)
}

export type DeadlineError = 'format' | 'over' | 'far'

/** The latest day a test can last to: the last day whose end is still inside the server's limit (90 days from now). */
export function lastDay(now: number = Date.now()): Ymd {
  const limit = now + HOME_LIMITS.maxDays * 86400_000 - 60_000
  let c = lisbonDay(limit)
  if (endOfDayLisbon(c).getTime() > limit) c = addDays(c, -1)
  return c
}

/** `day` is `YYYY-MM-DD` (a calendar day, read as Lisbon's). 'over': that day has already ended in Lisbon. 'far': beyond 90 days. */
export function deadlineFor(day: string, now: number = Date.now()): { ok: true; at: Date } | { ok: false; error: DeadlineError } {
  const v = parseYmd(day)
  if (!v) return { ok: false, error: 'format' }
  const at = endOfDayLisbon(v)
  if (at.getTime() <= now) return { ok: false, error: 'over' }
  if (at.getTime() > now + HOME_LIMITS.maxDays * 86400_000 - 60_000) return { ok: false, error: 'far' }
  return { ok: true, at }
}

/** The calendar day `n` days after today in Lisbon, as `YYYY-MM-DD` ("1 day" from 23:30 is still the end of tomorrow). */
export const dayAfter = (n: number, now: number = Date.now()): string => ymdString(addDays(lisbonDay(now), n))

export const deadlineMessage = (e: DeadlineError): string =>
  e === 'format' ? 'Pick a day.' : e === 'over' ? 'That day is already over (the deadline is the end of the day in Lisbon). Pick a later day.' : `A test lasts at most ${HOME_LIMITS.maxDays} days. Pick an earlier day.`

/** "Fri 6 Dec, 23:59" in the viewer's own time zone (or `zone`, for tests). '' for anything that is not a date. */
export function formatDeadline(at: string | number | Date, zone?: string): string {
  const t = new Date(at)
  if (Number.isNaN(t.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(t)
  const g = (k: string) => parts.find((p) => p.type === k)?.value ?? ''
  return `${g('weekday')} ${g('day')} ${g('month')}, ${g('hour')}:${g('minute')}`
}
