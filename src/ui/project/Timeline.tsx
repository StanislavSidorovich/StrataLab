// The day of a step, drawn from the rows of the database (ProjectStep.timeline, src/core/projectTimeline.ts): as a table (the
// default) or as a time line, at stage 2, in the data panel and beside Guess first. Also the cases in words ("in the database /
// tried / asked / result"): one table of all of them. The page's words follow the language of the texts around them.
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, Loader2 } from 'lucide-react'
import { clock, markAt, minutesOf, missingEnd, percent, scaleOf, timelineQueries, timelineRows, type Scale, type TimeRow, barOf, dateOf, timeOn } from '../../core/projectTimeline'
import { langOf } from '../../core/projectTranslation'
import { nameQuery, namesOf } from '../../core/projectNames'
import { setupTables } from '../../core/projectSchema'
import type { Moment, ProjectCase, ProjectStep, Situation, TriggerProject } from '../../data/triggerProject/types'
import { useDataPanel } from './panelStore'
import { withProjectDb } from './projectEngine'
import { Words } from './Words'

const SAY = {
  en: {
    have: 'Already in the database', tries: 'We try to write', explain: '“We try to write” is the command we run. “Result” is what stays in the tables after your trigger.', rule: 'The rule asks', result: 'Result', saved: 'saved', not: 'not saved', breaks: 'breaks the rule',
    noStart: 'start not recorded', noEnd: 'end not recorded', lost: 'finished, end not recorded', going: 'still going on', planned: 'planned', missing: 'there is no such row', tried: 'tried', show: 'Show the time line',
    showTable: 'Show the rows', table: 'Table', line: 'Timeline', view: 'Data drawn as', status: 'Status', plan: 'Planned', start: 'Started', end: 'Ended', unknown: 'not recorded', case: 'Case', details: 'statement and expected rows',
  },
  ru: {
    have: 'Уже в базе', tries: 'Пытаемся записать', explain: '«Пытаемся записать»: команда, которую мы запускаем. «Итог»: что осталось в таблицах после вашего триггера.', rule: 'Правило требует', result: 'Итог', saved: 'запишется', not: 'не запишется', breaks: 'нарушает правило',
    noStart: 'начало не записано', noEnd: 'конец не записан', lost: 'закончен, конец не записан', going: 'идёт', planned: 'по плану', missing: 'такой строки нет', tried: 'пытаемся записать', show: 'Показать шкалу времени',
    showTable: 'Показать строки', table: 'Таблица', line: 'Шкала', view: 'Данные показаны как', status: 'Статус', plan: 'План', start: 'Начат', end: 'Закончен', unknown: 'не записано', case: 'Случай', details: 'команда и ожидаемые строки',
  },
}
const sayFor = (step: ProjectStep) => SAY[langOf(step.title) ?? 'en']

// ---- the rows, read once per step ----

const kept = new Map<string, TimeRow[]>()

export interface Day {
  rows: TimeRow[] | null
  scale: Scale | null
  error: string | null
  loading: boolean
  load: () => void
}

/** The times of the step's cases and questions: they stand on the same scale as the rows. */
function otherTimes(step: ProjectStep, guess: readonly Moment[]): number[] {
  return [...step.cases.flatMap((c) => c.situation ?? []), ...guess].map((m) => minutesOf(m.time)).filter((x): x is number => x !== null)
}

