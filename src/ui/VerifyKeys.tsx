// "Verify the answer key": a dialog that sends a student or a professor to the check of an exam bank and says what it does and what a
// pass looks like. The run happens outside Lab on purpose (Colab, SQL Server). Opened from the DM course page, the exam practice page,
// the mock start screen and the Courses menu; it is state, not an address, so closing it leaves the page and its hash as they were.
// Numbers and dates: src/data/answerKeyChecks.json. Links: src/core/answerKeyLinks.ts.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { Download, ExternalLink, X } from 'lucide-react'
import checks from '../data/answerKeyChecks.json'
import { DBMS_CHECK_PATH, DM_COLAB_URL, dbmsResultLine, siteUrl, teachersAnchor, type AnswerKeyCourse } from '../core/answerKeyLinks'
import './verifyKeys.css'

declare const __APP_VERSION__: string

const useVerify = create<{ open: AnswerKeyCourse | null }>(() => ({ open: null }))
const LAST_KEY = 'stratalab.verify-keys.course.v1'
const remembered = (): AnswerKeyCourse => {
  try {
    return localStorage.getItem(LAST_KEY) === 'dbms' ? 'dbms' : 'dm'
  } catch {
    return 'dm'
  }
}

/** Open the panel on a course (the Courses menu passes none: the one looked at last). */
export function openVerifyKeys(course?: AnswerKeyCourse) {
  useVerify.setState({ open: course ?? remembered() })
}
export const closeVerifyKeys = () => useVerify.setState({ open: null })

const NAMES: Record<AnswerKeyCourse, string> = { dm: 'Data Mining', dbms: 'DBMS' }

