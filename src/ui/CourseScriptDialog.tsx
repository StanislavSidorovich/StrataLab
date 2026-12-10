// Help → "Load your course script (T-SQL)": three steps with screenshots (open the .sql file, F5 in a T-SQL tab, run a
// query from the slides); Messages, how Lab differs and starting over are folded under "More details".
// The screenshots (public/help/course-script-*.jpg) are taken by e2e/guideShots.spec.ts on the production build, with
// the guide's own example script (src/data/courseScript.ts), never a course's. Opened from the Help menu, the guide's
// SQL Server section, the exam prep page (its intro and the strip above it; the dialog has no link back into it), and by
// the direct link https://lab.quaera.app/#guide=course-script (src/core/guideLink.ts), shown in the guide to copy.
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { Check, Copy, FileCode2, X } from 'lucide-react'
import { guideFromHash, guideUrl, hasGuidePart, hashWithoutGuide } from '../core/guideLink'
import { addTab, openPracticeBook } from './store'
import { openSqlFile } from './sqlFiles'
import { COURSE_SCRIPT, COURSE_SCRIPT_NAME } from '../data/courseScript'
import { SQL_SERVER_SHORT } from './SqlServerNote'
import { openTsqlSupport } from './TsqlSupport'

const useOpen = create<{ open: boolean }>(() => ({ open: false }))
export const openCourseScript = (open = true) => useOpen.setState({ open })

const STRIP_KEY = 'stratalab.course-script-strip.dismissed'

function stripDismissed(): boolean {
  try {
    return localStorage.getItem(STRIP_KEY) === '1'
  } catch {
    return false
  }
}

/** One line above the exam practice page: the page takes your own course script too. Closed once, it stays closed. */
export function CourseScriptStrip() {
  const [gone, setGone] = useState(stripDismissed)
  if (gone) return null
  const dismiss = () => {
    setGone(true)
    try {
      localStorage.setItem(STRIP_KEY, '1')
    } catch {
      // no storage (private mode, blocked): closed for this visit only
    }
  }
  return (
    <div className="mx-4 mt-2 flex items-center gap-1 rounded-lg pl-3 pr-1 shadow-sm" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }} data-testid="course-script-strip">
      <FileCode2 size={18} className="shrink-0" />
      <button className="flex-1 min-w-0 text-left px-1 py-2" style={{ lineHeight: 1.35 }} onClick={() => openCourseScript()}>
        Have your own course script (.sql)? <b className="underline underline-offset-2">Run it here in 3 steps →</b>
      </button>
      <button className="shrink-0 p-1.5 rounded hover:bg-black/10" onClick={dismiss} aria-label="Hide the course script tip" title="Hide (the guide stays in Help)">
        <X size={15} />
      </button>
    </div>
  )
}

/** `#guide=course-script` in the address: open the guide and take the part out, so a reload doesn't reopen it. */
export function openGuideFromHash(): boolean {
  if (!hasGuidePart(location.hash)) return false
  const id = guideFromHash(location.hash)
  history.replaceState(null, '', location.pathname + location.search + hashWithoutGuide(location.hash))
  if (id === 'course-script') openCourseScript()
  if (id === 'tsql') openTsqlSupport()
  return id !== null
}

const SHARE_URL = guideUrl('course-script')

/** The guide's own address with a copy button (the owner sends it to classmates). */
function ShareLine() {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // no clipboard (http, an old browser, permission): select the address so Ctrl+C copies it
      const el = document.getElementById('course-script-share')
      if (el) getSelection()?.selectAllChildren(el)
    }
  }
  return (
    <p className="m-0 flex items-center gap-2 flex-wrap" style={{ color: 'var(--muted)' }}>
      <span>Share this guide:</span>
      <code id="course-script-share" className="select-all" style={{ color: 'var(--text)' }}>
        {SHARE_URL}
      </code>
      <button className="btn btn-ghost" onClick={copy} data-testid="course-script-copy" aria-label="Copy the link to this guide">
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </p>
  )
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const mod = isMac ? '⌘' : 'Ctrl+'

interface Step {
  title: string
  text: string
  /** public/help/<shot>.jpg */
  shot: string
  alt: string
}

const STEPS: Step[] = [
  {
    title: 'Open your .sql file',
    text: `File → Open a file (${mod}O), or drop the file on the window. It is read in this browser and not uploaded.`,
    shot: 'course-script-1',
    alt: 'The File menu open, with Open a file highlighted',
  },
  {
    title: 'Press F5 in the T-SQL tab',
    text: 'A SQL Server script opens as T-SQL. If the button above the editor says SQL · DuckDB, press it and pick T-SQL (SQL Server). F5 runs the whole script and makes its tables.',
    shot: 'course-script-2',
    alt: 'The dialect menu above the editor with T-SQL (SQL Server) chosen',
  },
  {
    title: 'Run a query from the slides',
    text: 'Paste it below the script and press F5 again. Or select just that query and press Run.',
    shot: 'course-script-3',
    alt: 'A query selected below the script, with its result under the editor',
  },
]