export function useDay(project: TriggerProject, step: ProjectStep, guess: readonly Moment[] = []): Day | null {
  const config = step.timeline
  const key = config ? JSON.stringify([project.id, project.setup.length, config]) : ''
  const [, setTurn] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const load = useCallback(() => {
    if (!config || kept.has(key)) return
    setError(null)
    setLoading(true)
    withProjectDb(project.database, async (db) => {
      await db.fresh(project.setup, [])
      const results = []
      for (const query of timelineQueries(config)) {
        const r = await db.run(query)
        if (!r.table) throw new Error(r.errors.join('\n'))
        results.push(r.table.rows)
      }
      const rows = timelineRows(config, results)
      // the group is an id more often than a word: say whose it is
      const who = config.group && config.group !== config.status ? nameQuery(setupTables(project.setup), config.table, config.group) : null
      if (who) {
        const r = await db.run(who)
        const names = r.table && namesOf(r.table.rows)
        for (const row of rows) if (names?.has(row.group)) row.group = `${row.group} · ${names.get(row.group)}`
      }
      kept.set(key, rows)
    }, () => {}).then(() => setTurn((t) => t + 1), (e: unknown) => setError(e instanceof Error ? e.message : String(e))).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    // a phone waits for the first tap: the engine is a second copy in memory
    if (window.innerWidth >= 768) load()
  }, [load])
  if (!config) return null
  const rows = kept.get(key) ?? null
  return { rows, scale: rows && scaleOf(rows, otherTimes(step, guess)), error, loading, load }
}