/** "Last checked: 20 Dec 2026, Lab v0.161.1, ALL CHECKS PASSED". */
export function lastChecked(course: AnswerKeyCourse): string {
  const c = checks[course]
  const d = new Date(`${c.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const result = course === 'dm' ? checks.dm.result : dbmsResultLine(checks.dbms)
  return `Last checked: ${d}, Lab v${c.labVersion}, ${result}`
}

function CopyUrl({ url, label }: { url: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <div className="vk-copy">
      <input readOnly value={url} aria-label={label} onFocus={(e) => e.currentTarget.select()} data-testid="verify-plain-url" />
      <button
        type="button"
        className="btn"
        onClick={() => {
          // no clipboard (blocked, http): the box above is selected on focus, so Ctrl+C still works
          navigator.clipboard?.writeText(url).then(() => setDone(true), () => undefined)
        }}
      >
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

function Dm() {
  return (
    <div data-testid="verify-dm-body">
      <p className="vk-lead">One notebook, run in your own browser on Google Colab. Nothing to install, nothing of yours is read.</p>
      <ol className="vk-steps">
        <li>Press <b>Open in Colab</b> (a Google account is needed to run it).</li>
        <li>In Colab choose <i>Runtime</i> → <i>Run all</i>. It takes about a minute.</li>
        <li>Read the last line under the last cell.</li>
      </ol>
      <p className="vk-actions">
        <a className="btn btn-primary" href={DM_COLAB_URL} target="_blank" rel="noopener noreferrer" data-testid="verify-colab">
          <ExternalLink size={14} /> Open in Colab
        </a>
      </p>
      <p><b>What it does.</b> It recomputes the {checks.dm.calc} calculation questions from their own numbers, redraws the {checks.dm.figure} figure questions from data and asserts the fact each answer needs, and checks every colour word in a question against the drawn colour scale. The {checks.dm.text} text questions are listed with their source slide in a CSV for reading.</p>
      <p className="vk-box" data-testid="verify-pass"><b>A pass:</b> the last line reads <code>ALL CHECKS PASSED</code>. Anything else comes with a list of the questions that failed.</p>
      <p className="vk-fallback">Colab blocked, or a download manager grabbed the link? Copy the address and open it yourself:</p>
      <CopyUrl url={DM_COLAB_URL} label="Colab address of the check notebook" />
    </div>
  )
}

function Dbms() {
  const [url] = useState(() => siteUrl(DBMS_CHECK_PATH))
  const t = checks.dbms
  const total = t.pass + t.fail + t.skip
  return (
    <div data-testid="verify-dbms-body">
      <p className="vk-lead">One script, run on your own SQL Server. It checks every question that has T-SQL in it and reads nothing of yours.</p>
      <ol className="vk-steps">
        <li>Download <code>dbms-check.sql</code> and open it in SQL Server Management Studio (SSMS), connected to SQL Server 2019 or newer.</li>
        <li>Press <b>F5</b>. It takes about a minute.</li>
        <li>In the <i>Messages</i> tab read the last line.</li>
      </ol>
      <p className="vk-actions">
        <a className="btn btn-primary" href={url} download="dbms-check.sql" data-testid="verify-download">
          <Download size={14} /> Download dbms-check.sql
        </a>
      </p>
      <p className="vk-box" data-testid="verify-pass"><b>A pass looks like this:</b> <code>{dbmsResultLine(t)}</code></p>
      <ul className="vk-terms">
        <li><b>PASS</b>: the question's SQL ran on SQL Server and gave the answer the key says ({t.pass}).</li>
        <li><b>FAIL</b>: it ran and gave a different answer, or did not run. Each one is listed above the last line ({t.fail} now).</li>
        <li><b>SKIP</b>: no SQL to run, such as an essay, a model to draw or a definition ({t.skip}). The three numbers add up to the {total} questions of the DBMS banks.</li>
      </ul>
      <p><b>What it touches.</b> It creates its own scratch database <code>dbms_check</code>, works only inside it and drops it at the end. It needs the right to create a database. It stops with a line that starts <code>STOPPED:</code> and changes nothing on SQL Server older than 2019, on Azure SQL Database, without that right, or when a database called <code>dbms_check</code> that it did not make already exists.</p>
      <p className="vk-fallback">The download blocked, or a download manager grabbed it? Copy the address and open it yourself:</p>
      <CopyUrl url={url} label="Address of dbms-check.sql" />
    </div>
  )
}

export function VerifyKeysDialog() {
  const course = useVerify((s) => s.open)
  const box = useRef<HTMLDivElement>(null)
  const from = useRef<Element | null>(null)
  useEffect(() => {
    if (!course) return
    from.current = document.activeElement
    box.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation() // the page underneath (a mock paper, a course page) must not also react
        closeVerifyKeys()
      } else if (e.key === 'Tab' && box.current) {
        const all = [...box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input')].filter((x) => x.offsetParent !== null)
        if (!all.length) return
        const first = all[0]
        const last = all[all.length - 1]
        const at = document.activeElement
        if (e.shiftKey && (at === first || at === box.current)) (e.preventDefault(), last.focus())
        else if (!e.shiftKey && at === last) (e.preventDefault(), first.focus())
      }
    }
    addEventListener('keydown', key, true)
    return () => {
      removeEventListener('keydown', key, true)
      if (from.current instanceof HTMLElement) from.current.focus()
    }
  }, [course !== null]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!course) return null
  const pick = (c: AnswerKeyCourse) => {
    try {
      localStorage.setItem(LAST_KEY, c)
    } catch {
      // no storage: the choice is just not remembered
    }
    useVerify.setState({ open: c })
  }
  return (
    <div className="vk-back" onMouseDown={(e) => e.target === e.currentTarget && closeVerifyKeys()}>
      <div className="vk-dialog" role="dialog" aria-modal="true" aria-labelledby="vk-title" ref={box} tabIndex={-1} data-testid="verify-dialog">
        <div className="vk-head">
          <h2 id="vk-title">Verify the answer key</h2>
          <button type="button" className="btn btn-ghost" onClick={closeVerifyKeys} aria-label="Close" title="Close (Esc)" data-testid="verify-close"><X size={16} /></button>
        </div>
        <p className="vk-why">Do not take our word for it. The check runs outside Lab, on Google Colab or on Microsoft SQL Server, so it is not Lab marking its own work.</p>
        <div className="vk-tabs" role="group" aria-label="Course">
          {(['dm', 'dbms'] as const).map((c) => (
            <button key={c} type="button" className="btn" aria-pressed={course === c} onClick={() => pick(c)} data-testid={`verify-tab-${c}`}>{NAMES[c]}</button>
          ))}
        </div>
        {course === 'dm' ? <Dm /> : <Dbms />}
        <p className="vk-last" data-testid="verify-last">{lastChecked(course)} <span className="vk-muted">(this page is Lab v{__APP_VERSION__})</span></p>
        <p><a href={siteUrl(teachersAnchor(course))} target="_blank" rel="noopener noreferrer" data-testid="verify-teachers">More detail for teachers</a></p>
      </div>
    </div>
  )
}
