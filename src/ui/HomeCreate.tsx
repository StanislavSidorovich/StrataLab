// The lecturer makes a homework test (`#home=new`, or `#home=new&set=joins`): a question set from the ladder, a title, a last day and when
// students may see the right answers, then two links (students', lecturer's). The
// lecturer's link holds the key, which cannot be recovered: it is shown once, can be copied or saved as a small file, and is kept in
// this browser's list "My tests". The answer key is made here: the reference queries run in this browser and their results are hashed.
import { useMemo, useState } from 'react'
import { createTest, DEFAULT_REVEAL, HOME_LIMITS, REVEAL_MODES, setReveal, type RevealMode } from '../core/homeApi'
import { buildAnswerKey } from '../core/homeKey'
import { dayAfter, deadlineFor, deadlineMessage, DEFAULT_DAYS, formatDeadline, lastDay, QUICK_DAYS, ymdString } from '../core/homeDeadline'
import { homeUrl, linksFile } from '../core/homeLink'
import { loadMyTests, rememberTest, type MyTest } from '../core/homeLocal'
import { resultHash } from '../core/homeNormalize'
import { ApiError } from '../core/voteApi'
import { safeStore } from '../core/voteStorage'
import { DEFAULT_SET, HOME_LADDER, homeSet } from '../data/homework'
import { HomeRunError, runHomeQuery } from './homeRun'
import { CopyButton } from './HomeParts'

const store = safeStore(() => localStorage)
const base = () => location.origin + location.pathname


/** "Level 1: the basics, phone-friendly" in the list of sets. */
const optionLabel = (s: { ladder: { label: string; device: 'phone' | 'laptop' } }) => `${s.ladder.label} (${s.ladder.device === 'phone' ? 'phone-friendly' : 'laptop: writes queries'})`

