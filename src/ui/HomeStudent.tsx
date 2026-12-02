// A student's homework test (`#home=<CODE>`): the server judges every answer (supabase/0004_homework.sql), this page shows the
// question with the demo tables beside it, runs the student's own queries in the browser (DuckDB, SELECT only), keeps the answers
// in localStorage so a closed tab can be resumed, and queues an answer when there is no network instead of guessing a verdict.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { compareRows, describeDiff, type RowDiff } from '../core/homeCompare'
import { formatDeadline } from '../core/homeDeadline'
import { fetchReveal, joinTest, testStatus, HOME_LIMITS, type HomeAnswer, type HomeReveal, type TestStatus } from '../core/homeApi'
import { flushQueue, loadLocal, saveLocal, sendAnswer, type HomeLocal } from '../core/homeLocal'
import { insertChip, pastedMostly, type Sel } from '../core/homeChips'
import { resultHash } from '../core/homeNormalize'
import { labQueriesHash, plainTopic, practiceHash, scoreOf, topicsToPractise } from '../core/homeResult'
import { ApiError } from '../core/voteApi'
import { safeStore } from '../core/voteStorage'
import { LETTERS } from '../core/homeKey'
import { homeSet } from '../data/homework'
import type { ChoiceQuestion, GapQuestion, HomeQuestion, HomeSet, WriteQuestion } from '../data/homework/types'
import { HomeRunError, engineFailed, runHomeQuery, warmUp, type HomeResult } from './homeRun'
import { QueryChips, ResultTable, SqlBlock, SqlText, TablesFor } from './HomeParts'

const store = safeStore(() => localStorage)
const statusKey = (code: string) => `lab.home.${code}.status`
const base = () => location.origin + location.pathname

type View = 'intro' | 'q' | 'end'
type Patch = Partial<Draft> | ((cur: Draft) => Partial<Draft>)

interface Draft {
  sel: number | null
  gaps: string[]
  text: string
  /** write: the longest single paste into the box, in characters (0 after the box was emptied) */
  paste?: number
}

/** A trial run of a query to write: shown under the box, never sent (Run; Submit answer is what counts). */
interface Trial {
  running?: boolean
  res?: HomeResult
  err?: string
  /** the text that was run, to say when the box no longer holds it */
  text?: string
}

/** What the page worked out about an attempt in this session (kept only in memory; a reload shows the verdict and the reason, not the output). */
interface Detail {
  err?: string
  res?: HomeResult
  mine?: HomeResult
  exp?: HomeResult
  diff?: { d: RowDiff; text: string }
  /** a problem that stopped the attempt before it was sent: nothing went to the server */
  problem?: string
  /** the output could not be produced (the engine did not load): the verdict still stands */
  noOutput?: boolean
}

const fillTpl = (tpl: string, g: readonly string[]) => tpl.replace('{0}', g[0] ?? '').replace('{1}', g[1] ?? '')
const gapsOf = (q: GapQuestion): number => q.accept.length
const emptyDraft = (q: HomeQuestion): Draft => ({ sel: null, gaps: Array.from({ length: q.kind === 'tap' || q.kind === 'type' ? gapsOf(q) : 0 }, () => ''), text: '' })

/** The draft a saved answer stands for (after a reload the locked question shows what was sent). */
function draftFromAnswer(q: HomeQuestion, a: HomeAnswer | undefined): Draft {
  const d = emptyDraft(q)
  if (a === undefined) return d
  if (q.kind === 'choice' && typeof a === 'string') d.sel = LETTERS.indexOf(a as (typeof LETTERS)[number])
  else if ((q.kind === 'tap' || q.kind === 'type') && Array.isArray(a)) d.gaps = [...a]
  else if (q.kind === 'write' && typeof a === 'object' && !Array.isArray(a)) d.text = a.sql
  return d
}

const ORDER_WHY = 'The rows are right, but they are in another order than the question asks. Check ORDER BY: ascending is the default, DESC reverses it, and a second column breaks ties.'

/** Why an attempt is right or wrong, from what was sent (no engine needed). */
function reasonFor(q: HomeQuestion, answer: HomeAnswer, correct: boolean, stored?: string): { why: string; err?: string } {
  if (q.kind === 'choice') {
    const i = LETTERS.indexOf(answer as (typeof LETTERS)[number])
    return { why: (q.whys[i] ?? '') + (correct ? '' : ' ' + q.idea), err: q.errs[i] ?? undefined }
  }
  if (q.kind === 'write') {
    const sql = typeof answer === 'object' && !Array.isArray(answer) ? answer.sql : ''
    if (correct) return { why: q.whyOk }
    // the trap the result matched (or the order), found in this browser when the answer was sent, comes first
    return { why: (stored ?? q.hints?.find((h) => h.test.test(sql))?.why ?? q.whyWrong) + (stored ? '' : ' ' + q.idea) }
  }
  const ex = q.explain(answer as string[])
  return { why: ex.why + (correct || ex.err || q.kind === 'tap' ? '' : ' ' + q.idea), err: ex.err }
}

/** The right answer of a question, as the server allowed it (a letter or the words of the gaps) or, for a query to write, the reference query of the set. */
function RightView({ q, reveal }: { q: HomeQuestion; reveal: HomeReveal }) {
  const a = reveal.answers[q.key]
  if (q.kind === 'write') return <><div className="hw-cap">A query that gives the expected result</div><SqlBlock text={q.reference} /></>
  if (q.kind === 'choice' && typeof a === 'string') {
    const i = LETTERS.indexOf(a as (typeof LETTERS)[number])
    return <><p className="hw-note"><b>Right answer: {a}</b></p>{q.sqls[i] && <SqlBlock text={q.sqls[i]} />}</>
  }
  if (Array.isArray(a)) return <><p className="hw-note"><b>Right answer: {a.join(', ')}</b></p><SqlBlock text={fillTpl(q.kind === 'tap' || q.kind === 'type' ? q.tpl : '', a)} /></>
  return null
}

