// Help → "Load your course script (T-SQL)": six steps with screenshots, from opening a .sql file to starting over.
// The screenshots (public/help/course-script-*.jpg) are taken by e2e/guideShots.spec.ts on the production build, with
// the guide's own example script (src/data/courseScript.ts), never a course's. Opened from the Help menu, the guide's
// SQL Server section and the exam prep page (which links here; the dialog has no link back into it), and by the direct
// link https://lab.quaera.app/#guide=course-script (src/core/guideLink.ts), shown in the guide to copy.
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { Check, Copy, FileCode2, X } from 'lucide-react'
import { guideFromHash, guideUrl, hasGuidePart, hashWithoutGuide } from '../core/guideLink'
import { addTab, openPracticeBook } from './store'
import { COURSE_SCRIPT, COURSE_SCRIPT_NAME } from '../data/courseScript'
import { SQL_SERVER_SHORT } from './SqlServerNote'
import { openTsqlSupport } from './TsqlSupport'

const useOpen = create<{ open: boolean }>(() => ({ open: false }))
export const openCourseScript = (open = true) => useOpen.setState({ open })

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

export const STEPS: Step[] = [
  {
    title: 'Open the .sql file',
    text: `File → Open a file (${mod}O), or drop the file on the window. It opens in a new tab named after the file. Nothing is uploaded: the file is read in this browser.`,
    shot: 'course-script-1',
    alt: 'The File menu open, with Open a file highlighted',
  },
  {
    title: 'Make it a T-SQL tab',
    text: 'Press the SQL · DuckDB button above the editor and pick T-SQL (SQL Server) under Write as…. The tab now reads SQL Server syntax: GO, IDENTITY, TOP, procedures and triggers.',
    shot: 'course-script-2',
    alt: 'The dialect menu above the editor with T-SQL (SQL Server) chosen',
  },
  {
    title: 'F5 runs the script, Run runs one statement',
    text: `F5 runs the whole tab (or the selection), batch by batch, as SSMS does. The Run button and ${mod}Enter run only the statement the cursor is in, which is handy for one query but not for a script with GO, variables or a procedure.`,
    shot: 'course-script-3',
    alt: 'The script after F5, with the result grid of its last query',
  },
  {
    title: 'Read the Messages',
    text: 'Above the result grid, Lab shows what the Messages tab of SSMS would: PRINT lines, "(n rows affected)" and errors as Msg number, level and line. An error stops only its statement; the script goes on, as in SSMS.',
    shot: 'course-script-4',
    alt: 'The rows affected and a PRINT line from the procedure, above the result grid',
  },
  {
    title: 'Notes: where Lab differs',
    text: 'The T-SQL → DuckDB view (next to Result, or Show translation above the editor) shows each statement as DuckDB runs it, with a note wherever Lab does something SQL Server would do differently: a database becomes a schema of its own, IDENTITY becomes a sequence. Read the notes before you trust a surprise.',
    shot: 'course-script-5',
    alt: 'The T-SQL → DuckDB view with both sides and the note on CREATE DATABASE',
  },
  {
    title: 'Start over',
    text: "A script's tables stay in this browser. A script that begins by dropping and making its database (DROP DATABASE, CREATE DATABASE, USE) starts from a clean slate every time. Without that, running it twice says the table is already there: drop the database or the tables from the tree on the left (their ⋯ menus), or begin the script with DROP TABLE IF EXISTS, children first.",
    shot: 'course-script-6',
    alt: "A table's ⋯ menu in the tree, with Drop table",
  },
]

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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4" style={{ background: 'rgba(10,14,20,0.55)' }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-label="Load your course script into the T-SQL tab" className="w-full max-w-3xl max-h-full flex flex-col rounded-xl shadow-2xl" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
        <div className="flex items-start gap-3 px-4 sm:px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--line)' }}>
          <FileCode2 size={22} style={{ color: 'var(--accent)' }} className="mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[16px]">Load your course script into the T-SQL tab</div>
            <div style={{ color: 'var(--muted)' }}>Six steps, shown with a made-up bike shop script. Your own script stays on this device.</div>
          </div>
          <button className="btn btn-ghost" onClick={close} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          <ol className="m-0 p-0 list-none space-y-5">
            {STEPS.map((s, i) => (
              <li key={s.shot} className="space-y-2">
                <div className="font-semibold">
                  {i + 1}. {s.title}
                </div>
                <p className="m-0" style={{ lineHeight: 1.5 }}>
                  {s.text}
                </p>
                <img src={`help/${s.shot}.jpg`} alt={s.alt} loading="lazy" className="block w-full h-auto rounded-md" style={{ border: '1px solid var(--line)' }} />
              </li>
            ))}
          </ol>
          <p className="m-0 px-3 py-2 rounded-md" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
            {SQL_SERVER_SHORT}
          </p>
          <p className="m-0" style={{ color: 'var(--muted)' }}>
            A download manager such as IDM can catch the files Lab downloads for itself the first time (the T-SQL translator runs on Python in this browser). If a run never gets past “Getting the T-SQL
            translator”, or Lab says a download manager may be intercepting files, add lab.quaera.app to its exceptions and reload the page.
          </p>
          <ShareLine />
        </div>
        <div className="flex items-center gap-2 px-4 sm:px-5 py-3 flex-wrap" style={{ borderTop: '1px solid var(--line)' }}>
          <button className="btn btn-primary" onClick={example} data-testid="course-script-example">
            Open the example script
          </button>
          <span style={{ color: 'var(--muted)' }}>then press F5</span>
          <span className="flex-1" />
          <button className="btn" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
