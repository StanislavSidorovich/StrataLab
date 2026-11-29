// The last day of a homework test: the end of the chosen day in Lisbon (23:59:59 Lisbon time), also on the days the clocks change, the quick
// choices, the refusals (a day that is over, more than 90 days) and the way a moment is shown in another time zone.
import { describe, expect, it } from 'vitest'
import { addDays, dayAfter, deadlineFor, deadlineMessage, DEFAULT_DAYS, endOfDayLisbon, formatDeadline, lastDay, lisbonDay, parseYmd, QUICK_DAYS, ymdString } from '../src/core/homeDeadline'

const end = (day: string) => endOfDayLisbon(parseYmd(day)!).toISOString()
const at = (iso: string) => Date.parse(iso)

describe('the end of a day in Lisbon', () => {
  it('is 23:59:59 UTC in winter and 22:59:59 UTC in summer', () => {
    expect(end('2026-12-06')).toBe('2026-12-06T23:59:59.000Z')
    expect(end('2026-07-15')).toBe('2026-07-15T22:59:59.000Z')
  })
  it('is right on the day the clocks go forward (Sunday 29 March 2026) and the days around it', () => {
    expect(end('2026-03-28')).toBe('2026-03-28T23:59:59.000Z')
    expect(end('2026-03-29')).toBe('2026-03-29T22:59:59.000Z')
    expect(end('2026-03-30')).toBe('2026-03-30T22:59:59.000Z')
  })
  it('is right on the day the clocks go back (Sunday 25 October 2026) and the days around it', () => {
    expect(end('2026-10-24')).toBe('2026-10-24T22:59:59.000Z')
    expect(end('2026-10-25')).toBe('2026-10-25T23:59:59.000Z')
    expect(end('2026-10-26')).toBe('2026-10-26T23:59:59.000Z')
  })
  it('is right for the changes of 2027 too, and on the last day of a year', () => {
    expect(end('2027-03-28')).toBe('2027-03-28T22:59:59.000Z')
    expect(end('2027-03-27')).toBe('2027-03-27T23:59:59.000Z')
    expect(end('2027-10-31')).toBe('2027-10-31T23:59:59.000Z')
    expect(end('2027-10-30')).toBe('2027-10-30T22:59:59.000Z')
    expect(end('2026-12-31')).toBe('2026-12-31T23:59:59.000Z')
  })
  it("shows as 23:59 on that day by Lisbon's clock", () => {
    for (const day of ['2026-03-29', '2026-10-25', '2026-07-01', '2026-01-15']) expect(formatDeadline(end(day), 'Europe/Lisbon')).toMatch(/23:59$/)
  })
})

describe('today and the quick choices', () => {
  it('Lisbon is a day ahead of UTC late on a summer evening', () => {
    expect(ymdString(lisbonDay(at('2026-07-15T23:30:00Z')))).toBe('2026-07-16')
    expect(ymdString(lisbonDay(at('2026-12-06T23:30:00Z')))).toBe('2026-12-06')
  })
  it('"1 day" at 23:30 still means the end of tomorrow (about a day and a half away)', () => {
    const now = at('2026-12-06T23:30:00Z')
    expect(dayAfter(1, now)).toBe('2026-12-07')
    const d = deadlineFor(dayAfter(1, now), now)
    expect(d.ok && d.at.toISOString()).toBe('2026-12-07T23:59:59.000Z')
  })
  it('1 day, 3 days, 1 week, 2 weeks, across the end of a month and of a year', () => {
    const now = at('2026-12-29T12:00:00Z')
    expect(QUICK_DAYS.map((q) => dayAfter(q.days, now))).toEqual(['2026-12-30', '2027-01-01', '2027-01-05', '2027-01-12'])
    expect(DEFAULT_DAYS).toBe(7)
    expect(addDays({ y: 2028, m: 2, d: 28 }, 1)).toEqual({ y: 2028, m: 2, d: 29 }) // a leap year
  })
})

describe('refusals', () => {
  const now = at('2026-12-01T10:00:00Z')
  it('a day before today, and a day that has already ended in Lisbon, is over; today is still ahead', () => {
    expect(deadlineFor('2026-11-30', now)).toEqual({ ok: false, error: 'over' })
    expect(deadlineFor('2026-12-01', now).ok).toBe(true)
    // a lecturer far east picks "today" on their own calendar, which is yesterday in Lisbon
    expect(deadlineFor('2026-12-06', at('2026-12-07T00:30:00Z'))).toEqual({ ok: false, error: 'over' })
  })
  it('the very last second of the day is not over until it passes', () => {
    expect(deadlineFor('2026-12-06', at('2026-12-06T23:59:58Z')).ok).toBe(true)
    expect(deadlineFor('2026-12-06', at('2026-12-06T23:59:59Z'))).toEqual({ ok: false, error: 'over' })
  })
  it('more than 90 days is refused, the last allowed day is accepted', () => {
    expect(ymdString(lastDay(now))).toBe('2027-02-28')
    expect(deadlineFor('2027-02-28', now).ok).toBe(true)
    expect(deadlineFor('2027-03-01', now)).toEqual({ ok: false, error: 'far' })
    expect(deadlineFor('2030-01-01', now)).toEqual({ ok: false, error: 'far' })
  })
  it('anything that is not a calendar day is refused', () => {
    for (const bad of ['', 'not a date', '2026-02-30', '2026-13-01', '06/12/2026', '2026-12-6']) expect(deadlineFor(bad, now)).toEqual({ ok: false, error: 'format' })
  })
  it('every refusal has words', () => {
    for (const e of ['format', 'over', 'far'] as const) expect(deadlineMessage(e).length).toBeGreaterThan(8)
  })
})

describe('showing the deadline', () => {
  const when = end('2026-12-06') // 2026-12-06T23:59:59Z
  it("in the viewer's own time zone: the moment is fixed, the clock is not", () => {
    expect(formatDeadline(when, 'Europe/Lisbon')).toBe('Sun 6 Dec, 23:59')
    expect(formatDeadline(when, 'Europe/Madrid')).toBe('Mon 7 Dec, 00:59')
    expect(formatDeadline(when, 'America/New_York')).toBe('Sun 6 Dec, 18:59')
    expect(formatDeadline(when, 'Asia/Tokyo')).toBe('Mon 7 Dec, 08:59')
  })
  it('accepts the text the server sends, a number and a Date; anything else is empty', () => {
    expect(formatDeadline('2026-12-06T23:59:59+00:00', 'Europe/Lisbon')).toBe('Sun 6 Dec, 23:59')
    expect(formatDeadline(at('2026-12-06T23:59:59Z'), 'Europe/Lisbon')).toBe('Sun 6 Dec, 23:59')
    expect(formatDeadline(new Date(when), 'Europe/Lisbon')).toBe('Sun 6 Dec, 23:59')
    expect(formatDeadline('', 'Europe/Lisbon')).toBe('')
    expect(formatDeadline('soon', 'Europe/Lisbon')).toBe('')
  })
})