/** All the right answers, shown once the server lets this browser see them. */
function RevealList({ set, reveal }: { set: HomeSet; reveal: HomeReveal | null }) {
  if (!reveal?.allowed) return null
  return (
    <details className="hw-reveal" open>
      <summary>Right answers</summary>
      {set.questions.map((q, i) => (
        <div key={q.key} className="hw-revq">
          <h4>{i + 1}. {plainTopic(q.topic)}</h4>
          <RightView q={q} reveal={reveal} />
        </div>
      ))}
    </details>
  )
}

export function StudentTest({ code }: { code: string }) {
  const [status, setStatus] = useState<TestStatus | 'loading' | 'unknown' | 'offline' | 'not-set-up'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setStatus('loading')
    testStatus(code)
      .then((s) => {
        if (!live) return
        if (!s) return setStatus('unknown')
        try {
          store.set(statusKey(code), JSON.stringify(s))
        } catch {
          /* nothing */
        }
        setStatus(s)
      })
      .catch((e) => {
        if (!live) return
        if (e instanceof ApiError && e.kind === 'not-set-up') return setStatus('not-set-up')
        // no connection: a test opened before can still be answered from this device (the answers wait in the queue)
        try {
          const cached = JSON.parse(store.get(statusKey(code)) ?? 'null') as TestStatus | null
          if (cached && typeof cached.title === 'string' && typeof cached.set === 'string') return setStatus(cached)
        } catch {
          /* nothing */
        }
        setStatus('offline')
      })
    return () => {
      live = false
    }
  }, [code, attempt])

  if (status === 'loading') return <Note title="Opening the test…" text="" busy />
  if (status === 'unknown')
    return (
      <Note title="This test was not found" text={`There is no test with the code ${code}. It may have been deleted (tests are kept for a while after they close), or the link is mistyped. Ask your lecturer for the link again.`} labLink />
    )
  if (status === 'not-set-up') return <Note title="The test service is not ready" text="This homework needs a service that has not been switched on yet. Try again later or tell your lecturer." labLink />
  if (status === 'offline')
    return (
      <Note title="No connection" text="The test could not be opened because there is no connection to the server. Check the network and try again.">
        <button className="hw-btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </Note>
    )
  const set = homeSet(status.set)
  if (!set) return <Note title="This test needs a newer Lab" text={`The test uses a question set (${status.set}) this version of Lab does not have. Reload the page; if it stays, tell your lecturer.`} labLink />
  return <Runner code={code} status={status} set={set} />
}

function Note({ title, text, labLink, busy, children }: { title: string; text: string; labLink?: boolean; busy?: boolean; children?: React.ReactNode }) {
  return (
    <div className="hw-narrow">
      <div className="hw-card" role={busy ? 'status' : undefined}>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {children}
        {labLink && (
          <p>
            <a className="hw-link" href={base()}>Open Quaera Lab</a>
          </p>
        )}
      </div>
    </div>
  )
}