/** What stands where the time line will: the button of a phone, the wait, the error. */
function Waiting({ day, step }: { day: Day; step: ProjectStep }) {
  if (day.error) return <p className="tp-err" role="alert">{day.error} <button type="button" className="mk-link" onClick={day.load}>Try again</button></p>
  return (
    <button type="button" className="mk-btn" onClick={day.load} disabled={day.loading} data-testid="timeline-show">
      {day.loading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {useDataPanel.getState().view === 'table' || step.timeline?.tableOnly ? sayFor(step).showTable : sayFor(step).show}
    </button>
  )
}

// ---- drawing ----

const tones = (rows: readonly TimeRow[]) => new Map([...new Set(rows.map((r) => r.group))].map((g, i) => [g, i % 5]))

function noteOf(step: ProjectStep, scale: Scale, r: TimeRow): string {
  const say = sayFor(step)
  const missing = missingEnd(r, step.timeline!.open)
  let when: string
  if (r.start === null) when = `${say.noStart}${r.plan === null ? '' : ` · ${say.planned} ${timeOn(scale, r.plan)}`}`
  else if (r.end !== null) when = `${timeOn(scale, r.start)}–${timeOn(scale, r.end)}`
  else when = `${timeOn(scale, r.start)}, ${missing === 'going' ? say.going : missing === 'lost' ? say.lost : say.noEnd}`
  return [when, ...r.marks.map((m) => `${m.label} ${timeOn(scale, m.t)}`)].join(' · ')
}

function Hours({ scale }: { scale: Scale }) {
  return (
    <div className="tp-tl-hours" aria-hidden="true">
      {/* a narrow box shows only every so many of them (data-major), so that a long scale does not print over itself */}
      {scale.hours.map((h, i) => <span key={h} data-major={i % Math.ceil(scale.hours.length / 8) === 0 || undefined} style={{ left: `${percent(scale, h)}%` }}>{clock(h).replace(/^0/, '')}</span>)}
    </div>
  )
}

/** The bar of a row on the scale, with its dots; `tried` adds the moment a case or a question writes. */
function Track({ step, scale, row, tone, tried }: { step: ProjectStep; scale: Scale; row: TimeRow | undefined; tone: number; tried?: number | null }) {
  const bar = () => {
    const b = row && barOf(scale, row, step.timeline!.open)
    if (!b) return null
    return <span className="tp-tl-bar" data-tone={tone} data-plan={row.start === null || undefined} data-torn={b.lost || undefined} data-open={b.over || undefined}
      style={{ left: `${b.left}%`, width: `${b.to - b.left}%` }} />
  }
  const at = typeof tried === 'number' ? markAt(scale, tried, row?.start ?? null) : null
  return (
    <div className="tp-tl-track" style={{ '--half': `${100 / ((scale.to - scale.from) / 30)}%` } as React.CSSProperties} aria-hidden="true">
      {bar()}
      {row?.marks.filter((m) => m.t >= scale.from && m.t <= scale.to).map((m, i) => <span key={i} className="tp-tl-dot" style={{ left: `${percent(scale, m.t)}%` }} title={`${m.label} ${clock(m.t)}`} />)}
      {at !== null && <span className="tp-tl-try" style={{ left: `${at}%` }}><b style={{ transform: `translateX(-${at}%)` }}>{sayFor(step).tried} {timeOn(scale, tried!)}</b></span>}
    </div>
  )
}

/** Every row of the rule, under the heading of its group. */
export function DayLine({ step, day }: { step: ProjectStep; day: Day }) {
  const focus = useDataPanel((s) => s.focus)
  const config = step.timeline!
  if (!day.rows || !day.scale) return <Waiting day={day} step={step} />
  if (!day.rows.length) return <p className="tp-none">no rows</p>
  const tone = tones(day.rows)
  const scale = day.scale
  return (
    <div className="tp-tl" data-testid="timeline">
      <div className="tp-tl-row tp-tl-top"><span className="tp-tl-date" data-testid="timeline-date">{dateOf(scale.day * 1440)}</span><Hours scale={scale} /></div>
      {day.rows.map((r, i) => (
        <Fragment key={r.ref}>
          {r.group !== day.rows![i - 1]?.group && <b className="tp-tl-group" data-tone={tone.get(r.group)}>{r.group}</b>}
          <div className="tp-tl-row" data-ref={r.ref} data-focus={focus.includes(r.ref) || undefined}>
            <span className="tp-tl-name">{config.name} {r.ref}</span>
            <div>
              <Track step={step} scale={scale} row={r} tone={tone.get(r.group)!} />
              <span className="tp-tl-note">{noteOf(step, scale, r)}</span>
            </div>
          </div>
        </Fragment>
      ))}
    </div>
  )
}

/** The row of one moment of a case or a question. Its name leads to the whole day in the panel. */
export function Strip({ step, day, moment }: { step: ProjectStep; day: Day; moment: Moment }) {
  const { set, look } = useDataPanel.getState()
  const config = step.timeline!
  if (!day.rows || !day.scale || moment.ref === undefined) return null
  const row = day.rows.find((r) => r.ref === moment.ref)
  const tried = minutesOf(moment.time)
  const name = `${config.name} ${moment.ref}`
  return (
    <div className="tp-tl-row tp-tl-strip" data-testid="timeline-strip">
      <button type="button" className="mk-link tp-tl-name" onClick={() => { look([moment.ref!]); set({ open: true, tab: 'data' }) }} onPointerEnter={() => look([moment.ref!])} onFocus={() => look([moment.ref!])}>{name}</button>
      <div>
        <Hours scale={day.scale} />
        <Track step={step} scale={day.scale} row={row} tone={row ? tones(day.rows).get(row.group)! : 0} tried={tried} />
        <span className="tp-tl-note">{row ? `${row.status ?? row.group} · ${noteOf(step, day.scale, row)}` : sayFor(step).missing}{tried !== null && <span className="tp-sr">. {sayFor(step).tried} {timeOn(day.scale, tried)}</span>}</span>
      </div>
    </div>
  )
}

// ---- the same rows as a table ----

/** `09:05`, or `10.12 09:05` where the rows are not all of one day. */
function clockIn(rows: readonly TimeRow[]) {
  const all = rows.flatMap((r) => [r.start, r.end, r.plan, ...r.marks.map((m) => m.t)]).filter((x): x is number => x !== null)
  const oneDay = new Set(all.map((t) => Math.floor(t / 1440))).size < 2
  return (t: number) => {
    if (oneDay) return clock(t)
    const d = new Date(t * 60_000)
    return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')} ${clock(t)}`
  }
}

/** One line per row: its number, status, planned, started, ended, and the moments of other tables. `refs`: only these rows. */
export function DayTable({ step, day, refs, sizer }: { step: ProjectStep; day: Day; refs?: readonly string[]; /** only holds its place: not seen, not found */ sizer?: boolean }) {
  const focus = useDataPanel((s) => s.focus)
  const config = step.timeline!
  const say = sayFor(step)
  if (!day.rows) return <Waiting day={day} step={step} />
  const rows = refs ? day.rows.filter((r) => refs.includes(r.ref)) : day.rows
  if (!rows.length) return <p className="tp-none">no rows</p>
  const time = clockIn(day.rows)
  const plan = !!config.plan
  // a column of its own for a grouping that is not the status
  const grouped = !!config.group && config.group !== config.status
  const labels = [...new Set((config.marks ?? []).map((m) => m.label))]
  const none = <span className="tp-null">{say.unknown}</span>
  const ended = (r: TimeRow) => (r.end !== null ? time(r.end) : missingEnd(r, config.open) === 'going' ? say.going : none)
  return (
    <div className="tp-daybox">
      <table className="tp-day" data-testid={sizer ? undefined : 'day-table'}>
        <thead>
          <tr>
            <th>{config.name}</th>
            {grouped && <th>{config.groupName ?? config.group}</th>}
            {config.status && <th>{say.status}</th>}
            {plan && <th>{say.plan}</th>}
            <th>{say.start}</th>
            {config.end && <th>{say.end}</th>}
            {labels.map((l) => <th key={l}>{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ref} data-ref={sizer ? undefined : r.ref} data-focus={(!refs && focus.includes(r.ref)) || undefined}>
              <th scope="row" data-label={config.name}>{r.ref}</th>
              {grouped && <td data-label={config.groupName ?? config.group}>{r.group}</td>}
              {config.status && <td data-label={say.status}>{r.status ?? none}</td>}
              {plan && <td data-label={say.plan}>{r.plan === null ? none : time(r.plan)}</td>}
              <td data-label={say.start}>{r.start === null ? none : time(r.start)}</td>
              {config.end && <td data-label={say.end}>{ended(r)}</td>}
              {labels.map((l) => <td key={l} data-label={l}>{r.marks.filter((m) => m.label === l).map((m) => time(m.t)).join(', ') || '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The reader's choice for the whole page; a step whose rows are only a table stays a table. */
export function useView(step: ProjectStep): 'table' | 'timeline' {
  const view = useDataPanel((s) => s.view)
  return step.timeline?.tableOnly ? 'table' : view
}

/** The rows as the reader has chosen to see them. */
export function DayView({ step, day }: { step: ProjectStep; day: Day }) {
  const view = useView(step)
  return view === 'table' ? <DayTable step={step} day={day} /> : <DayLine step={step} day={day} />
}

/** "Table / Timeline": one choice for the whole page. */
export function ViewSwitch({ step }: { step: ProjectStep }) {
  const view = useDataPanel((s) => s.view)
  const set = useDataPanel((s) => s.set)
  const say = sayFor(step)
  if (step.timeline?.tableOnly) return null
  return (
    <span className="tp-view" role="group" aria-label={say.view} data-testid="view-switch">
      {([['table', say.table], ['timeline', say.line]] as const).map(([v, label]) => (
        <button key={v} type="button" aria-pressed={view === v} data-testid={`view-${v}`} onClick={() => set({ view: v })}>{label}</button>
      ))}
    </span>
  )
}

/** `[[…]]` is the value that breaks the rule: marked by more than its colour. */
function Cells({ text, say }: { text: string; say: string }): ReactNode {
  return text.split(/\[\[(.+?)\]\]/).map((part, i) => (i % 2 ? <mark key={i} className="tp-bad"><span aria-hidden="true">✗ </span><Words text={part} /><span className="tp-sr"> ({say})</span></mark> : part && <Words key={i} text={part} />))
}

export interface CaseState {
  ok: boolean
}

/** Every case in one table: what is in the database, what is tried, what the rule asks, the result; a row of the table per row of
 *  the statement. A press on a case opens its statement and rows under it (`detail`), a failed one is open by itself. With the
 *  time line chosen, each row has its bar under it. */
export function CaseTable({ step, day, cases, resultOf, stale, detail, onRun }: {
  step: ProjectStep
  day: Day | null
  cases: readonly ProjectCase[]
  resultOf: (id: string) => CaseState | undefined
  stale: boolean
  detail: (c: ProjectCase) => ReactNode
  /** "Run" beside the case: runs it alone and opens its detail */
  onRun: (c: ProjectCase) => void
}) {
  const say = sayFor(step)
  const lines = useView(step) === 'timeline'
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  const results = cases.map((c) => (resultOf(c.id) ? `${c.id}${resultOf(c.id)!.ok}` : '')).join()
  // a new Check opens what failed, whatever was open before it
  useEffect(() => setChosen({}), [results])
  return (
    <div className="tp-sitbox">
      <p className="mk-muted tp-sit-say">{say.explain}</p>
      <table className="tp-sit" data-testid="case-table">
        <thead><tr><th>{say.case}</th><th>{say.have}</th><th>{say.tries}</th><th>{say.rule}</th><th>{say.result}</th></tr></thead>
        {cases.map((c) => {
          const r = resultOf(c.id)
          const open = chosen[c.id] ?? (!!r && !r.ok)
          const rows: (Situation | null)[] = c.situation?.length ? c.situation : [null]
          const refs = timelineRefs(c.situation)
          const look = () => { if (refs.length) useDataPanel.getState().look(refs) }
          const toggle = () => setChosen({ ...chosen, [c.id]: !open })
          const strips = open && lines && day ? rows.filter((s): s is Situation => s?.ref !== undefined) : []
          return (
            <tbody key={c.id} data-testid={`case-${c.id}`} data-result={r ? (r.ok ? 'pass' : 'fail') : undefined} data-stale={stale || undefined} onPointerEnter={look} onFocus={look}>
              {rows.map((s, i) => (
                <tr key={i} data-ok={s?.ok} data-testid={s ? 'situation' : undefined} onClick={(e) => { if (!(e.target as Element).closest('a, button') && !getSelection()?.toString()) toggle() }}>
                  {i === 0 && (
                    <td className="tp-sit-case" rowSpan={rows.length}>
                      <button type="button" aria-expanded={open} title={say.details} data-testid={`case-open-${c.id}`} onClick={toggle}>
                        <ChevronRight size={13} aria-hidden="true" /><b>{c.id}</b> <span lang={langOf(c.what)}>{c.what}</span>
                      </button>
                      {r && <span className="tp-badge" data-ok={r.ok || undefined}>{r.ok ? 'PASS' : 'FAIL'}</span>}
                      <button type="button" className="mk-link tp-sit-run" data-testid={`run-row-${c.id}`} title="Run this case alone" aria-label={`Run case ${c.id} alone`} onClick={() => { setChosen({ ...chosen, [c.id]: true }); onRun(c) }}>Run</button>
                    </td>
                  )}
                  {s ? (
                    <>
                      <td data-label={say.have}><Cells text={s.have} say={say.breaks} /></td>
                      <td data-label={say.tries}><Cells text={s.tries} say={say.breaks} /></td>
                      <td data-label={say.rule}><Cells text={s.rule} say={say.breaks} /></td>
                      <td data-label={say.result} className="tp-sit-result"><b>{s.ok ? '✓' : '✗'} {s.result ? <Words text={s.result} /> : s.ok ? say.saved : say.not}</b></td>
                    </>
                  ) : <td colSpan={4} className="tp-sit-none" />}
                </tr>
              ))}
              {strips.length > 0 && (
                <tr className="tp-sit-wide">
                  <td colSpan={5}><div className="tp-tl">{day!.rows ? strips.map((s, i) => <Strip key={i} step={step} day={day!} moment={s} />) : <Waiting day={day!} step={step} />}</div></td>
                </tr>
              )}
              {open && <tr className="tp-sit-wide" data-testid={`case-detail-${c.id}`}><td colSpan={5}>{detail(c)}</td></tr>}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

export const timelineRefs = (moments: readonly Moment[] | undefined) => (moments ?? []).flatMap((m) => (m.ref === undefined ? [] : [m.ref]))
