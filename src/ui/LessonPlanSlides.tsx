// The two slides a lesson plan can hold besides questions and tasks: `s` the schema (the tables the plan uses, with keys and links)
// and `r` the results (every vote of the plan with its votes and the share who were right). Rules: src/core/lessonSchema.ts, lessonResults.ts.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { LETTERS, arrange, warmOptions, planKey, stepLabel, type LessonTable, type PlanItem } from '../core/lesson'
import { rightQuery } from '../core/lessonFill'
import { HANDS_KEY, computeResults, readHands, shortText, sourceText, type HandsStore, type ResultItem } from '../core/lessonResults'
import { linkText, schemaOf, tablesOfQueries, type SchemaTable } from '../core/lessonSchema'
import { ApiError, fillRead, readScores, roomSummary } from '../core/voteApi'
import { ASK_MODE, ASK_WORDS, computeScores, scoresCsv, scoresFileName, topThree, type ScoreRow, type ScoresData } from '../core/lessonScores'
import type { FillRow } from '../core/lessonFill'
import { TEACHER_POLL_MS, type Counts } from '../core/voting'
import { SECTIONS } from '../data/sqlPractice'
import { SHOP_VOTES, VOTES, WARMUP } from '../data/lessonVotes'
import { FILL_ANSWERS } from '../data/lessonFillAnswers'
import { FILL_QUESTIONS } from '../data/lessonFill'
import { SHOP_KEYS, SHOP_TABLES } from '../data/shopTables'
import { tasksOf } from '../data/practiceBook'
import { useRoom } from './LessonRoom'
import { currentPack } from './lessonPackStore'

/** The lesson the screen belongs to (its room key): typed hand counts are kept under it for this browser session. */
export const ScopeContext = createContext<string | null>(null)

// ------------------------------------------------------------------ hand counts kept for the lesson

const hands = (): Storage | null => {
  try {
    return sessionStorage
  } catch {
    return null
  }
}
export const loadHands = (scope: string | null): Record<string, string[]> => {
  if (!scope) return {}
  try {
    return readHands(hands()?.getItem(HANDS_KEY) ?? null)[scope] ?? {}
  } catch {
    return {}
  }
}
export function saveHands(scope: string | null, key: string, raw: string[]): void {
  if (!scope) return
  try {
    const all: HandsStore = readHands(hands()?.getItem(HANDS_KEY) ?? null)
    all[scope] = { ...all[scope], [key]: raw }
    hands()?.setItem(HANDS_KEY, JSON.stringify(all))
  } catch {
    /* kept for this screen only */
  }
}
export const useScope = () => useContext(ScopeContext)

// ------------------------------------------------------------------ what a plan's items say

const DATA = SECTIONS.flatMap((s) => s.blocks).find((b) => b.kind === 'tables')
const ALL_TABLES = DATA?.kind === 'tables' ? DATA.tables : []
const ALL_KEYS = DATA?.kind === 'tables' ? (DATA.keys ?? []) : []

/** Every query one plan item shows: the options of warm-ups and votes, the right query of a fill question, the solution of a task. */
export function sqlsOfItem(it: PlanItem): string[] {
  const out: string[] = []
  if (it.kind === 'w' || it.kind === 'd' || it.kind === 'p') {
    const q = it.kind === 'p' ? packQuestion(it) : (it.kind === 'w' ? WARMUP : SHOP_VOTES)[it.n - 1]
    if (q) for (const o of warmOptions(q)) if (o.sql) out.push(o.sql)
  } else if (it.kind === 'v') {
    const q = VOTES[it.set]?.[it.n - 1]
    if (q) out.push(q.right, ...q.wrong.map((w) => w.sql))
  } else if (it.kind === 'f') {
    const q = FILL_QUESTIONS[it.n - 1]
    const accepted = q && FILL_ANSWERS[q.id]
    if (q && accepted) out.push(rightQuery(q.template, accepted))
  } else if (it.kind === 't') {
    const s = SECTIONS.find((x) => x.id === it.set)
    const t = s ? tasksOf(s)[it.n - 1] : undefined
    if (t) out.push(t.solution)
  }
  return out
}