const DETAILS: Step[] = [
  {
    title: 'Read the Messages',
    text: 'Above the result grid, Lab shows what the Messages tab of SSMS would: PRINT lines, "(n rows affected)" and errors as Msg number, level and line. An error stops only its statement; the script goes on, as in SSMS.',
    shot: 'course-script-4',
    alt: 'The rows affected and a PRINT line from the procedure, above the result grid',
  },
  {
    title: 'Where Lab differs',
    text: 'The T-SQL → DuckDB view (next to Result, or Show translation above the editor) shows each statement as DuckDB runs it, with a note wherever Lab does something SQL Server would do differently: a database becomes a schema of its own, IDENTITY becomes a sequence. Read the notes before you trust a surprise.',
    shot: 'course-script-5',
    alt: 'The T-SQL → DuckDB view with both sides and the note on CREATE DATABASE',
  },
  {
    title: 'Start over',
    text: "A script's tables stay in this browser. A script that begins by dropping and making its database (DROP DATABASE, CREATE DATABASE, USE) starts from a clean slate every time. Without that, running it twice says the table is already there: drop the database from the tree on the left (its ⋯ menu), or begin the script with DROP TABLE IF EXISTS, children first.",
    shot: 'course-script-6',
    alt: "A database's ⋯ menu in the tree, with Drop database",
  },
]

const Shot = ({ step }: { step: Step }) => <img src={`help/${step.shot}.jpg`} alt={step.alt} loading="lazy" className="block w-full h-auto rounded-md" style={{ border: '1px solid var(--line)' }} />

export function CourseScriptDialog() {
  const open = useOpen((s) => s.open)
  useEffect(() => {
    openGuideFromHash()
    const f = () => void openGuideFromHash()
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  if (!open) return null
  const close = () => openCourseScript(false)
  const example = () => {
    close()
    openPracticeBook(null)
    addTab(COURSE_SCRIPT, COURSE_SCRIPT_NAME.replace(/\.sql$/, ''), 'tsql')
  }
  const openOwn = () => {
    close()
    void openSqlFile({ tsql: true })
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4" style={{ background: 'rgba(10,14,20,0.55)' }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Load your course script into the T-SQL tab" className="w-full max-w-3xl max-h-full flex flex-col rounded-xl shadow-2xl" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
        <div className="flex items-start gap-3 px-4 sm:px-5 pt-3 pb-2" style={{ borderBottom: '1px solid var(--line)' }}>
          <FileCode2 size={22} style={{ color: 'var(--accent)' }} className="mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[16px]">Run your course script in 3 steps</div>
            <div style={{ color: 'var(--muted)' }}>SQL Server scripts, such as the one your course gives you. Your file stays on this device.</div>
          </div>
          <button className="btn btn-ghost" onClick={close} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-5 py-2 space-y-2">
          <ol className="m-0 p-0 list-none space-y-2" data-testid="course-script-steps">
            {STEPS.map((s, i) => (
              <li key={s.shot} className="grid gap-2 sm:gap-4 sm:grid-cols-[minmax(0,1fr)_11rem] items-start">
                <div className="flex gap-2.5">
                  <span className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold">{s.title}</div>
                    <p className="m-0" style={{ lineHeight: 1.5 }}>
                      {s.text}
                    </p>
                  </div>
                </div>
                <Shot step={s} />
              </li>
            ))}
          </ol>
          <details data-testid="course-script-more" className="pt-1" style={{ borderTop: '1px solid var(--line)' }}>
            <summary className="cursor-pointer font-semibold py-1">More details</summary>
            <div className="space-y-5 pt-3">
              <p className="m-0" style={{ color: 'var(--muted)' }}>
                Table names work as in SQL Server: ARTISTS, dbo.ARTISTS or music_festivals.dbo.ARTISTS.
              </p>
              {DETAILS.map((s) => (
                <section key={s.shot} className="space-y-2">
                  <div className="font-semibold">{s.title}</div>
                  <p className="m-0" style={{ lineHeight: 1.5 }}>
                    {s.text}
                  </p>
                  <Shot step={s} />
                </section>
              ))}
              <p className="m-0 px-3 py-2 rounded-md" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
                {SQL_SERVER_SHORT}{' '}
                <button className="underline font-semibold" onClick={() => openTsqlSupport()}>
                  What works in Lab's T-SQL
                </button>
              </p>
              <p className="m-0" style={{ color: 'var(--muted)' }}>
                A download manager such as IDM can catch the files Lab downloads for itself the first time (the T-SQL translator runs on Python in this browser). If a run never gets past “Getting the T-SQL
                translator”, or Lab says a download manager may be intercepting files, add lab.quaera.app to its exceptions and reload the page.
              </p>
              <ShareLine />
            </div>
          </details>
        </div>
        <div className="flex items-center gap-2 px-4 sm:px-5 py-3 flex-wrap" style={{ borderTop: '1px solid var(--line)' }}>
          <button className="btn btn-primary" onClick={openOwn} data-testid="course-script-open">
            Open your .sql file…
          </button>
          <button className="btn" onClick={example} data-testid="course-script-example" title="A made-up bike shop script: press F5 to run it">
            Try an example script
          </button>
          <span className="flex-1" />
          <button className="btn" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
