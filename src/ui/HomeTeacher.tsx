// The lecturer's page (`#home=<CODE>&key=<uuid>`): live counts, score distribution, per-question share with the common mistakes,
// topics to practise, CSV and closing. Polls home_stats every 10 s while the tab is visible; on a lost connection it keeps the last
// numbers and says "Reconnecting…". The key is the only password: it is kept in "My tests" (lab.homeTests) when the browser allows.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REVEAL_MODES, setReveal, testStatus, type HomeStats, type RevealMode } from '../core/homeApi'
import { ApiError } from '../core/voteApi'
import { formatDeadline } from '../core/homeDeadline'
import { homeUrl } from '../core/homeLink'
import { loadMyTests, rememberTest } from '../core/homeLocal'
import { ago, averageScore, duration, gradebookCsv, practiceLink, questionViews, sameNames, sortQuestions, toCsv, topicsToPractise, type QuestionOrder, type QuestionView } from '../core/homeStats'
import { loadTeacher, setClosed, type TeacherLoad } from '../core/homeTeacher'
import { safeStore } from '../core/voteStorage'
import { homeSet } from '../data/homework'
import { CopyButton } from './HomeParts'
import { QrCode } from './QrCode'

const store = safeStore(() => localStorage)
const base = () => location.origin + location.pathname
export const POLL_MS = 10_000
const pct = (x: number) => `${Math.round(x * 100)}%`
const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`

function Updated({ at, reconnecting }: { at: number; reconnecting: boolean }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <span className="hw-muted" role="status">
      updated {ago(Date.now() - at)}
      {reconnecting && <b className="hw-warn-inline"> · Reconnecting…</b>}
    </span>
  )
}

function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Histogram({ dist }: { dist: HomeStats['distribution'] }) {
  const max = Math.max(1, ...dist.map((d) => d.students))
  return (
    <div className="hw-hist" role="img" aria-label={'Score distribution: ' + dist.map((d) => `${d.score} right: ${plural(d.students, 'student')}`).join(', ')}>
      {dist.map((d) => (
        <div key={d.score}>
          <em>{d.students}</em>
          <i style={{ height: `${(d.students / max) * 100}%` }} />
          <span>{d.score}</span>
        </div>
      ))}
    </div>
  )
}

function QuestionCard({ v }: { v: QuestionView }) {
  return (
    <div className="hw-qs" data-testid={`tq-${v.key}`}>
      <div className="hw-qhead">
        <b>Q{v.no}</b>
        <span className="hw-tag cnt">{v.topic}</span>
        {!v.scored && <span className="hw-tag">Self-check, not in the score</span>}
        <span className="hw-qshare">{v.share === null ? '—' : pct(v.share)}</span>
      </div>
      <div className="hw-meter" aria-hidden="true"><i style={{ width: v.share === null ? 0 : pct(v.share) }} /></div>
      <div className="hw-muted hw-note">{v.n === 0 ? 'Nobody has answered this question yet.' : `${pct(v.share ?? 0)} right on the first attempt · n = ${v.n} (${v.right} right)`}</div>
      {(v.pastedShare !== null || v.medianS !== null) && (
        <div className="hw-muted hw-note" data-testid={`tsig-${v.key}`}>
          {v.pastedShare !== null && <span title="The editor saw that most of the query was pasted. A signal, not a verdict: a student may paste a query of their own.">{pct(v.pastedShare)} pasted{v.pastedN < v.n ? ` (of ${v.pastedN} answers with the signal)` : ''}</span>}
          {v.pastedShare !== null && v.medianS !== null && ' · '}
          {v.medianS !== null && <span title="Counted from the moment a student opened the test, so the questions before this one are included. Not the time spent on this question alone.">median {duration(v.medianS)} from opening the test to this answer</span>}
        </div>
      )}
      {v.wrong.length > 0 && (
        <details className="hw-mist">
          <summary>Common mistakes</summary>
          <ol>
            {v.wrong.map((w, i) => (
              <li key={i}>
                <b>{w.count}×</b> {w.sql !== null || w.label.includes('\n') ? <pre>{w.sql ?? w.label}</pre> : <code>{w.label}</code>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  )
}

export function TeacherView({ code, secret, fetcher }: { code: string; secret: string; fetcher?: typeof fetch }) {
  const [load, setLoad] = useState<TeacherLoad | null>(null)
  const [stats, setStats] = useState<HomeStats | null>(null)
  const [at, setAt] = useState(0)
  const [lost, setLost] = useState(false)
  const [order, setOrder] = useState<QuestionOrder>('order')
  const [busy, setBusy] = useState(false)
  const [closeErr, setCloseErr] = useState('')
  const [confirming, setConfirming] = useState(false)
  // when students may see the right answers: null = not read yet, undefined = the server has no such setting (0005 not run)
  const [rule, setRule] = useState<RevealMode | undefined | null>(null)
  const [ruleMsg, setRuleMsg] = useState('')
  const [kept, setKept] = useState(true)
  const inFlight = useRef(false)
  const closing = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const r = await loadTeacher(code, secret, fetcher)
      if (r.kind === 'ok') {
        setStats(r.stats)
        setAt(Date.now())
        setLost(false)
        setLoad(r)
      } else if (r.kind === 'offline') {
        setLost(true)
        setLoad((old) => old ?? r)
      } else setLoad(r)
    } finally {
      inFlight.current = false
    }
  }, [code, secret, fetcher])

  useEffect(() => {
    void refresh()
    const poll = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const t = setInterval(poll, POLL_MS)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [refresh])

  useEffect(() => {
    let live = true
    testStatus(code, fetcher).then((st) => live && setRule(st ? st.reveal : undefined)).catch(() => undefined)
    return () => {
      live = false
    }
  }, [code, fetcher])

  async function changeRule(m: RevealMode) {
    const before = rule
    setRule(m)
    setRuleMsg('')
    try {
      const r = await setReveal(code, secret, m, fetcher)
      if (r !== 'ok') {
        setRule(before)
        setRuleMsg("The server doesn't know this key any more, so the setting was not changed.")
      }
    } catch (e) {
      setRule(before)
      setRuleMsg(e instanceof ApiError && e.kind === 'not-set-up' ? 'This setting needs the server update supabase/0005_homework_reveal.sql, which has not been run yet.' : 'No connection: the setting was not changed. Try again.')
    }
  }

  // the key goes into "My tests" once it has opened the test
  useEffect(() => {
    if (!stats) return
    const have = loadMyTests(store).find((t) => t.code === code)
    const ok = rememberTest(store, { code, secret, title: stats.title, set: stats.set, createdAt: have?.createdAt ?? Date.now(), closesAt: stats.closes_at })
    setKept(ok && store.persistent())
  }, [code, secret, stats?.title, stats?.set, stats?.closes_at]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = useMemo(() => (stats ? homeSet(stats.set) : null), [stats])
  const views = useMemo(() => (stats ? questionViews(stats, set) : []), [stats, set])
  const shown = useMemo(() => sortQuestions(views, order), [views, order])
  const avg = useMemo(() => (stats ? averageScore(stats) : null), [stats])
  const topics = useMemo(() => topicsToPractise(views, set), [views, set])
  const twins = useMemo(() => (stats ? sameNames(stats) : []), [stats])
  const scoredCount = stats?.scored.length ?? 0

  const studentUrl = homeUrl(base(), code)

  if (!stats) {
    const msg =
      load === null
        ? { h: 'Loading the results…', p: '' }
        : load.kind === 'wrong-key'
          ? { h: "This key doesn't open this test", p: "The code is right but the key in the address is not the one of this test. Open the lecturer's link you saved when you made the test, or the one in \"My tests\" in the browser where you made it." }
          : load.kind === 'unknown'
            ? { h: 'No test with this code', p: 'The test may have been deleted (30 days after it closes) or the code is mistyped. Check the link.' }
            : load.kind === 'not-set-up'
              ? { h: 'The test service is not set up yet', p: 'The project owner has to run supabase/0004_homework.sql.' }
              : { h: 'No connection to the server', p: 'Check the network. This page tries again every 10 seconds, or press the button.' }
    return (
      <div className="hw-narrow">
        <div className="hw-card" role={load?.kind === 'offline' ? 'alert' : undefined}>
          <span className="hw-tag">Lecturer</span>
          <h1 style={{ marginTop: 8 }}>{msg.h}</h1>
          {msg.p && <p>{msg.p}</p>}
          {(load?.kind === 'offline' || load?.kind === 'not-set-up') && <button className="hw-btn primary" onClick={() => void refresh()}>Try again</button>}
        </div>
      </div>
    )
  }

  const expired = stats.closes_at !== '' && Date.parse(stats.closes_at) <= Date.now()
  const status = stats.closed ? (expired ? 'Ended' : 'Closed') : 'Open'
  const until = stats.closes_at ? formatDeadline(stats.closes_at) : ''

  async function toggle() {
    if (closing.current || !stats) return
    closing.current = true // a second click before the screen redraws is ignored too
    setConfirming(false)
    setBusy(true)
    setCloseErr('')
    const r = await setClosed(code, secret, !stats.closed, fetcher)
    if (r === 'offline') setCloseErr('No connection: the test was not changed. Try again.')
    else if (r === 'unknown') setCloseErr("The server doesn't know this key any more.")
    await refresh()
    closing.current = false
    setBusy(false)
  }

  return (
    <div className="hw-wide" data-testid="teacher">
      <div className="hw-card">
        <div className="hw-row" style={{ justifyContent: 'space-between' }}>
          <span>
            <span className="hw-tag">Lecturer</span>{' '}
            <span className={`hw-tag ${stats.closed ? '' : 'cnt'}`} data-testid="status">{status}{until ? `, ${stats.closed ? 'last day was' : 'until'} ${until}` : ''}</span>
          </span>
          <Updated at={at} reconnecting={lost} />
        </div>
        <h1 style={{ marginTop: 8 }}>{stats.title}</h1>
        <div className="hw-tlinks">
          <div>
            <label>Students' link</label>
            <code>{studentUrl}</code>
            <div className="hw-row">
              <CopyButton text={studentUrl} label="Copy students' link" />
              <button className="hw-btn" data-testid="toggle" disabled={busy || (stats.closed && expired)} onClick={() => (stats.closed ? void toggle() : setConfirming(true))}>
                {busy ? 'Working…' : stats.closed ? 'Reopen test' : 'Close test'}
              </button>
            </div>
            {confirming && !stats.closed && (
              <div className="hw-confirm" role="alertdialog" aria-label="Close the test?" data-testid="confirm">
                <span>Students won't be able to submit. Close?</span>
                <button className="hw-btn" data-testid="confirm-close" disabled={busy} onClick={() => void toggle()}>Close the test</button>
                <button className="hw-btn" data-testid="cancel-close" onClick={() => setConfirming(false)}>Keep it open</button>
              </div>
            )}
            {closeErr && <div className="hw-warn" role="alert">{closeErr}</div>}
            {stats.closed && expired && <p className="hw-note">The last day has passed, so the test cannot be reopened. Make a new one.</p>}
          </div>
          <QrCode text={studentUrl} size={120} label="QR code of the students' link" />
        </div>
        <label className="hw-field" style={{ marginTop: 14 }}>
          <span>Show correct answers to students</span>
          <select className="hw-select" data-testid="reveal-rule" value={rule ?? 'close'} disabled={rule === null || rule === undefined} onChange={(e) => void changeRule(e.target.value as RevealMode)}>
            {REVEAL_MODES.map((m) => <option key={m.mode} value={m.mode}>{m.label}</option>)}
          </select>
        </label>
        <p className="hw-opt-note">{rule === undefined ? 'Not available yet: the project owner has to run supabase/0005_homework_reveal.sql. Until then students see whether they were right and why, but never the right answer.' : (REVEAL_MODES.find((m) => m.mode === rule)?.note ?? '') + ' Students always see whether they were right and why.'}</p>
        {ruleMsg && <div className="hw-warn" role="alert">{ruleMsg}</div>}
        {!kept && <div className="hw-warn">This browser would not keep the list "My tests", so keep your lecturer's link somewhere safe.</div>}
      </div>

      {stats.started === 0 ? (
        <div className="hw-card" data-testid="no-answers">
          <h2>No answers yet</h2>
          <p>{plural(stats.students, 'student')} opened the test so far, none has answered. Send the link above; this page updates by itself.</p>
          <div className="hw-row"><button className="hw-btn" data-testid="gradebook-empty" onClick={() => downloadCsv(`homework-${code}-gradebook.csv`, gradebookCsv(stats, set))}>Download gradebook CSV</button></div>
        </div>
      ) : (
        <>
          <div className="hw-facts" data-testid="facts">
            <div><b>{stats.started}</b><span>started</span></div>
            <div><b>{stats.finished}</b><span>finished all {scoredCount} scored questions</span></div>
            <div><b>{avg ? `${avg.mean.toFixed(1)} / ${scoredCount}` : '—'}</b><span>{avg ? `average score of the ${avg.students} who started; a question left blank counts as 0` : 'average score'}</span></div>
          </div>
          <div className="hw-card">
            <h2>Score distribution</h2>
            <p className="hw-note">Students by number of scored questions right on the first attempt (of {scoredCount}).</p>
            <Histogram dist={stats.distribution} />
          </div>
        </>
      )}

      {twins.length > 0 && (
        <div className="hw-card" data-testid="same-names">
          <h2>Same name, different browsers</h2>
          <p className="hw-note">Each browser counts as a student of its own in the numbers above. A second device or a private window gives a second one; so do two students with one name. The id is the start of each browser's random code, also in the CSV.</p>
          <ul className="hw-rev">
            {twins.map((g) => (
              <li key={g.students.join()}>
                <span><b>{g.name}</b> <span className="hw-muted">({plural(g.students.length, 'browser')})</span></span>
                <span className="mono">{g.students.join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="hw-card">
        <div className="hw-row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Questions</h2>
          <label className="hw-sort">Sort{' '}
            <select value={order} onChange={(e) => setOrder(e.target.value as QuestionOrder)}>
              <option value="order">In test order</option>
              <option value="hard">Hardest first</option>
            </select>
          </label>
        </div>
        <div className="hw-qlist">{shown.map((v) => <QuestionCard key={v.key} v={v} />)}</div>
      </div>

      {topics.length > 0 && (
        <div className="hw-card" data-testid="practice-topics">
          <h2>Practice these topics</h2>
          <p className="hw-note">The three topics with the lowest share of right first attempts. Each link opens the matching practice section in Lab.</p>
          <ul className="hw-rev">
            {topics.map((t) => (
              <li key={t.topic}><span>{t.topic} <span className="hw-muted">({pct(t.share)} right, {plural(t.n, 'answer')})</span></span><a href={base() + practiceLink(t)} target="_blank" rel="noopener">Practice →</a></li>
            ))}
          </ul>
        </div>
      )}

      <div className="hw-card">
        <h2>Download</h2>
        <p className="hw-note"><b>Gradebook:</b> one line per student: name, id, whether the name is used in another browser, opened, started or finished, score, pasted answers, retries, and a column per question (1 right, 0 wrong, empty not answered; the first answer counts).{stats.roster ? '' : ' Students who opened the test and sent nothing appear after the server update supabase/0006_homework_ids.sql.'}</p>
        <p className="hw-note"><b>All answers:</b> one line per student and question: name, id, question, topic, answer, right or wrong, time, retries.</p>
        <p className="hw-note">Both open in Excel with accents intact; the columns are separated by semicolons, as Excel in Portugal expects.</p>
        <div className="hw-row">
          <button className="hw-btn primary" data-testid="gradebook" onClick={() => downloadCsv(`homework-${code}-gradebook.csv`, gradebookCsv(stats, set))}>Download gradebook CSV</button>
          <button className="hw-btn" disabled={stats.rows.length === 0} onClick={() => downloadCsv(`homework-${code}.csv`, toCsv(stats, set))}>Download all answers CSV</button>
        </div>
      </div>
    </div>
  )
}