function Runner({ code, status, set }: { code: string; status: TestStatus; set: HomeSet }) {
  const [local, setLocalState] = useState<HomeLocal>(() => loadLocal(store, code))
  const localRef = useRef(local)
  const [closed, setClosed] = useState(status.closed)
  const [full, setFull] = useState(false)
  const [view, setView] = useState<View>('intro')
  const [cur, setCur] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [retrying, setRetrying] = useState<Record<string, boolean>>({})
  const [details, setDetails] = useState<Record<string, Detail>>({})
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const [notice, setNotice] = useState<Record<string, string>>({})
  const [trials, setTrials] = useState<Record<string, Trial>>({})
  const trying = useRef(new Set<string>())
  const [kept, setKept] = useState(true)
  const [online, setOnline] = useState(typeof navigator === 'undefined' || navigator.onLine !== false)
  const inflight = useRef(new Set<string>())
  const refs = useRef<Record<string, HomeResult | null>>({})
  const traps = useRef<Record<string, string[]>>({})
  const [labHash, setLabHash] = useState<string | null>(null)
  const [reveal, setReveal] = useState<HomeReveal | null>(null)

  const commit = useCallback(
    (next: HomeLocal) => {
      localRef.current = next
      setLocalState(next)
      setKept(saveLocal(store, code, next) && store.persistent())
    },
    [code],
  )
  // save once on arrival: it makes the token, so the same browser is the same student tomorrow
  useEffect(() => {
    setKept(saveLocal(store, code, localRef.current) && store.persistent())
  }, [code])

  // the queue goes out when the page opens, when the browser says it is online again, and every 20 s while something waits
  const flushing = useRef(false)
  const flush = useCallback(async () => {
    if (flushing.current || localRef.current.queue.length === 0) return
    flushing.current = true
    try {
      const r = await flushQueue(code, localRef.current)
      commit(r.local)
      if (r.closed) setClosed(true)
    } finally {
      flushing.current = false
    }
  }, [code, commit])
  useEffect(() => {
    const on = () => {
      setOnline(true)
      void flush()
    }
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    void flush()
    const t = setInterval(() => void flush(), 20_000)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      clearInterval(t)
    }
  }, [flush])

  // the engine warms up while the student reads the introduction
  useEffect(() => {
    if (!closed) warmUp().catch(() => undefined)
  }, [closed])

  const questions = set.questions
  const q = questions[cur]
  const score = scoreOf(set, local)
  const answered = questions.filter((x) => local.first[x.key] !== undefined).length
  const waiting = (key: string) => local.queue.some((w) => w.q === key)

  // The right answers are the server's to give (home_answers_reveal): asked when a rule could allow them, never guessed. Before
  // supabase/0005 is run the test has no rule, nothing is asked and nothing is shown.
  const rule = status.reveal
  const scoredDone = set.questions.every((x) => !x.scored || local.first[x.key] !== undefined)
  useEffect(() => {
    if (!rule || rule === 'never') return
    if (rule === 'close' && !closed) return
    if (rule === 'finish' && !scoredDone && !closed) return
    let live = true
    fetchReveal(code, local.token)
      .then((r) => live && setReveal(r))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [code, rule, closed, scoredDone, view, local.token])

  useEffect(() => {
    if (view !== 'end') return
    let live = true
    void labQueriesHash(set, local).then((h) => live && setLabHash(h))
    return () => {
      live = false
    }
  }, [view, set, local])

  // the drafts live in a ref as well, so two quick taps never work from a stale render
  const draftsRef = useRef(drafts)
  const draftOf = (x: HomeQuestion): Draft => draftsRef.current[x.key] ?? draftFromAnswer(x, local.answers[x.key]?.answer ?? local.queue.find((w) => w.q === x.key)?.answer)
  const patchDraft = (x: HomeQuestion, p: Patch) => {
    const cur = draftOf(x)
    draftsRef.current = { ...draftsRef.current, [x.key]: { ...cur, ...(typeof p === 'function' ? p(cur) : p) } }
    setDrafts(draftsRef.current)
  }
  const go = (i: number) => {
    setCur(i)
    setView('q')
    window.scrollTo?.({ top: 0 })
    document.querySelector('.hw-root')?.scrollTo?.({ top: 0 })
  }

  async function start() {
    const next = { ...localRef.current, name: localRef.current.name.trim().slice(0, HOME_LIMITS.nameChars) }
    commit(next)
    if (!next.joined && !closed) {
      try {
        const r = await joinTest(code, next.token, next.name)
        if (r === 'ok') commit({ ...localRef.current, joined: true })
        else if (r === 'closed') setClosed(true)
        else if (r === 'full') setFull(true)
        if (r !== 'ok') return
      } catch {
        // no connection or no service: go on, the answers wait on this device and join later
      }
    }
    const firstOpen = questions.findIndex((x) => localRef.current.first[x.key] === undefined)
    go(firstOpen < 0 ? 0 : firstOpen)
  }

  async function submit(x: HomeQuestion) {
    if (inflight.current.has(x.key) || trying.current.has(x.key) || closed || full) return
    const d = draftOf(x)
    let answer: HomeAnswer
    let sql = ''
    const detail: Detail = {}
    let why: string | undefined
    inflight.current.add(x.key)
    setBusy((b) => ({ ...b, [x.key]: true }))
    setNotice((n) => ({ ...n, [x.key]: '' }))
    try {
      if (x.kind === 'choice') {
        if (d.sel === null) return
        answer = LETTERS[d.sel]
        sql = x.sqls[d.sel]
        detail.err = x.errs[d.sel] ?? undefined
        if (!detail.err) await showOutput(sql, detail)
      } else if (x.kind !== 'write') {
        if (d.gaps.length !== gapsOf(x) || d.gaps.some((g) => g.trim() === '')) return
        answer = d.gaps.map((g) => g.replace(/\s+/g, ' ').trim())
        sql = fillTpl(x.tpl, answer)
        detail.err = x.explain(answer).err
        if (!detail.err) await showOutput(sql, detail)
      } else {
        const text = d.text
        if (text.trim() === '') return
        if (text.length > HOME_LIMITS.sqlChars) {
          setDetails((m) => ({ ...m, [x.key]: { problem: `The query is longer than ${HOME_LIMITS.sqlChars} characters. Shorten it.` } }))
          return
        }
        let mine: HomeResult
        try {
          mine = await runHomeQuery(text)
        } catch (e) {
          const msg = e instanceof HomeRunError ? e.message : String(e)
          // nothing is sent: a query that did not run is not an answer
          setDetails((m) => ({ ...m, [x.key]: { problem: msg, err: e instanceof HomeRunError && e.problem === 'sql' ? msg : undefined } }))
          return
        }
        answer = { sql: text, hash: await resultHash(mine, x.ordered), pasted: pastedMostly(d.paste ?? 0, text.trim().length) }
        sql = text
        detail.mine = mine
        const exp = await reference(x)
        if (exp) {
          detail.exp = exp
          const dd = compareRows(mine, exp, x.ordered)
          detail.diff = { d: dd, text: describeDiff(mine, exp, dd) }
          if (dd.orderOnly) why = ORDER_WHY
        }
        if (!detail.diff?.d.same) why = (await trapWhy(x, answer.hash)) ?? why
      }
      const r = await sendAnswer(code, localRef.current, x.key, answer, sql)
      commit(r.local)
      const o = r.outcome
      if (o.kind === 'result' || o.kind === 'queued') setTrials((m) => ({ ...m, [x.key]: {} }))
      if (o.kind === 'result') {
        const a = r.local.answers[x.key]
        if (why && a && !a.correct) commit({ ...r.local, answers: { ...r.local.answers, [x.key]: { ...a, why } } })
        setRetrying((m) => ({ ...m, [x.key]: false }))
        setDetails((m) => ({ ...m, [x.key]: detail }))
      } else if (o.kind === 'queued') {
        setRetrying((m) => ({ ...m, [x.key]: false }))
        setDetails((m) => ({ ...m, [x.key]: detail }))
      } else if (o.kind === 'not-set-up') setNotice((n) => ({ ...n, [x.key]: 'The test service is not ready yet, so nothing was sent. Try again later.' }))
      else if (o.error === 'closed' || o.error === 'unknown') setClosed(true)
      else if (o.error === 'full') setFull(true)
      else if (o.error === 'limit') setNotice((n) => ({ ...n, [x.key]: `You used all ${HOME_LIMITS.retries} retries on this question. Go on to the next one.` }))
      else setNotice((n) => ({ ...n, [x.key]: 'This answer could not be sent. Reload the page and try again.' }))
    } finally {
      inflight.current.delete(x.key)
      setBusy((b) => ({ ...b, [x.key]: false }))
    }
  }

  /** Run: the student's query runs here and its output (or error) is shown; nothing is sent and no attempt is used. */
  async function tryRun(x: WriteQuestion) {
    if (trying.current.has(x.key) || inflight.current.has(x.key)) return
    const text = draftOf(x).text
    if (text.trim() === '') return
    if (text.length > HOME_LIMITS.sqlChars) {
      setTrials((m) => ({ ...m, [x.key]: { err: `The query is longer than ${HOME_LIMITS.sqlChars} characters. Shorten it.`, text } }))
      return
    }
    trying.current.add(x.key)
    setTrials((m) => ({ ...m, [x.key]: { ...m[x.key], running: true } }))
    try {
      const res = await runHomeQuery(text)
      setTrials((m) => ({ ...m, [x.key]: { res, text } }))
    } catch (e) {
      setTrials((m) => ({ ...m, [x.key]: { err: e instanceof HomeRunError ? e.message : String(e), text } }))
    } finally {
      trying.current.delete(x.key)
    }
  }

  async function showOutput(sql: string, detail: Detail) {
    if (engineFailed()) {
      detail.noOutput = true
      return
    }
    try {
      detail.res = await runHomeQuery(sql)
    } catch (e) {
      // the verdict does not depend on the output; a failing demo query only shows no table
      detail.noOutput = true
      if (e instanceof HomeRunError && e.problem === 'sql') detail.err ??= e.message
    }
  }

  /** The reason of the first trap whose result has the same fingerprint as the student's (the traps run here, once per question). */
  async function trapWhy(x: WriteQuestion, hash: string): Promise<string | undefined> {
    if (!x.traps?.length) return undefined
    if (!(x.key in traps.current)) {
      const hashes: string[] = []
      for (const t of x.traps) {
        try {
          hashes.push(await resultHash(await runHomeQuery(t.sql), x.ordered))
        } catch {
          hashes.push('')
        }
      }
      traps.current[x.key] = hashes
    }
    const i = traps.current[x.key].indexOf(hash)
    return i >= 0 ? x.traps[i].why : undefined
  }

  async function reference(x: WriteQuestion): Promise<HomeResult | null> {
    if (x.key in refs.current) return refs.current[x.key]
    try {
      refs.current[x.key] = await runHomeQuery(x.reference)
    } catch {
      refs.current[x.key] = null
    }
    return refs.current[x.key]
  }

  if (full) return <Note title="This test is full" text={`${HOME_LIMITS.browsers} browsers have already taken this test, which is the limit. Ask your lecturer. You can still practise on your own.`}><PracticeLinks set={set} local={local} labHash={labHash} /></Note>

  if (closed)
    return (
      <div className="hw-narrow">
        <div className="hw-card">
          <h1>The lecturer closed this test</h1>
          <p>Answers are no longer counted. {answered > 0 ? `Your result so far: ${score.score} of ${score.total}.` : 'You can still practise the topics.'}</p>
          <PracticeLinks set={set} local={local} labHash={labHash} all />
          <RevealList set={set} reveal={reveal} />
        </div>
      </div>
    )

  const banner = (
    <>
      {!kept && <div className="hw-warn" role="alert">This browser does not keep data for this site, so your progress is lost if you close or reload the page. Finish in one go.</div>}
      {local.queue.length > 0 && <div className="hw-warn" role="status">{local.queue.length} answer{local.queue.length === 1 ? ' is' : 's are'} saved on this device and will be sent when the connection is back{online ? ' (trying now)' : ''}.</div>}
    </>
  )

  if (view === 'intro')
    return (
      <div className="hw-narrow">
        {banner}
        <div className="hw-card">
          <span className="hw-tag">SQL, DBMS course</span>
          <h1 style={{ marginTop: 8 }}>{status.title}</h1>
          <p>
            {questions.length} short questions on the same small shop database (customers, orders, order items, products), in two levels. Next to every question you see the tables it uses. After each answer you see the output of your query, whether it is right, and why.
          </p>
          <div className="hw-facts">
            <div><b>{questions.length}</b><span>questions, two levels</span></div>
            <div><b>no limit</b><span>no timer, your own pace</span></div>
            <div><b>no account</b><span>nothing to install</span></div>
          </div>
          <p className="hw-note">The first answer you submit on each question is the one that counts. You can go back to any question, look again and retry; a retry is not counted. {set.questions.some((x) => !x.scored) && 'The questions marked self-check are for practice and are not scored.'}</p>
          {status.closesAt && formatDeadline(status.closesAt) && <p className="hw-note" data-testid="deadline">You can answer until <b>{formatDeadline(status.closesAt)}</b> (your time).</p>}
          <p className="hw-note" data-testid="not-graded"><b>This is not graded.</b> Your lecturer sees how the group did, not your score, unless you add your name. Answer honestly: it shows which topics to explain again.</p>
          {status.reveal && <p className="hw-note">{status.reveal === 'never' ? 'The right answers are not shown in this test, only whether you were right and why.' : status.reveal === 'finish' ? 'The right answers appear once you have answered every scored question.' : 'The right answers appear once your lecturer closes the test.'}</p>}
          <label className="hw-field">
            <span>Name or student number (your lecturer sees it)</span>
            <input type="text" maxLength={HOME_LIMITS.nameChars} value={local.name} placeholder="optional" onChange={(e) => commit({ ...localRef.current, name: e.target.value })} autoComplete="off" />
          </label>
          <p className="hw-note">Leave it empty to stay anonymous: your lecturer then sees only counts.</p>
          <button className="hw-btn primary" onClick={() => void start()}>{answered > 0 ? `Continue (${answered} of ${questions.length} answered)` : 'Start the test'}</button>
        </div>
      </div>
    )

  if (view === 'end') return <>{banner}<End set={set} local={local} labHash={labHash} reveal={reveal} rule={status.reveal} onGo={go} onBack={() => go(0)} /></>

  const d = draftOf(q)
  const ans = local.answers[q.key]
  const isBusy = !!busy[q.key]
  const wait = waiting(q.key)
  const locked = (!!ans && !retrying[q.key]) || wait
  const detail = details[q.key] ?? {}
  const reason = ans ? reasonFor(q, ans.answer, ans.correct, ans.why) : null
  const level = set.levels.find((l) => l.level === q.level)!

  return (
    <div className="hw-wide">
      {banner}
      <div className="hw-prog">
        <span>Question {cur + 1} of {questions.length}</span>
        <div className="hw-bar" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answered}><i style={{ width: `${(answered / questions.length) * 100}%` }} /></div>
        <span>{answered} answered</span>
      </div>
      <nav className="hw-nav" aria-label="Questions">
        {set.levels.map((l) => (
          <div key={l.level} className="hw-navrow">
            <span className="hw-navlabel">Level {l.level}</span>
            {questions.map((x, k) => x.level === l.level && (
              <button key={x.key} className={`${local.first[x.key] !== undefined || waiting(x.key) ? 'done' : ''} ${k === cur ? 'cur' : ''}`} onClick={() => go(k)} aria-label={`Question ${k + 1}: ${local.first[x.key] !== undefined ? 'answered' : waiting(x.key) ? 'saved, not sent' : 'not answered'}${local.flags[x.key] ? ', flagged' : ''}`}>
                {k + 1}
                {local.flags[x.key] && <span className="fl">⚑</span>}
              </button>
            ))}
          </div>
        ))}
        <small>Green: answered. ⚑ flagged to review. The first answer you submit is the one that counts; going back lets you look again and retry, and a retry is not counted.</small>
      </nav>
      <div className="hw-layout">
        <div>
          <div className="hw-card">
            <div className="hw-qhead">
              <span className="hw-tag">Level {level.level}: {level.title}</span>
              <span className="hw-tag">{q.topic}</span>
              <span className="hw-tag">{kindLabel(q)}</span>
              {!q.scored && <span className="hw-tag">not scored</span>}
              <button className="hw-flag" aria-pressed={!!local.flags[q.key]} onClick={() => commit({ ...local, flags: { ...local.flags, [q.key]: !local.flags[q.key] } })}>⚑ {local.flags[q.key] ? 'Flagged' : 'Flag to review'}</button>
            </div>
            <h2 className="hw-q">{q.text}</h2>
            <QuestionBody set={set} q={q} d={d} locked={locked} busy={isBusy} patch={(p) => patchDraft(q, p)} onSubmit={() => void submit(q)} ans={ans} trial={trials[q.key]} onRun={() => q.kind === 'write' && void tryRun(q)} />
            <details className="hw-tables-narrow">
              <summary>Tables for this question ({q.tables.length})</summary>
              <TablesFor set={set} names={q.tables} />
            </details>
          </div>
          {!!notice[q.key] && <div className="hw-warn" role="alert">{notice[q.key]}</div>}
          {detail.problem && !ans && <ProblemBox detail={detail} />}
          {wait && !ans && (
            <div className="hw-fb wait" role="status">
              <header>Saved on this device, will send when online</header>
              <div className="body">
                <p>Your answer is saved. Right or wrong is decided by the server, so it appears when the answer has been sent. {online ? 'Trying again in a moment.' : 'You are offline.'}</p>
                <button className="hw-btn" onClick={() => void flush()}>Send now</button>
                {detail.res && <><div className="hw-cap">Output of your query</div><ResultTable header={detail.res.header} rows={detail.res.rows} more={detail.res.more} /></>}
              </div>
              <Nav i={cur} n={questions.length} go={go} done={() => setView('end')} />
            </div>
          )}
          {ans && reason && (
            <Feedback q={q} ans={ans} reason={reason} detail={detail} reveal={reveal} onRetry={() => { setRetrying((m) => ({ ...m, [q.key]: true })); setDetails((m) => ({ ...m, [q.key]: {} })) }} i={cur} n={questions.length} go={go} done={() => setView('end')} />
          )}
        </div>
        <aside className="hw-side">
          <div className="hw-sideh">Tables for this question</div>
          <TablesFor set={set} names={q.tables} />
        </aside>
      </div>
    </div>
  )
}

