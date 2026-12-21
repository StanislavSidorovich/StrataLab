// A trigger project, one step per screen: on the left what to read (rule, tables, example, Guess first), on the right what to do (the
// cases, the editor, Check, why it matters). The cases are the task: they are there before the first line of code, and Check fills
// them in. Data: src/data/triggerProject/; rules: src/core/triggerProject.ts; running: src/db/projectRun.ts.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MSSQL, sql } from '@codemirror/lang-sql'
import { Check, ChevronRight, Download, FileCode2, Lightbulb, Loader2, Play, RotateCcw, Square, X } from 'lucide-react'
import { commonError, expectedRows, fileSections, missingBefore, otherTriggers, ownSolution, passedFrom, projectFile, projectFileName, projectHash, startFromHere, startText, type CaseResult, type DraftProblem } from '../../core/triggerProject'
import { KAYAKS } from '../../data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../../data/triggerProject/lessons'
import type { ProjectCase, ProjectStep, StepLesson } from '../../data/triggerProject/types'
import { download } from '../../db/export'
import { ProjectStopped, type ScriptRun } from '../../db/projectRun'
import { AnnotatedCode } from '../AnnotatedCode'
import { BookContext, CellEditor, SQL_ENGINE } from '../PracticeBook'
import { Prose } from '../Prose'
import { TriggerTrace } from '../TriggerTrace'
import { stopProject, warmProject, withProjectDb } from './projectEngine'
import { closeTriggerProject } from './projectOpen'
import { useProject } from './projectStore'
import './project.css'

const STEPS = KAYAKS.steps
const words = (e: unknown) => String(e instanceof Error ? e.message : e)

/** The editor knows the project's tables, not the workbench's. */
const COLUMNS: Record<string, string[]> = Object.fromEntries(KAYAKS.tables.map((t) => [t.name, t.columns.split(', ').map((c) => c.split(' ')[0])]))
const EDITOR = { ...SQL_ENGINE, language: () => sql({ dialect: MSSQL, schema: { ...COLUMNS, inserted: COLUMNS.rentals, deleted: COLUMNS.rentals }, upperCaseKeywords: true }) }

/** Where the page opens without a step: the first one that is ready and not passed, else the last ready one. */
function openingStep(asked: string | null): ProjectStep {
  const known = STEPS.find((s) => s.id === asked)
  if (known) return known
  const ready = STEPS.filter((s) => KAYAK_LESSONS[s.id])
  const { progress } = useProject.getState()
  return ready.find((s) => !progress[s.id]?.passed) ?? ready[ready.length - 1]
}

export default function ProjectPage({ step: asked }: { step: string | null }) {
  const step = useMemo(() => openingStep(asked), [asked])
  const lesson = KAYAK_LESSONS[step.id]
  const progress = useProject((s) => s.progress)
  const saved = useProject((s) => s.saved)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // a phone waits for the first tap: the engine is a second copy in memory
    if (window.innerWidth >= 768) warmProject()
  }, [])
  useEffect(() => {
    root.current?.scrollTo(0, 0)
    if (location.hash !== projectHash(KAYAKS.id, step.id)) history.replaceState(history.state, '', location.pathname + location.search + projectHash(KAYAKS.id, step.id))
  }, [step])
  const n = STEPS.indexOf(step) + 1
  return (
    <div className="mk-root tp-root" data-testid="project-page" data-step={step.id} ref={root}>
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeTriggerProject() }}>Quaera Lab</a>
        <h1 className="mk-title">{KAYAKS.title} <span className="mk-muted">T-SQL triggers, step by step</span></h1>
        <FileButton />
        <button type="button" className="mk-btn mk-close tp-close" onClick={closeTriggerProject} aria-label="Close this page" title="Close"><X size={16} /></button>
      </header>
      <div className="mk-wrap tp-wrap">
        {!saved && <p className="mk-warn" data-testid="project-unsaved">This browser does not keep data for this site. Your work is lost when you close the page: use Download .sql first.</p>}
        <nav aria-label="Steps of the project">
          <ol className="tp-steps" data-testid="project-steps">
            {STEPS.map((s, i) => {
              const passed = progress[s.id]?.passed
              const ready = !!KAYAK_LESSONS[s.id]
              return (
                <li key={s.id}>
                  <a className="tp-step" href={projectHash(KAYAKS.id, s.id)} aria-current={s === step ? 'step' : undefined} data-done={passed ? passed.from : undefined} data-soon={!ready || undefined}>
                    <span className="tp-step-n">{passed ? <Check size={13} aria-label="passed" /> : i + 1}</span>
                    <span className="tp-step-t">{s.title}{!ready && <span className="tp-soon"> coming soon</span>}</span>
                  </a>
                </li>
              )
            })}
          </ol>
        </nav>
        {n === 1 && !progress[step.id]?.passed && <p className="tp-intro">{KAYAKS.intro}</p>}
        <h2 className="tp-h"><span className="mk-muted">Step {n} of {STEPS.length}</span> {step.title}</h2>
        {lesson ? <Step key={step.id} step={step} lesson={lesson} /> : <Soon step={step} />}
      </div>
    </div>
  )
}

