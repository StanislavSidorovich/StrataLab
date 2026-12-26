// The day of a step on a time line (ProjectStep.timeline, src/ui/project/Timeline.tsx): what is asked of the database, the rows it
// gives turned into bars and marks, and the scale they stand on. Also the two halves of a project's setup (tables, rows). Pure.
import type { StepTimeline } from '../data/triggerProject/types'

export type Cell = string | number | null

/** `2026-12-10 09:05…` as minutes since 1970; anything else is no time. */
export function minutesOf(value: Cell | undefined): number | null {
  const m = typeof value === 'string' ? /^\s*(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(value) : null
  if (!m) return null
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) / 60_000
}

export const dayOf = (t: number): number => Math.floor(t / 1440)

/** `10.12` */
export function dateOf(t: number): string {
  const d = new Date(t * 60_000)
  return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function clock(t: number): string {
  const d = new Date(t * 60_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

export interface TimeMark {
  t: number
  label: string
}

export interface TimeRow {
  ref: string
  /** the heading it stands under: the value of `group`, else of `status` */
  group: string
  status: string | null
  start: number | null
  end: number | null
  plan: number | null
  marks: TimeMark[]
}

const at = (column: string | undefined) => (column ? `CONVERT(varchar(16), ${column}, 120)` : 'NULL')

/** The query of the rows, then one per table of marks. */
export function timelineQueries(t: StepTimeline): string[] {
  const where = (w?: string) => (w ? ` WHERE ${w}` : '')
  const bars = `SELECT ${t.id}, ${t.status ?? 'NULL'}, ${at(t.start)}, ${at(t.end)}, ${at(t.plan)}, ${t.group ?? t.status ?? 'NULL'} FROM ${t.table}${where(t.where)} ORDER BY ${t.id}`
  return [bars, ...(t.marks ?? []).map((m) => `SELECT ${m.ref}, ${at(m.time)} FROM ${m.table}${where(m.where)} ORDER BY ${m.ref}`)]
}

/** The rows of `timelineQueries` as bars, grouped: the groups in the order their first row has. A mark with no time or no row
 *  is left out. */
export function timelineRows(t: StepTimeline, results: readonly (readonly (readonly Cell[])[])[]): TimeRow[] {
  const [bars = [], ...marks] = results
  const rows = bars.map((r): TimeRow => ({ ref: String(r[0]), status: r[1] === null ? null : String(r[1]), start: minutesOf(r[2]), end: minutesOf(r[3]), plan: minutesOf(r[4]), group: r[5] === null || r[5] === undefined ? '' : String(r[5]), marks: [] }))
  const byRef = new Map(rows.map((r) => [r.ref, r]))
  marks.forEach((list, i) => {
    for (const [ref, time] of list) {
      const when = minutesOf(time)
      if (when !== null) byRef.get(String(ref))?.marks.push({ t: when, label: t.marks![i].label })
    }
  })
  const order = [...new Set(rows.map((r) => r.group))]
  return order.flatMap((g) => rows.filter((r) => r.group === g))
}

export interface Scale {
  /** the one day that is drawn */
  day: number
  from: number
  to: number
  /** every full hour of the scale, both ends included */
  hours: number[]
}

/** One day: the one most rows start on, the `extra` times of the step's cases counted in; of two such days the earlier one.
 *  From the full hour before the first time of that day to the full hour after its last one. Times of other days are off the
 *  scale: the text beside a row says their date. */
export function scaleOf(rows: readonly TimeRow[], extra: readonly number[] = []): Scale {
  const all = [...extra, ...rows.flatMap((r) => [r.start, r.end, ...r.marks.map((m) => m.t)]).filter((x): x is number => x !== null)]
  // a row without a start stands on its plan
  for (const r of rows) if (r.start === null && r.plan !== null) all.push(r.plan)
  const count = new Map<number, number>()
  for (const t of [...rows.flatMap((r) => (r.start ?? r.plan) ?? []), ...extra]) count.set(dayOf(t), (count.get(dayOf(t)) ?? 0) + 1)
  const day = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? (all.length ? dayOf(Math.min(...all)) : 0)
  const here = all.filter((t) => dayOf(t) === day)
  const first = here.length ? Math.min(...here) : day * 1440
  const last = here.length ? Math.max(...here) : day * 1440
  const from = Math.floor(first / 60) * 60
  const to = Math.max(Math.floor(last / 60) * 60 + 60, from + 60)
  return { day, from, to, hours: Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60) }
}

export const percent = (s: Scale, t: number) => Math.round(Math.min(100, Math.max(0, ((t - s.from) / (s.to - s.from)) * 100)) * 100) / 100

/** The time of day, with the date when it is not the day of the scale. */
export const timeOn = (s: Scale, t: number): string => (dayOf(t) === s.day ? clock(t) : `${dateOf(t)} ${clock(t)}`)

/** Where the bar of a row runs, in percent; null: nothing of it falls on the scale. `over`: it goes on past the right edge. */
export function barOf(s: Scale, row: Pick<TimeRow, 'start' | 'end' | 'plan' | 'status'>, open: string | undefined): { left: number; to: number; over: boolean; lost: boolean } | null {
  const from = row.start ?? row.plan
  if (from === null) return null
  // an end nobody wrote: a short bar torn off, unlike one that goes on
  const lost = missingEnd(row, open) === 'lost'
  const end = row.start === null ? from + 30 : row.end ?? (lost ? from + 60 : null)
  if (dayOf(from) > s.day || (end !== null && dayOf(end) < s.day)) return null
  return { left: percent(s, from), to: end === null ? 100 : percent(s, end), over: row.start !== null && !lost && (end === null || end > s.to), lost }
}

/** A row that has started and has no end: still going (its status is the open one), or over with the end never written (it has
 *  another status). Without an open status in the file nobody knows which: null, as for a row that has its end or never started. */
export function missingEnd(row: Pick<TimeRow, 'start' | 'end' | 'status'>, open: string | undefined): 'going' | 'lost' | null {
  if (row.start === null || row.end !== null || open === undefined || row.status === null) return null
  return row.status === open ? 'going' : 'lost'
}

/** Where the mark of a time is drawn: a time a few minutes off the start keeps its side and gets room to be seen. */
export function markAt(s: Scale, t: number, start: number | null): number {
  const real = percent(s, t)
  if (start === null || t === start) return real
  const edge = percent(s, start)
  return t < start ? Math.min(real, Math.max(0, edge - 1.4)) : Math.max(real, Math.min(100, edge + 1.4))
}

/** The setup of a project in two parts, statement by statement: the tables, and the rows put into them. */
export function splitSetup(setup: string): { tables: string; rows: string; count: number } {
  const statements: string[] = []
  let from = 0
  let quoted = false
  for (let i = 0; i <= setup.length; i++) {
    const c = setup[i]
    if (c === "'") quoted = !quoted
    else if (i === setup.length || (c === ';' && !quoted)) {
      const s = setup.slice(from, i).trim()
      if (s) statements.push(`${s};`)
      from = i + 1
    }
  }
  const isTable = (s: string) => /^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*CREATE\s+TABLE\b/i.test(s)
  const tables = statements.filter(isTable)
  return { tables: tables.join('\n'), rows: statements.filter((s) => !isTable(s)).join('\n'), count: tables.length }
}