const kindLabel = (q: HomeQuestion) => ({ choice: 'Pick one (A-D)', tap: 'Fill the gaps (tap)', type: 'Fill the gaps (type)', write: 'Write the query' })[q.kind]

function Nav({ i, n, go, done }: { i: number; n: number; go: (i: number) => void; done: () => void }) {
  return (
    <div className="hw-row" style={{ padding: '0 16px 14px' }}>
      {i > 0 && <button className="hw-btn" onClick={() => go(i - 1)}>Previous</button>}
      <button className="hw-btn primary" onClick={() => (i === n - 1 ? done() : go(i + 1))}>{i === n - 1 ? 'See my result' : 'Next question'}</button>
    </div>
  )
}

function ProblemBox({ detail }: { detail: Detail }) {
  return (
    <div className="hw-fb bad" role="alert">
      <header>Not sent</header>
      <div className="body">
        <div className="hw-err">{detail.problem}</div>
        <p className="hw-note">{detail.err ? 'A query with an error is not an answer: nothing was sent. Fix it and run it again.' : 'Nothing was sent.'}</p>
      </div>
    </div>
  )
}

function QuestionBody({ set, q, d, locked, busy, patch, onSubmit, ans, trial, onRun }: { set: HomeSet; q: HomeQuestion; d: Draft; locked: boolean; busy: boolean; patch: (p: Patch) => void; onSubmit: () => void; ans: HomeLocal['answers'][string] | undefined; trial?: Trial; onRun: () => void }) {
  if (q.kind === 'choice') return <ChoiceBody q={q} d={d} locked={locked} busy={busy} patch={patch} onSubmit={onSubmit} ans={ans} />
  if (q.kind === 'write') return <WriteBox set={set} q={q} d={d} locked={locked} busy={busy} patch={patch} onSubmit={onSubmit} trial={trial} onRun={onRun} />
  const parts = q.tpl.split(/\{(\d)\}/)
  const ready = d.gaps.length === q.accept.length && d.gaps.every((g) => g.trim() !== '')
  return (
    <>
      <div className="hw-code hw-gaps">
        <pre>
          {parts.map((p, k) =>
            k % 2 ? (
              q.kind === 'tap' ? (
                <button key={k} className={`hw-gap${d.gaps[+p] ? ' fill' : ''}`} disabled={locked} aria-label={`gap ${+p + 1}`} onClick={() => patch((c) => ({ gaps: c.gaps.map((g, n) => (n === +p ? '' : g)) }))}>{d.gaps[+p] || ' '}</button>
              ) : (
                <input key={k} className="hw-gap" value={d.gaps[+p] ?? ''} readOnly={locked} placeholder={q.ph?.[+p]} autoCapitalize="off" autoComplete="off" spellCheck={false} aria-label={`gap ${+p + 1}`} onChange={(e) => { const v = e.target.value; patch((c) => ({ gaps: c.gaps.map((g, n) => (n === +p ? v : g)) })) }} onKeyDown={(e) => { if (e.key === 'Enter' && !locked && ready && !busy) { e.preventDefault(); onSubmit() } }} />
              )
            ) : (
              <SqlText key={k} text={p} />
            ),
          )}
        </pre>
      </div>
      {q.kind === 'tap' && q.groups!.map((g, n) => (
        <div key={n} className="hw-chiprow">
          <span className="l">Gap {n + 1}</span>
          {g.map((c) => (
            <button key={c} className={`hw-chip${d.gaps[n] === c ? ' on' : ''}`} disabled={locked} onClick={() => patch((cur) => ({ gaps: cur.gaps.map((x, i) => (i === n ? (x === c ? '' : c) : x)) }))}>{c}</button>
          ))}
        </div>
      ))}
      {q.kind === 'type' && <p className="hw-note">Any letter case works. Typing a whole phrase in one gap (for example "IS NULL" where only IS belongs) gives a syntax error, as it would in SQL Server.</p>}
      {!locked && <div className="hw-row"><button className="hw-btn primary" disabled={busy || !ready} onClick={onSubmit}>{busy ? 'Checking…' : 'Check answer'}</button></div>}
    </>
  )
}