function Soon({ step }: { step: ProjectStep }) {
  const first = STEPS.find((s) => KAYAK_LESSONS[s.id])!
  return (
    <div className="mk-card" data-testid="project-soon">
      <p><b>Rule.</b> <Prose text={step.rule} /></p>
      <p className="mk-muted">This step is coming soon. Its example, hints and checks are being written.</p>
      <a className="mk-btn primary" href={projectHash(KAYAKS.id, first.id)}>Go to step {STEPS.indexOf(first) + 1}</a>
    </div>
  )
}

function save() {
  download(projectFile(KAYAKS, useProject.getState().progress), projectFileName(KAYAKS), 'application/sql;charset=utf-8')
}

function FileButton() {
  const count = useProject((s) => STEPS.filter((x) => s.progress[x.id]?.passed).length)
  return (
    <button type="button" className="mk-btn tp-download" onClick={save} data-testid="project-download" title="The tables, their rows and your triggers in one file for SQL Server (SSMS)">
      <Download size={15} aria-hidden="true" /> <span>Download .sql</span> <span className="mk-muted tp-count">{count} of {STEPS.length} rules</span>
    </button>
  )
}

// ---- small tables ----

function Rows({ columns, rows, other, label }: { columns: string[]; rows: readonly (readonly (string | number | null)[])[]; /** rows to compare with: the ones not among them are marked */ other?: readonly (readonly (string | number | null)[])[]; label: string }) {
  if (!rows.length) return <span className="tp-none">no rows</span>
  const key = (r: readonly (string | number | null)[]) => r.map((v) => (v === null ? 'NULL' : String(v))).join('|')
  const left = other?.map(key)
  return (
    <div className="mk-tablewrap tp-rows">
      <table className="mk-table mono" aria-label={label}>
        <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const at = left ? left.indexOf(key(r)) : 0
            if (left && at >= 0) left.splice(at, 1)
            return <tr key={i} data-odd={at < 0 || undefined}>{r.map((v, j) => <td key={j} className={v === null ? 'mk-null' : undefined}>{v === null ? 'NULL' : v}</td>)}</tr>
          })}
        </tbody>
      </table>
    </div>
  )
}

function CaseRow({ c, r, stale }: { c: ProjectCase; r?: CaseResult; stale: boolean }) {
  const want = expectedRows(c.expect)
  return (
    <li className="tp-case" data-testid={`case-${c.id}`} data-result={r ? (r.ok ? 'pass' : 'fail') : undefined} data-stale={stale || undefined}>
      <div className="tp-what">
        <b>{c.id}</b> {c.what}
        <details><summary>The statement</summary><pre className="mono gd-code">{c.do}</pre></details>
      </div>
      <div className="tp-cell"><span className="tp-lab">Expected</span><Rows columns={c.columns} rows={want} label={`Expected in case ${c.id}`} /></div>
      <div className="tp-cell">
        <span className="tp-lab">Got</span>
        {r ? <Rows columns={c.columns} rows={r.rows} other={want} label={`Got in case ${c.id}`} /> : <span className="tp-none">not run yet</span>}
        {r?.errors.map((e, i) => <p key={i} className="tp-err">{e}</p>)}
      </div>
      <div className="tp-verdict">{r && <span className="tp-badge" data-ok={r.ok || undefined}>{r.ok ? 'PASS' : 'FAIL'}</span>}</div>
      {r?.trace && <div className="tp-trace"><TriggerTrace trace={r.trace} folded /></div>}
    </li>
  )
}