export function CreateTest({ setId }: { setId: string | null }) {
  const unknown = setId !== null && !homeSet(setId)
  const [chosen, setChosen] = useState(homeSet(setId)?.id ?? DEFAULT_SET)
  const set = homeSet(chosen)
  const [title, setTitle] = useState(set?.title ?? '')
  const [titleEdited, setTitleEdited] = useState(false)
  const [reveal, setRevealMode] = useState<RevealMode>(DEFAULT_REVEAL)
  const [revealNote, setRevealNote] = useState('')
  const [day, setDay] = useState(() => dayAfter(DEFAULT_DAYS))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [made, setMade] = useState<{ code: string; secret: string; title: string } | null>(null)
  const [kept, setKept] = useState(true)
  const [mine, setMine] = useState<MyTest[]>(() => loadMyTests(store))
  // the deadline is the end of the chosen day in Lisbon; `now` is read when the day changes, which is when it matters
  const deadline = useMemo(() => deadlineFor(day), [day])
  const closes = deadline.ok ? deadline.at : null
  const quick = QUICK_DAYS.map((q) => ({ ...q, day: dayAfter(q.days) }))

  if (!set || unknown)
    return (
      <div className="hw-narrow"><div className="hw-card"><h1>Unknown question set</h1><p>Lab has no set called "{setId}". Use <a className="hw-link" href={`#home=new&set=${DEFAULT_SET}`}>the first level</a> or pick one on the next page.</p></div></div>
    )

  async function create() {
    if (busy || !set || !closes || title.trim() === '') return
    setBusy(true)
    setError('')
    try {
      const { key, scored } = await buildAnswerKey(set, async (q) => {
        const r = await runHomeQuery(q.reference)
        return resultHash(r, q.ordered)
      })
      const t = await createTest({ set: set.id, title: title.trim().slice(0, HOME_LIMITS.titleChars), closesAt: closes, key, scored })
      const ok = rememberTest(store, { code: t.code, secret: t.secret, title: title.trim(), set: set.id, createdAt: Date.now(), closesAt: closes.toISOString() })
      setKept(ok && store.persistent())
      setMine(loadMyTests(store))
      // the rule for showing right answers is stored by 0005; before it is run the call has nowhere to go and no answers are shown
      try {
        const r = await setReveal(t.code, t.secret, reveal)
        setRevealNote(r === 'ok' ? '' : 'The "show right answers" setting was not saved. Set it on the lecturer\'s page.')
      } catch (e) {
        setRevealNote(e instanceof ApiError && e.kind === 'not-set-up' ? 'The server has not been updated for "show right answers" yet (the project owner has to run supabase/0005_homework_reveal.sql), so students are not shown right answers for now.' : 'The "show right answers" setting was not saved. Set it on the lecturer\'s page.')
      }
      setMade({ ...t, title: title.trim() })
    } catch (e) {
      if (e instanceof ApiError) setError(e.kind === 'busy' ? 'Too many tests were made in the last hour. Try again a little later.' : e.kind === 'not-set-up' ? 'The test service is not set up yet (the project owner has to run supabase/0004_homework.sql).' : e.kind === 'network' ? 'No connection to the server. Check the network and try again.' : 'The server did not accept the test. Reload the page and try again.')
      else if (e instanceof HomeRunError) setError(e.problem === 'engine' ? 'The query engine did not load, and the test needs it to make the answer key. Reload the page.' : `A reference query failed: ${e.message}`)
      else setError(String(e instanceof Error ? e.message : e))
    } finally {
      setBusy(false)
    }
  }

  if (made) {
    const student = homeUrl(base(), made.code)
    const teacher = homeUrl(base(), made.code, made.secret)
    return (
      <div className="hw-narrow">
        <div className="hw-card">
          <span className="hw-tag cnt">Test created</span>
          <h1 style={{ marginTop: 8 }}>{made.title}</h1>
          <div className="hw-warn" role="alert"><b>Save the lecturer's link now.</b> The key in it cannot be recovered: nobody, including us, can show it again. {kept ? 'It is also kept in "My tests" in this browser, until you clear the browser data.' : 'This browser would not keep it, so the list "My tests" will not have it. Copy it or save the file.'}</div>
          <div className="hw-links">
            <div><label>Students' link (send this)</label><code>{student}</code><div className="hw-row"><CopyButton text={student} label="Copy students' link" /><a className="hw-btn" href={student} target="_blank" rel="noopener">Open as a student</a></div></div>
            <div><label>Lecturer's link (keep it private)</label><code>{teacher}</code><div className="hw-row"><CopyButton text={teacher} label="Copy lecturer's link" /><a className="hw-btn" href={teacher} target="_blank" rel="noopener">Open lecturer's page</a></div></div>
          </div>
          <div className="hw-row" style={{ marginTop: 12 }}>
            <a className="hw-btn primary" download={`homework-${made.code}.html`} href={`data:text/html;charset=utf-8,${encodeURIComponent(linksFile(made.title, student, teacher))}`}>Save both links as a file</a>
          </div>
          {revealNote && <div className="hw-warn" role="status">{revealNote}</div>}
          <p className="hw-note">Right answers are shown to students: <b>{REVEAL_MODES.find((m) => m.mode === reveal)?.label}</b>. The test accepts answers until <b>{closes ? formatDeadline(closes) : 'its last day'}</b> (your time) or until you close it. The code is {made.code}.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="hw-narrow">
      <div className="hw-card">
        <span className="hw-tag">New homework test</span>
        <h1 style={{ marginTop: 8 }}>Make a test for your students</h1>
        <p>Students open a link: no account, nothing to install. You see counts, common mistakes and a score distribution; answers are anonymous unless a student types a name.</p>
        <label className="hw-field"><span>Question set</span>
          <select className="hw-select" data-testid="set-select" value={chosen} onChange={(e) => { const next = homeSet(e.target.value); setChosen(e.target.value); if (next && !titleEdited) setTitle(next.title) }}>
            {HOME_LADDER.map((s) => <option key={s.id} value={s.id}>{optionLabel(s)}</option>)}
          </select>
        </label>
        <p className="hw-opt-note" data-testid="set-blurb">{set.ladder.blurb} {set.questions.length} questions in {set.levels.length} levels on the demo shop ({set.questions.filter((q) => q.scored).length} scored{set.questions.some((q) => !q.scored) ? ', the rest are self-checks' : ''}; {set.questions.filter((q) => q.kind === 'write').length === 0 ? 'no query to write' : `${set.questions.filter((q) => q.kind === 'write').length} to write`}).</p>
        <label className="hw-field"><span>Title</span><input type="text" maxLength={HOME_LIMITS.titleChars} value={title} onChange={(e) => { setTitle(e.target.value); setTitleEdited(true) }} /></label>
        <div className="hw-field" role="group" aria-label="Accepts answers until">
          <span>Accepts answers until</span>
          <div className="hw-row" style={{ gap: 8 }}>
            {quick.map((q) => (
              <button key={q.days} type="button" className="hw-btn hw-quick" data-testid={`quick-${q.days}`} aria-pressed={day === q.day} onClick={() => setDay(q.day)}>{q.label}</button>
            ))}
            <input type="date" aria-label="Pick another last day" data-testid="deadline-day" value={day} min={dayAfter(0)} max={ymdString(lastDay())} onChange={(e) => setDay(e.target.value)} />
          </div>
        </div>
        <p className="hw-opt-note" data-testid="deadline-note">
          {closes ? <>Open until <b>{formatDeadline(closes)}</b> (your time), the end of that day in Lisbon. "1 day" always means the end of tomorrow, whatever time it is now.</> : <>{deadline.ok ? '' : deadlineMessage(deadline.error)}</>}
        </p>
        <label className="hw-field"><span>Show correct answers to students</span>
          <select className="hw-select" data-testid="reveal-select" value={reveal} onChange={(e) => setRevealMode(e.target.value as RevealMode)}>
            {REVEAL_MODES.map((m) => <option key={m.mode} value={m.mode}>{m.label}{m.mode === DEFAULT_REVEAL ? ' (default)' : ''}</option>)}
          </select>
        </label>
        <p className="hw-opt-note">{REVEAL_MODES.find((m) => m.mode === reveal)?.note} Students always see whether they were right and why. You can change this later on your page.</p>
        <p className="hw-note">At most {HOME_LIMITS.maxDays} days from today. A test is deleted 30 days after it closes.</p>
        {error && <div className="hw-warn" role="alert">{error}</div>}
        <div className="hw-row">
          <button className="hw-btn primary" disabled={busy || !closes || title.trim() === ''} onClick={() => void create()}>{busy ? 'Creating…' : 'Create'}</button>
        </div>
      </div>
      {mine.length > 0 && (
        <div className="hw-card">
          <h2>My tests</h2>
          <ul className="hw-rev">
            {mine.map((t) => (
              <li key={t.code}>
                <span>{t.title} <span className="hw-muted">({t.code}{t.closesAt ? `, until ${formatDeadline(t.closesAt)}` : ''})</span></span>
                <a href={homeUrl('', t.code, t.secret)}>Lecturer's page →</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