function WriteBox({ set, q, d, locked, busy, patch, onSubmit, trial, onRun }: { set: HomeSet; q: WriteQuestion; d: Draft; locked: boolean; busy: boolean; patch: (p: Patch) => void; onSubmit: () => void; trial?: Trial; onRun: () => void }) {
  const running = !!trial?.running
  const empty = d.text.trim() === ''
  const ta = useRef<HTMLTextAreaElement>(null)
  const sel = useRef<Sel | null>(null)
  const pending = useRef<number | null>(null)
  const remember = () => {
    const t = ta.current
    if (t) sel.current = { a: t.selectionStart, b: t.selectionEnd }
  }
  const insert = (tok: string) => {
    if (locked) return
    patch((cur) => {
      const r = insertChip(cur.text, sel.current, tok)
      sel.current = { a: r.caret, b: r.caret }
      pending.current = r.caret
      return { text: r.text }
    })
  }
  useLayoutEffect(() => {
    if (pending.current !== null && ta.current) {
      ta.current.setSelectionRange(pending.current, pending.current)
      pending.current = null
    }
  }, [d.text])
  return (
    <>
      {q.hint && <p className="hw-hint" data-testid="write-hint">{q.hint}</p>}
      <p className="hw-note">Tables for this question: {q.tables.map((t, i) => <span key={t}>{i > 0 && ', '}<b>{t}</b></span>)} (schema demo). Their columns and sample rows are next to the question. Only SELECT runs here; it never changes the data.</p>
      {!locked && <QueryChips set={set} tables={q.tables} extra={q.chips} onInsert={insert} />}
      <textarea ref={ta} className="hw-text" value={d.text} readOnly={locked} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="Type your query here, or tap the buttons above" aria-label="Your query" onChange={(e) => { const v = e.target.value; patch(v === '' ? { text: '', paste: 0 } : { text: v }); remember() }} onPaste={(e) => { const n = e.clipboardData?.getData('text').length ?? 0; patch((cur) => ({ paste: Math.max(cur.paste ?? 0, n) })) }} onSelect={remember} onKeyUp={remember} onClick={remember} onBlur={remember} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !locked && !empty && !running && !busy) { e.preventDefault(); onRun() } }} />
      {!locked && (
        <>
          <div className="hw-row" style={{ marginTop: 12 }}>
            <button className="hw-btn" data-testid="write-run" disabled={busy || running || empty} onClick={onRun} title="Runs your query and shows its output. Nothing is sent (Ctrl+Enter)">{running ? 'Running…' : 'Run'}</button>
            <button className="hw-btn primary" data-testid="write-submit" disabled={busy || running || empty} onClick={onSubmit}>{busy ? 'Checking…' : 'Submit answer'}</button>
          </div>
          <p className="hw-note">Run shows the output of your query as often as you like; nothing is sent. Submit answer sends it, and the first answer you submit is the one that counts.</p>
          {trial && (trial.res || trial.err) && <TrialOutput trial={trial} stale={trial.text !== d.text} />}
        </>
      )}
    </>
  )
}