// ---- the step ----

type Checked =
  | { status: 'idle' }
  | { status: 'running'; message: string }
  | { status: 'problem'; problem: DraftProblem }
  | { status: 'stopped' }
  | { status: 'done'; results: CaseResult[]; earlier: CaseResult[]; code: string; ok: boolean }

function Step({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  return (
    <div className="tp-grid">
      <div className="tp-read">
        <section className="mk-card">
          <h3 className="mk-h3">1. Rule</h3>
          <p className="tp-rule"><Prose text={step.rule} /></p>
          <Tables step={step} />
        </section>
        <Example lesson={lesson} />
        <Guess step={step} lesson={lesson} />
      </div>
      <Work step={step} lesson={lesson} />
    </div>
  )
}

function Tables({ step }: { step: ProjectStep }) {
  const mine = KAYAKS.tables.filter((t) => step.tables.includes(t.name))
  return (
    <>
      <dl className="tp-tables">
        {mine.map((t) => (
          <div key={t.name}><dt className="mono">{t.name}</dt><dd>{t.about}<br /><span className="mono mk-muted">{t.columns}</span></dd></div>
        ))}
      </dl>
      <details className="mk-ref"><summary>All five tables and their rows (SQL)</summary><pre className="mono gd-code tp-setup">{KAYAKS.setup.trim()}</pre></details>
    </>
  )
}

function Example({ lesson }: { lesson: StepLesson }) {
  const e = lesson.example
  const [run, setRun] = useState<{ message?: string; result?: ScriptRun; error?: string }>({})
  const exec = async () => {
    if (run.message) return
    setRun({ message: 'Running…' })
    try {
      const result = await withProjectDb(async (db) => {
        await db.fresh(e.setup, [e.code])
        return db.run(e.then)
      }, (message) => setRun({ message }))
      setRun({ result })
    } catch (x) {
      setRun({ error: words(x) })
    }
  }
  return (
    <section className="mk-card" data-testid="project-example">
      <h3 className="mk-h3">2. Example, on another table</h3>
      <p><b>{e.title}.</b></p>
      <AnnotatedCode code={e.code} notes={e.notes} />
      <p className="tp-try">Then a command with several rows:</p>
      <pre className="mono gd-code">{e.then}</pre>
      <div className="mk-row">
        <button type="button" className="mk-btn" onClick={() => void exec()} disabled={!!run.message} data-testid="example-run">
          {run.message ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />} Run the example
        </button>
        {run.message && <span className="mk-muted" role="status">{run.message}</span>}
      </div>
      {run.error && <p className="tp-err" role="alert">{run.error} Press Run to try again.</p>}
      {run.result && (
        <div data-testid="example-result">
          {run.result.table && <Rows columns={run.result.table.header} rows={run.result.table.rows} label="Result of the example" />}
          <p><Prose text={e.sees} /></p>
          <TriggerTrace trace={run.result.trace} />
        </div>
      )}
    </section>
  )
}

function Guess({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const g = lesson.guess
  const kept = useProject((s) => s.progress[step.id]?.guess)
  const answered = kept?.length === g.rows.length ? kept : null
  const patch = useProject((s) => s.patch)
  const [ticks, setTicks] = useState<boolean[]>(() => answered ?? g.rows.map(() => false))
  const right = answered ? g.rows.filter((r, i) => r.yes === answered[i]).length : 0
  return (
    <section className="mk-card" data-testid="project-guess">
      <h3 className="mk-h3">3. Guess first</h3>
      <p><Prose text={g.prompt} /></p>
      <details className="mk-ref"><summary>The statement</summary><pre className="mono gd-code">{g.statement}</pre></details>
      <ul className="tp-guess">
        {g.rows.map((r, i) => (
          <li key={i} data-right={answered ? answered[i] === r.yes : undefined}>
            <label>
              <input type="checkbox" checked={ticks[i]} disabled={!!answered} onChange={(e) => setTicks(ticks.map((t, j) => (j === i ? e.target.checked : t)))} /> {r.label}
            </label>
            {answered && <p className="tp-because"><b>{r.yes ? 'Saved.' : 'Left out.'}</b> <Prose text={r.why} /></p>}
          </li>
        ))}
      </ul>
      {answered ? (
        <div role="status">
          <p><b>{right} of {g.rows.length} right.</b> <Prose text={g.after} /></p>
          <button type="button" className="mk-link" onClick={() => { patch(step.id, { guess: undefined }); setTicks(g.rows.map(() => false)) }}>Guess again</button>
        </div>
      ) : (
        <button type="button" className="mk-btn" onClick={() => patch(step.id, { guess: ticks })} data-testid="guess-answer">Show the answer</button>
      )}
    </section>
  )
}

function Work({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const progress = useProject((s) => s.progress)
  const mine = progress[step.id]
  const { patch, put } = useProject.getState()
  const [text, setText] = useState(() => startText(STEPS, progress, step, lesson.start))
  // the editor keeps its own text: a new `epoch` makes it again when the text comes from elsewhere
  const [epoch, setEpoch] = useState(0)
  const [checked, setChecked] = useState<Checked>({ status: 'idle' })
  const busy = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  const missing = missingBefore(STEPS, progress, step.id)
  const say = (c: Checked) => alive.current && setChecked(c)

  const replace = (code: string, keep: boolean) => {
    setText(code)
    setEpoch((e) => e + 1)
    setChecked({ status: 'idle' })
    patch(step.id, { draft: keep ? code : undefined })
  }

  const check = async () => {
    if (busy.current) return // a double click is one Check
    busy.current = true
    const code = text
    say({ status: 'running', message: 'Checking…' })
    try {
      const now = useProject.getState().progress
      const others = otherTriggers(STEPS, now, step)
      // the cases of the steps before that are in the file: a new rule must not break an old one
      const before = STEPS.slice(0, STEPS.indexOf(step)).filter((s) => now[s.id]?.passed).flatMap((s) => s.cases)
      const out = await withProjectDb(async (db): Promise<Checked> => {
        const problem = await db.tryDraft(KAYAKS, others, code, step.trigger)
        if (problem) return { status: 'problem', problem }
        const all = [...step.cases, ...before]
        const got: CaseResult[] = []
        for (const c of all) {
          say({ status: 'running', message: `Case ${got.length + 1} of ${all.length}…` })
          got.push(await db.runCase(KAYAKS, [...others, code], c))
        }
        const results = got.slice(0, step.cases.length)
        const error = commonError(results)
        if (error) return { status: 'problem', problem: { kind: 'error', title: 'The trigger stops with an error, whatever the rows are', text: error } }
        return { status: 'done', results, earlier: got.slice(step.cases.length), code, ok: got.every((r) => r.ok) }
      }, (message) => say({ status: 'running', message }))
      if (out.status === 'done' && out.ok) {
        const kept = useProject.getState().progress[step.id]
        patch(step.id, { draft: kept?.draft ?? code, passed: { code, from: passedFrom(step, code, kept) } })
      }
      say(out)
    } catch (e) {
      say(e instanceof ProjectStopped ? { status: 'stopped' } : { status: 'problem', problem: { kind: 'error', title: 'The check could not run', text: `${words(e)}\nPress Check to try again. If it stays like this, reload the page: your code is kept.` } })
    } finally {
      busy.current = false
    }
  }

  const running = checked.status === 'running'
  const done = checked.status === 'done' ? checked : null
  const stale = !!done && done.code !== text
  const passes = done ? done.results.filter((r) => r.ok).length : 0
  const brokeEarlier = done?.earlier.filter((r) => !r.ok) ?? []
  const hints = mine?.hints ?? 0

  return (
    <div className="tp-work">
      {missing.length > 0 && (
        <div className="mk-note" data-testid="start-from-here">
          {missing.length === 1 ? `Step ${STEPS.indexOf(missing[0]) + 1} is` : `Steps ${missing.map((s) => STEPS.indexOf(s) + 1).join(', ')} are`} not done yet. You can start here anyway: ready code for {missing.length === 1 ? 'it' : 'them'} goes into your file, marked as not yours.
          <div className="mk-row">
            <button type="button" className="mk-btn" onClick={() => {
              const next = startFromHere(STEPS, useProject.getState().progress, step.id)
              put(next)
              if (!next[step.id]?.draft) replace(startText(STEPS, next, step, lesson.start), false)
            }}>Start from here</button>
          </div>
        </div>
      )}
      <section className="mk-card" aria-label="Cases">
        <h3 className="mk-h3">4. Cases: what your trigger must do</h3>
        <p className="mk-muted tp-lead">Check makes the tables again for every case, runs its statement and compares the rows with the expected ones.</p>
        <ol className="tp-cases" data-testid="project-cases">
          {step.cases.map((c) => <CaseRow key={c.id} c={c} r={done?.results.find((r) => r.id === c.id)} stale={stale} />)}
        </ol>
      </section>
      <section className="mk-card" aria-label="Your trigger">
        <h3 className="mk-h3">5. Your trigger</h3>
        <BookContext.Provider value={EDITOR}>
          <CellEditor key={epoch} value={text} label={`Your trigger ${step.trigger}`} minLines={11} onChange={(v) => { setText(v); patch(step.id, { draft: v }) }} onRun={() => void check()} onCheck={() => void check()} />
        </BookContext.Provider>
        <div className="mk-row tp-actions">
          {/* Check keeps its place while it runs: the second click of a double click must not land on Stop */}
          <button type="button" className="mk-btn primary" disabled={running} onClick={() => void check()} title="Ctrl+Enter" data-testid="project-check"><Check size={15} aria-hidden="true" /> Check</button>
          {running && <button type="button" className="mk-btn" onClick={stopProject} data-testid="project-stop"><Square size={13} aria-hidden="true" /> Stop</button>}
          {hints < 3 ? (
            <button type="button" className="mk-btn" onClick={() => patch(step.id, { hints: hints + 1 })} data-testid="project-hint"><Lightbulb size={14} aria-hidden="true" /> Hint {hints + 1} of 3</button>
          ) : !mine?.solutionSeen && (
            <button type="button" className="mk-btn" onClick={() => patch(step.id, { solutionSeen: true })} data-testid="project-solution-show">Show the solution</button>
          )}
          <button type="button" className="mk-btn tp-again" onClick={() => {
            const start = startText(STEPS, { ...progress, [step.id]: {} }, step, lesson.start)
            if (text === start || confirm('Put the starting code back? What you wrote in this editor is lost.')) replace(start, false)
          }}><RotateCcw size={13} aria-hidden="true" /> Start again</button>
          {running && <span className="mk-muted" role="status" data-testid="project-running"><Loader2 size={13} className="animate-spin tp-spin" aria-hidden="true" /> {checked.message}</span>}
        </div>
        {hints > 0 && (
          <ol className="tp-hints" data-testid="project-hints">
            {lesson.hints.slice(0, hints).map((h, i) => <li key={i}><Prose text={h} /></li>)}
          </ol>
        )}
        {mine?.solutionSeen && (
          <div data-testid="project-solution">
            <h4 className="tp-h4">Solution</h4>
            <pre className="mono gd-code">{ownSolution(step)}</pre>
            <div className="mk-row"><button type="button" className="mk-btn" onClick={() => replace(ownSolution(step), true)}>Put it in the editor</button><span className="mk-muted">Your file will say that this code is the solution.</span></div>
          </div>
        )}
        <div aria-live="polite" data-testid="project-verdict">
          {checked.status === 'stopped' && <p className="mk-note">Stopped. Nothing was changed.</p>}
          {checked.status === 'problem' && (
            <div className="tp-problem" data-testid="project-problem" data-kind={checked.problem.kind}><b>{checked.problem.title}</b><p>{checked.problem.text}</p></div>
          )}
          {done && !done.ok && (
            <div className="tp-problem" data-testid="project-score">
              <b>{passes} of {done.results.length} cases pass.</b>
              <p>{passes < done.results.length ? `Not yet: ${done.results.filter((r) => !r.ok).map((r) => r.id).join(', ')}. Compare Expected with Got in the first of them; "Triggers that fired" shows the rows your trigger received.` : 'The new rule works, but it broke an earlier one. Look at the cases below.'}</p>
            </div>
          )}
          {done?.ok && !stale && (
            <div className="tp-passed" data-testid="project-passed">
              <b>{passes} of {done.results.length} cases pass. The rule is in your file.</b>
            </div>
          )}
          {stale && <p className="mk-muted" data-testid="project-stale">The code has changed since this Check. Press Check again.</p>}
        </div>
        {done && done.earlier.length > 0 && (
          <details className="mk-ref" open={brokeEarlier.length > 0} data-testid="project-earlier">
            <summary>Earlier steps: {done.earlier.length - brokeEarlier.length} of {done.earlier.length} cases still pass</summary>
            <ol className="tp-cases">
              {(brokeEarlier.length ? brokeEarlier : done.earlier).map((r) => <CaseRow key={r.id} c={STEPS.flatMap((s) => s.cases).find((c) => c.id === r.id)!} r={r} stale={stale} />)}
            </ol>
          </details>
        )}
      </section>
      {mine?.passed && <After step={step} lesson={lesson} />}
      <YourFile />
    </div>
  )
}

function After({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const wrong = step.wrong.find((w) => w.id === lesson.mistake.wrong)
  const next = STEPS[STEPS.indexOf(step) + 1]
  return (
    <section className="mk-card tp-after" data-testid="project-why">
      <h3 className="mk-h3">Why it matters</h3>
      <p><Prose text={lesson.why} /></p>
      <p><b>A frequent mistake.</b> <Prose text={lesson.mistake.text} /></p>
      {wrong && <details className="mk-ref"><summary>The code of that mistake</summary><pre className="mono gd-code">{wrong.sql[wrong.sql.length - 1]}</pre></details>}
      {next && (KAYAK_LESSONS[next.id]
        ? <a className="mk-btn primary" href={projectHash(KAYAKS.id, next.id)}>Next: {next.title} <ChevronRight size={14} aria-hidden="true" /></a>
        : <p className="mk-muted">Next: {next.title} (coming soon).</p>)}
    </section>
  )
}

const FROM = { own: 'your code', solution: 'the solution', given: 'ready code' }

function YourFile() {
  const progress = useProject((s) => s.progress)
  const sections = fileSections(STEPS, progress)
  return (
    <section className="mk-card" data-testid="project-file">
      <h3 className="mk-h3">Your file</h3>
      {sections.length === 0 ? (
        <p className="mk-muted">When all cases pass, your trigger goes into one .sql file, which grows from step to step.</p>
      ) : (
        <ul className="tp-file">
          {sections.map((s) => <li key={s.trigger}><FileCode2 size={14} aria-hidden="true" /> <code className="mono">{s.trigger}</code> <span className="mk-muted">step {STEPS.indexOf(s.step) + 1}, {FROM[s.from]}</span></li>)}
        </ul>
      )}
      <div className="mk-row">
        <button type="button" className="mk-btn" onClick={save}><Download size={15} aria-hidden="true" /> Download .sql</button>
        <span className="mk-muted">Open it in SSMS and press F5. It makes its own database, <code className="mono">{KAYAKS.database}</code>.</span>
      </div>
    </section>
  )
}