/** The question of a pack item, when that pack is the one open here. */
export function packQuestion(it: Extract<PlanItem, { kind: 'p' }>) {
  const pack = currentPack()
  return pack && pack.id === it.pack ? pack.questions[it.n - 1] : undefined
}

/** A pack item whose pack runs on the demo shop (`"schema": "demo"`) shows the shop's tables, like `d` and `f`. */
const onShop = (it: PlanItem): boolean => it.kind === 'd' || it.kind === 'f' || (it.kind === 'p' && currentPack()?.id === it.pack && currentPack()?.schema === 'demo')
/** A pack item on a course schema (not Lab's own tables): no strip of Kaiyo tables for it. */
const onCourseSchema = (it: PlanItem): boolean => it.kind === 'p' && !onShop(it) && !!currentPack()?.schema

/** Every query a plan's items show. */
const sqlsOf = (items: readonly PlanItem[]): string[] => items.flatMap(sqlsOfItem)

/** The tables one question's queries use (the strip under it on the projector): metadata, key = first column; the demo shop's for `d` and `f`. */
export function stripTables(it: PlanItem): { schema: 'quaera' | 'demo'; tables: (LessonTable & { key: string })[] } {
  const shop = onShop(it)
  if (onCourseSchema(it)) return { schema: 'quaera', tables: [] }
  const all: readonly LessonTable[] = shop ? SHOP_TABLES : ALL_TABLES
  const tables = tablesOfQueries(sqlsOfItem(it), all).map((n) => all.find((t) => t.name === n)!).map((t) => ({ ...t, key: t.columns[0] }))
  return { schema: shop ? 'demo' : 'quaera', tables }
}

/** A plan with demo shop questions describes the demo shop (the phone follows the same rule by the question key: isShopKey). */
export const isShopPlan = (items: readonly PlanItem[]): boolean => items.some(onShop)

/** The tables of the plan, with keys and links; all of the Kaiyo tables when the plan runs no query. */
export function planSchema(items: readonly PlanItem[]) {
  if (isShopPlan(items)) return schemaOf(SHOP_TABLES.map((t) => t.name), SHOP_TABLES, SHOP_KEYS) // all four: the class sees the whole shop once
  const names = tablesOfQueries(sqlsOf(items), ALL_TABLES)
  // a plan of course-schema pack questions only: Lab knows no row meanings or links for those tables (the slide says where they are)
  if (!names.length && items.some(onCourseSchema)) return []
  return schemaOf(names.length ? names : ALL_TABLES.map((t) => t.name), ALL_TABLES, ALL_KEYS)
}

/** How many options a vote item has (2 to 4), for the phones' buttons; undefined for anything else, or a pack that is not open here (A to D). */
export function itemOptions(it: PlanItem): number | undefined {
  if (it.kind === 'p') return packQuestion(it)?.options.length
  if (it.kind === 'w') return WARMUP[it.n - 1]?.options.length
  if (it.kind === 'd') return SHOP_VOTES[it.n - 1]?.options.length
  if (it.kind === 'v') {
    const q = VOTES[it.set]?.[it.n - 1]
    return q ? arrange(q, it.n - 1).length : undefined
  }
  return undefined
}

/** The votes of a plan as the results slide lists them: step, key, short question, the right letter. */
export function resultItems(items: readonly PlanItem[]): ResultItem[] {
  const out: ResultItem[] = []
  items.forEach((it, i) => {
    if (it.kind === 'w' || it.kind === 'd' || it.kind === 'p') {
      // a pack question is scored here, by the teacher's browser, from the pack: the server and the phones never hold its answer
      const q = it.kind === 'p' ? packQuestion(it) : (it.kind === 'w' ? WARMUP : SHOP_VOTES)[it.n - 1]
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), right: LETTERS[q.right], options: q.options.length })
    } else if (it.kind === 'v') {
      const q = VOTES[it.set]?.[it.n - 1]
      const a = q ? arrange(q, it.n - 1) : []
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), right: a.find((o) => o.right)!.letter, options: a.length })
    } else if (it.kind === 'f') {
      const q = FILL_QUESTIONS[it.n - 1]
      if (q) out.push({ step: i + 1, key: planKey(it), text: shortText(q.question), fill: FILL_ANSWERS[q.id] })
    }
  })
  return out
}