function TrialOutput({ trial, stale }: { trial: Trial; stale: boolean }) {
  return (
    <div className={`hw-fb ${trial.err ? 'bad' : 'wait'}`} role="status" data-testid="write-trial">
      <header>{trial.err ? 'Run: error' : 'Run: output'}<span className="hw-tag">not submitted</span>{stale && <span className="hw-tag">the query has changed since</span>}</header>
      <div className="body">
        {trial.err ? <div className="hw-err">{trial.err}</div> : trial.res && <><p className="hw-note">{trial.res.rows.length.toLocaleString('en-US')}{trial.res.more ? '+' : ''} row{trial.res.rows.length === 1 && !trial.res.more ? '' : 's'}</p><ResultTable header={trial.res.header} rows={trial.res.rows} more={trial.res.more} /></>}
      </div>
    </div>
  )
}

function ChoiceBody({ q, d, locked, busy, patch, onSubmit, ans }: { q: ChoiceQuestion; d: Draft; locked: boolean; busy: boolean; patch: (p: Patch) => void; onSubmit: () => void; ans: HomeLocal['answers'][string] | undefined }) {
  return (
    <>
      <div className="hw-opts" role="radiogroup">
        {q.sqls.map((sql, k) => {
          const cls = locked && ans && d.sel === k ? (ans.correct ? 'picked-ok' : 'picked-bad') : ''
          return (
            <button key={k} className={`hw-opt ${cls}`} role="radio" aria-checked={d.sel === k} disabled={locked} onClick={() => patch({ sel: k })}>
              <span className="ltr">{LETTERS[k]}</span>
              <pre><SqlText text={sql} /></pre>
            </button>
          )
        })}
      </div>
      {!locked && <div className="hw-row"><button className="hw-btn primary" disabled={busy || d.sel === null} onClick={onSubmit}>{busy ? 'Checking…' : 'Check answer'}</button></div>}
    </>
  )
}

