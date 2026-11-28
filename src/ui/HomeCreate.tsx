// The lecturer makes a homework test (`#home=new&set=basics`): a title and a last day, then two links (students', lecturer's). The
// lecturer's link holds the key, which cannot be recovered: it is shown once, can be copied or saved as a small file, and is kept in
// this browser's list "My tests". The answer key is made here: the reference queries run in this browser and their results are hashed.
import { useMemo, useState } from 'react'
import { createTest, HOME_LIMITS } from '../core/homeApi'
import { buildAnswerKey } from '../core/homeKey'
import { closesAtFor, homeUrl, linksFile } from '../core/homeLink'
import { loadMyTests, rememberTest, type MyTest } from '../core/homeLocal'
import { resultHash } from '../core/homeNormalize'
import { ApiError } from '../core/voteApi'
import { safeStore } from '../core/voteStorage'
import { homeSet } from '../data/homework'
import { HomeRunError, runHomeQuery } from './homeRun'
import { CopyButton } from './HomeParts'

const store = safeStore(() => localStorage)
const base = () => location.origin + location.pathname

const pad = (n: number) => String(n).padStart(2, '0')
const dateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const plusDays = (n: number) => new Date(Date.now() + n * 86400_000)

export function CreateTest({ setId }: { setId: string | null }) {
  const set = homeSet(setId ?? 'basics')
  const [title, setTitle] = useState(set?.title ?? '')
  const [day, setDay] = useState(dateInput(plusDays(HOME_LIMITS.testDays)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [made, setMade] = useState<{ code: string; secret: string; title: string } | null>(null)
  const [kept, setKept] = useState(true)
  const [mine, setMine] = useState<MyTest[]>(() => loadMyTests(store))
  const closes = useMemo(() => closesAtFor(day), [day])

  if (!set)
    return (
      <div className="hw-narrow"><div className="hw-card"><h1>Unknown question set</h1><p>Lab has no set called "{setId}". Use <a className="hw-link" href="#home=new&set=basics">the basics set</a>.</p></div></div>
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
          <p className="hw-note">The test accepts answers until {closes ? closes.toLocaleDateString() : 'its last day'} or until you close it. The code is {made.code}.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="hw-narrow">
      <div className="hw-card">
        <span className="hw-tag">New homework test</span>
        <h1 style={{ marginTop: 8 }}>Make a test for your students</h1>
        <p>{set.questions.length} questions in {set.levels.length} levels on the demo shop ({set.questions.filter((q) => q.scored).length} scored, the rest are self-checks). Students open a link: no account, nothing to install. You see counts, common mistakes and a score distribution; answers are anonymous unless a student types a name.</p>
        <label className="hw-field"><span>Title</span><input type="text" maxLength={HOME_LIMITS.titleChars} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="hw-field"><span>Accepts answers until</span><input type="date" value={day} min={dateInput(plusDays(1))} max={dateInput(plusDays(HOME_LIMITS.maxDays))} onChange={(e) => setDay(e.target.value)} /></label>
        <p className="hw-note">At most {HOME_LIMITS.maxDays} days from today. A test is deleted 30 days after it closes.</p>
        {error && <div className="hw-warn" role="alert">{error}</div>}
        <div className="hw-row">
          <button className="hw-btn primary" disabled={busy || !closes || title.trim() === ''} onClick={() => void create()}>{busy ? 'Creating…' : 'Create'}</button>
          {!closes && <span className="hw-muted">Pick a day after today.</span>}
        </div>
      </div>
      {mine.length > 0 && (
        <div className="hw-card">
          <h2>My tests</h2>
          <ul className="hw-rev">
            {mine.map((t) => (
              <li key={t.code}>
                <span>{t.title} <span className="hw-muted">({t.code}{t.closesAt ? `, until ${new Date(t.closesAt).toLocaleDateString()}` : ''})</span></span>
                <a href={homeUrl('', t.code, t.secret)}>Lecturer's page →</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