// ------------------------------------------------------------------ s: the schema slide

interface SlideNav {
  n: number
  count: number
  go: (m: number) => void
}

function SlideBar({ crumb, nav }: { crumb: string; nav: SlideNav }) {
  return (
    <div className="lesson-bar">
      <span className="lesson-crumb">
        <b>{crumb}</b>
      </span>
      <span className="lesson-nav">
        <button className="btn" disabled={nav.n <= 1} onClick={() => nav.go(nav.n - 1)} aria-label="Previous">
          <ArrowLeft size={16} />
        </button>
        <b data-testid="lesson-position">{stepLabel(nav.n, nav.count)}</b>
        <button className="btn" disabled={nav.n >= nav.count} onClick={() => nav.go(nav.n + 1)} aria-label="Next">
          <ArrowRight size={16} />
        </button>
      </span>
    </div>
  )
}

/** `course`: what the slide shows when the plan's tables are a course schema (a question pack), drawn by LessonPage from the database. */
export function SchemaSlide({ items, nav, course, model }: { items: readonly PlanItem[]; nav: SlideNav; course?: ReactNode; /** draws the plan's own tables as a data model (LessonPage); the plain cards without it */ model?: (tables: SchemaTable[]) => ReactNode }) {
  const tables = useMemo(() => planSchema(items), [items])
  const shown = new Set(tables.map((t) => t.name))
  return (
    <>
      <SlideBar crumb="The tables" nav={nav} />
      <div className="lesson-body" data-testid="schema-slide">
        {tables.length === 0 && course}
        {model && tables.length > 0 ? model(tables) : null}
        <div className="lesson-schema">
          {(model ? [] : tables).map((t) => (
            <section key={t.name} className="lesson-fold lesson-schema-card" data-testid={`schema-${t.name}`}>
              <h3 className="mono">{t.name}</h3>
              <div className="lesson-muted">one row: {t.row}</div>
              <div className="lesson-cols">
                {t.columns.map((c) => (
                  <span key={c} className={`mono lesson-col${c === t.key ? ' key' : ''}`}>
                    {c}
                    {c === t.key ? ' · key' : ''}
                  </span>
                ))}
              </div>
              {t.links.filter((l) => shown.has(l.to)).map((l) => (
                <div key={l.from} className="mono lesson-schema-link" data-testid="schema-link">
                  {linkText(t.name, l)}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

// ------------------------------------------------------------------ r: the results slide

export function ResultsSlide({ items, nav, goStep }: { items: readonly PlanItem[]; nav: SlideNav; goStep: (step: number) => void }) {
  const room = useRoom()
  const scope = useScope()
  const code = room?.state.phase === 'live' ? room.state.code : null
  const [phones, setPhones] = useState<Record<string, Counts> | null>(null)
  const [missing, setMissing] = useState(false)
  const [fills, setFills] = useState<Record<string, FillRow[]> | null>(null)
  const [fillMissing, setFillMissing] = useState(false)
  const hasFill = items.some((it) => it.kind === 'f')
  const secret = room?.state.secret ?? null
  const [typed, setTyped] = useState(() => loadHands(scope))

  useEffect(() => {
    if (!code) {
      setPhones(null)
      setMissing(false)
      setFills(null)
      setFillMissing(false)
      return
    }
    let off = false
    const tick = async () => {
      try {
        const s = await roomSummary(code)
        if (off) return
        setMissing(s === null)
        setPhones(s)
      } catch {
        /* a failed poll keeps the last counts */
      }
      if (hasFill && secret) {
        try {
          const rows = await fillRead(code, secret, null)
          if (off) return
          const by: Record<string, FillRow[]> = {}
          for (const r of rows) (by[r.q_key] ??= []).push(r)
          setFills(by)
          setFillMissing(false)
        } catch (e) {
          if (!off && e instanceof ApiError && e.kind === 'not-set-up') setFillMissing(true) // 0003 has not been run
        }
      }
      if (!off) setTyped(loadHands(scope))
    }
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, scope, hasFill, secret])

  const rows = useMemo(() => computeResults(resultItems(items), phones, typed, fills), [items, phones, typed, fills])
  const scoreItems = useMemo(() => resultItems(items), [items])
  return (
    <>
      <SlideBar crumb="Results" nav={nav} />
      <div className="lesson-body" data-testid="results-slide">
        {/* above the table, so Download scores needs no scroll on a projector (the table of 10+ steps runs past 768 px) */}
        <ScoresBlock items={scoreItems} />
        {!code && room?.ended && (
          <p className="lesson-plannote" role="status" data-testid="results-ended">
            Phone voting was ended, so the phones' votes are no longer here.{rows.length > 0 ? ' Only hands typed on the slides are counted below.' : ''} Start phone voting again for the next class.
          </p>
        )}
        {rows.length === 0 ? (
          !(room?.ended && !code) && <p className="lesson-q">Nothing was voted on in this lesson.</p>
        ) : (
          <table className="lesson-results-table">
            <thead>
              <tr>
                <th>Step</th>
                <th>Question</th>
                <th>Votes</th>
                <th>Right</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="lesson-results-row" tabIndex={0} role="link" data-testid={`result-${r.key}`} onClick={() => goStep(r.step)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), goStep(r.step))} title={`Go to step ${r.step}`}>
                  <td className="mono">{r.step}</td>
                  <td>{r.text}</td>
                  <td data-testid={`result-votes-${r.key}`}>
                    {r.total > 0 ? (
                      <>
                        {r.total.toLocaleString('en-US')} <span className="lesson-muted">{sourceText(r.total, r.source)}</span>
                      </>
                    ) : (
                      <span className="lesson-muted">not counted</span>
                    )}
                  </td>
                  <td>
                    {r.rightPct === null ? (
                      <span className="lesson-muted">–</span>
                    ) : (
                      <div className="lesson-barrow lesson-resultbar">
                        <div className="lesson-bartrack">
                          <div className="lesson-barfill right" style={{ width: `${r.rightPct}%` }} />
                        </div>
                        <span className="lesson-barnum">{r.rightPct}%</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {hasFill && fillMissing && (
          <p className="lesson-muted" role="status" data-testid="results-fill-note">
            Run supabase/0003 to collect fill answers.
          </p>
        )}
        {missing && (
          <p className="lesson-muted" role="status" data-testid="results-note">
            Phone results need the summary update.
          </p>
        )}
      </div>
    </>
  )
}

// ------------------------------------------------------------------ scores and the top 3 (supabase/0007, 0008)

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Above the results table, only when the teacher asked who the phones are: how many answered that, "Download scores" and, for
 * nicknames, "Show top 3" (names go on the projector only when the teacher presses it).
 * The read needs the room's secret (this browser made the room). Without a live room (hands, no connection) there are no scores, and
 * the block says so instead of offering a file.
 */
function ScoresBlock({ items }: { items: readonly ResultItem[] }) {
  const room = useRoom()
  const live = room?.state.phase === 'live' && !!room.state.code && !!room.state.secret
  const asked = !!room && (room.askNumber || room.state.askNumber)
  const code = live ? room!.state.code! : null
  const secret = live ? room!.state.secret! : null
  const [data, setData] = useState<ScoresData | null>(null)
  const [problem, setProblem] = useState<null | 'missing' | 'network'>(null)
  const [busy, setBusy] = useState(false)
  const [podium, setPodium] = useState(false)

  useEffect(() => {
    if (!code || !secret || !room?.state.askNumber) {
      setData(null)
      return
    }
    let off = false
    const tick = () =>
      readScores(code, secret).then(
        (d) => {
          if (off) return
          setData(d)
          setProblem(null)
        },
        (e) => !off && setProblem(e instanceof ApiError && e.kind === 'not-set-up' ? 'missing' : 'network'),
      )
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS * 3)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, secret, room?.state.askNumber])

  if (!room || !asked) return null
  if (!live || room.state.lost) {
    return (
      <p className="lesson-muted" role="status" data-testid="scores-none">
        No scores: phone voting is not running{room.state.lost ? ' (no connection)' : ''}. Hand counts carry no {ASK_WORDS.many}.
      </p>
    )
  }
  if (!room.state.askNumber) {
    return (
      <p className="lesson-muted" role="status" data-testid="scores-none">
        No scores: this room did not ask for {ASK_WORDS.many}
        {room.numbersNote === 'missing' ? ` (run supabase/${ASK_WORDS.sql} in Supabase first)` : ''}.
      </p>
    )
  }
  // a student number on two phones is one student; two phones with one nickname are two people
  const numbers = !data ? 0 : ASK_MODE === 'number' ? new Set(data.devices.map((d) => d.number)).size : data.devices.length
  const download = async () => {
    setBusy(true)
    try {
      const d = (await readScores(code!, secret!)) ?? data
      if (!d) return
      setData(d)
      downloadText(scoresFileName(code!), scoresCsv(items, computeScores(items, d)))
    } catch (e) {
      setProblem(e instanceof ApiError && e.kind === 'not-set-up' ? 'missing' : 'network')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="lesson-scores" data-testid="scores-block">
      <span data-testid="scores-count">
        {numbers.toLocaleString('en-US')} {numbers === 1 ? ASK_WORDS.one : ASK_WORDS.many}
      </span>
      <button className="btn" onClick={() => void download()} disabled={busy || numbers === 0} data-testid="scores-download" title={ASK_WORDS.csvTitle}>
        Download scores
      </button>
      {ASK_MODE === 'nickname' && (
        <button className="btn btn-primary" onClick={() => setPodium(!podium)} aria-expanded={podium} data-testid="top-toggle">
          {podium ? 'Hide top 3' : 'Show top 3'}
        </button>
      )}
      {problem && (
        <span className="lesson-muted" role="status" data-testid="scores-problem">
          {problem === 'missing' ? 'Scores need supabase/0007 in Supabase.' : 'Could not read the scores (no connection?). Try again.'}
        </span>
      )}
      {podium && <Podium rows={data ? computeScores(items, data) : null} />}
    </div>
  )
}

const PLACE = ['1st', '2nd', '3rd']
/** names shown for one place before "and N more": a big tie must not push the slide off the screen */
const PODIUM_NAMES = 6

function Podium({ rows }: { rows: ScoreRow[] | null }) {
  const places = rows ? topThree(rows) : []
  if (places.length === 0) {
    return (
      <p className="lesson-podium-none" role="status" data-testid="top-none">
        {!rows ? 'Reading the scores…' : rows.length === 0 ? 'Nobody has picked a nickname yet.' : 'No correct answers yet, so no top 3.'}
      </p>
    )
  }
  // equal on correct but on different places: only the time of the answers set them apart
  const byTime = places.some((p, i) => i > 0 && places[i - 1].correct === p.correct)
  return (
    <div className="lesson-podium" data-testid="top-three">
      <ol>
        {places.map((p, i) => (
          <li key={i} data-testid="top-place">
            <b>{PLACE[p.place - 1]}</b>
            <span className="lesson-podium-names">
              {p.names.slice(0, PODIUM_NAMES).map((n, k) => (
                <span key={k}>
                  {k > 0 && ', '}
                  <bdi>{n}</bdi>
                </span>
              ))}
              {p.names.length > PODIUM_NAMES && ` and ${p.names.length - PODIUM_NAMES} more`}
            </span>
            <span className="lesson-muted">
              {p.correct} correct{p.names.length > 1 ? ' · tied' : ''}
            </span>
          </li>
        ))}
      </ol>
      {byTime && <p className="lesson-muted">Equal on correct answers: the faster answers come first.</p>}
    </div>
  )
}