function Feedback({ q, ans, reason, detail, reveal, onRetry, i, n, go, done }: { q: HomeQuestion; ans: HomeLocal['answers'][string]; reason: { why: string; err?: string }; detail: Detail; reveal: HomeReveal | null; onRetry: () => void; i: number; n: number; go: (i: number) => void; done: () => void }) {
  const err = detail.err ?? reason.err
  const showRight = !ans.correct && !!reveal?.allowed && q.key in reveal.answers
  return (
    <div className={`hw-fb ${ans.correct ? 'ok' : 'bad'}`} role="status">
      <header>
        {ans.correct ? '✓ Right' : '✗ Not quite'}
        {ans.counted ? <span className="hw-tag cnt">First attempt: counted</span> : <span className="hw-tag ret">Retry: not counted</span>}
        {!q.scored && <span className="hw-tag">self-check</span>}
      </header>
      <div className="body">
        {err && <div className="hw-err">{err}<small>SQL Server reports this error for the query.</small></div>}
        {detail.res && !err && <><div className="hw-cap">Output of {q.kind === 'choice' ? 'the query you picked' : 'your query'}</div><ResultTable header={detail.res.header} rows={detail.res.rows} more={detail.res.more} /></>}
        {detail.mine && detail.exp && detail.diff && (
          <>
            <div className="hw-cmp">
              <div>Your result<b>{detail.mine.rows.length.toLocaleString('en-US')}{detail.mine.more ? '+' : ''} rows</b></div>
              <div>Expected<b>{detail.exp.rows.length.toLocaleString('en-US')} rows</b></div>
              <div className={detail.diff.d.same ? 'same' : 'diff'}>Comparison<b>{detail.diff.d.same ? 'Rows match' : 'Rows differ'}</b></div>
            </div>
            {detail.diff.text && <p><b>Difference:</b> {detail.diff.text}</p>}
            <div className="hw-cap">Your output</div>
            <ResultTable header={detail.mine.header} rows={detail.mine.rows} more={detail.mine.more} />
          </>
        )}
        {detail.mine && !detail.exp && <><div className="hw-cap">Your output</div><ResultTable header={detail.mine.header} rows={detail.mine.rows} more={detail.mine.more} /></>}
        {detail.noOutput && !detail.res && !detail.mine && !err && <p className="hw-note">The output is not shown (the query engine is not ready). The verdict does not depend on it.</p>}
        <div className="why"><h3>Why</h3><p>{reason.why}</p></div>
        {q.kind === 'write' && !ans.correct && ans.sql && <><div className="hw-cap">Your query</div><SqlBlock text={ans.sql} /></>}
        {showRight && reveal && <RightView q={q} reveal={reveal} />}
      </div>
      <div className="hw-row" style={{ padding: '0 16px 6px' }}>
        {!ans.correct && ans.retries < HOME_LIMITS.retries && <button className="hw-btn" onClick={onRetry}>Try again</button>}
      </div>
      {!ans.correct && <p className="hw-note" style={{ padding: '0 16px' }}>You can try again as often as you like (up to {HOME_LIMITS.retries} times). Only your first submitted answer counts for the lecturer.</p>}
      {ans.correct && !ans.counted && <p className="hw-note" style={{ padding: '0 16px' }}>Nice. This retry is for you: your first submitted answer is what the lecturer sees.</p>}
      <Nav i={i} n={n} go={go} done={done} />
    </div>
  )
}

function PracticeLinks({ set, local, labHash, all }: { set: HomeSet; local: HomeLocal; labHash: string | null; all?: boolean }) {
  const topics = topicsToPractise(set, local)
  const [hash, setHash] = useState<string | null>(labHash)
  useEffect(() => {
    let live = true
    void labQueriesHash(set, local).then((h) => live && setHash(h))
    return () => {
      live = false
    }
  }, [set, local])
  return (
    <div className="hw-ends">
      {topics.length > 0 && (
        <>
          <h3>Practice these topics</h3>
          <ul className="hw-rev">
            {topics.map((t) => (
              <li key={t.topic}>
                <span>{t.topic}</span>
                <a href={base() + practiceHash(t.practiceAt)} target="_blank" rel="noopener">Practice in Lab →</a>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="hw-row">
        <a className="hw-btn primary" href={base() + practiceHash()} target="_blank" rel="noopener">{all || topics.length === 0 ? 'Practice SQL in Lab' : 'Practice these topics'}</a>
        {hash && <a className="hw-btn" href={base() + hash} target="_blank" rel="noopener" title="Opens Lab with the demo shop loaded and your own queries in tabs, to run and change.">Open my queries in Lab</a>}
      </div>
    </div>
  )
}

function End({ set, local, labHash, reveal, rule, onGo, onBack }: { set: HomeSet; local: HomeLocal; labHash: string | null; reveal: HomeReveal | null; rule: TestStatus['reveal']; onGo: (i: number) => void; onBack: () => void }) {
  const s = scoreOf(set, local)
  const topics = topicsToPractise(set, local)
  const waitingN = local.queue.length
  return (
    <div className="hw-narrow">
      <div className="hw-card">
        <span className="hw-tag">Finished</span>
        <h1 style={{ marginTop: 8 }}>Your result</h1>
        <div className="hw-score">{s.score} of {s.total}</div>
        <p className="hw-muted" style={{ marginTop: 6 }}>right on the first submitted answer. The self-check questions are not scored.</p>
        {waitingN > 0 && <div className="hw-warn" role="status">{waitingN} answer{waitingN === 1 ? ' is' : 's are'} still saved on this device and not sent yet, so the score is not final. Keep this page open when you are online.</div>}
        {s.open.length > 0 && (
          <div className="hw-warn">
            {s.open.length} question{s.open.length > 1 ? 's are' : ' is'} not answered:{' '}
            {s.open.map((x, n) => <span key={x.key}>{n > 0 && ', '}<button type="button" className="hw-linkbtn" onClick={() => onGo(set.questions.indexOf(x))}>{set.questions.indexOf(x) + 1}</button></span>)}
            . {s.open.some((x) => x.scored) ? 'Scored ones count as not right.' : ''}
          </div>
        )}
        <div className="hw-sum">
          {set.questions.map((x, i) => {
            const f = local.first[x.key]
            return (
              <div key={x.key}>
                <span className={`hw-dot ${f === true ? 'y' : f === false ? 'n' : ''}`}>{f === true ? '✓' : f === false ? '✗' : '–'}</span>
                <span>
                  <button type="button" className="hw-linkbtn plain" onClick={() => onGo(i)}>{i + 1}. {plainTopic(x.topic)}</button> <span className="hw-muted">({kindLabel(x)})</span>
                  {local.answers[x.key]?.retries ? <span className="hw-tag ret">retried</span> : null}
                  {!x.scored && <span className="hw-tag">self-check</span>}
                </span>
              </div>
            )
          })}
        </div>
        <h3>Topics to revisit</h3>
        {topics.length ? (
          <ul className="hw-rev">
            {topics.map((t) => (
              <li key={t.topic}>
                <span>{t.topic}</span>
                <a href={base() + practiceHash(t.practiceAt)} target="_blank" rel="noopener">Practice in Lab →</a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hw-muted">Nothing: every answered first attempt was right.</p>
        )}
        <RevealList set={set} reveal={reveal} />
        {rule === 'close' && !reveal?.allowed && <p className="hw-note">The right answers will appear on this page once your lecturer closes the test.</p>}
        {rule === 'finish' && !reveal?.allowed && s.open.some((x) => x.scored) && <p className="hw-note">The right answers appear when you have answered every scored question.</p>}
        <p className="hw-note" style={{ marginTop: 14 }}>Only your first submitted answer counts in the lecturer's statistics; you can retry freely.</p>
        <div className="hw-row" style={{ marginTop: 10 }}>
          <a className="hw-btn primary" href={base() + practiceHash()} target="_blank" rel="noopener">Practice these topics</a>
          {labHash && <a className="hw-btn" href={base() + labHash} target="_blank" rel="noopener" title="Opens Lab with the demo shop loaded and your own queries in tabs, to run and change.">Open my queries in Lab</a>}
          <button className="hw-btn" onClick={onBack}>Back to the questions</button>
        </div>
      </div>
    </div>
  )
}
