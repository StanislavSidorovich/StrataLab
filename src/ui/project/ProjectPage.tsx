// A trigger project, one step per screen: on the left what to read (rule, tables, example, Guess first), on the right what to do (the
// cases, the editor, Check, why it matters). The cases are the task: they are there before the first line of code, and Check fills
// them in. Data: src/data/triggerProject/; rules: src/core/triggerProject.ts; running: src/db/projectRun.ts.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { sql } from '@codemirror/lang-sql'
import { Check, ChevronRight, Download, FileCode2, FolderOpen, Lightbulb, Loader2, Moon, Sun, Play, RotateCcw, ScanText, Square, X, TriangleAlert, WrapText, ListTree, Network } from 'lucide-react'
import { andList, GROUP_NAME, openingId, ruleNames, ruleNumber, started, stepGroups } from '../../core/projectSteps'
import { progressSum, readRaw, sumText } from '../../core/projectProgress'
import { lostMuch } from '../../core/projectVersions'
import { SavedLine } from './SavedLine'
import { StepTabs } from './StepTabs'
import { commonError, draftProblem, expectedRows, fileSections, missingBefore, otherTriggers, ownSolution, passStep, projectFile, projectFileName, projectFromHash, plainText, projectHash, startFromHere, startText, stepDone, stepTable, usesExists, FOLDABLE, type CaseResult, type DraftProblem } from '../../core/triggerProject'
import { assemble, blanksOf, differing, fieldsAt, hintCount, hintsFor, keptHints, knownAnswers, LEVEL_NAME, levelAdvice, levelCode, levelDots, levelsOf, missingText, openLevel, tilesOf, type CodeLine, type Level, type LevelWork } from '../../core/projectLevels'
import { exportName, exportSql, notExported } from '../../core/sqlExport'
import { errorSpot } from '../../core/errorSpot'
import { plainError } from '../../core/plainError'
import { caseSlips, caseSlipText, fixCase, writtenTexts } from '../../core/storedText'
import { checkLists, listsOf } from '../../core/allowedValues'
import { BlockCheck } from './BlockCheck'
import { findTypos } from '../../core/typo'
import { brokenShape, codeSlips, type Place } from '../../core/codeSlips'
import { codeHints, comparesByOrder } from '../../core/codeHints'
import { formatEdits, type Edit } from '../../core/formatSql'
import { tsqlSchema } from '../../core/tsqlNames'
import { About } from './About'
import { SelfCheck, Skeleton, skeletonOf, TheoryText } from './Theory'
import { useAside } from './asideStore'
import { TableMap } from './TableMap'
import { litAt } from '../../core/projectSchema'
import { indentGuides } from './indentGuides'
import { afterPress } from './afterPress'
import { reviewDraft, withoutParts, type ReviewNote } from '../../core/draftReview'
import { openingStage } from '../../core/projectStages'
import { PROJECT_SQL } from '../../core/sqlColor'
import { fileProgressKey, type ProjectBundle } from '../../core/projectFile'
import { langOf, translateBundle, type ProjectLang } from '../../core/projectTranslation'
import { KAYAKS } from '../../data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../../data/triggerProject/lessons'
import type { ProjectCase, ProjectStep, ReadStep, StepLesson } from '../../data/triggerProject/types'
import type { Snapshot } from '../../core/projectVersions'
import { download } from '../../db/export'
import { ProjectStopped, type ScriptRun } from '../../db/projectRun'
import { AnnotatedCode } from '../AnnotatedCode'
import { BookContext, CellEditor, SQL_ENGINE } from '../PracticeBook'
import { Words } from './Words'
import { TriggerTrace } from '../TriggerTrace'
import { LevelBoard, LevelSwitch } from './Levels'
import { CODE_THEMES, codeChoice, darkCode } from '../../core/codeTheme'
import { CODE_LOOK } from './codeLook'
import { useCodeTheme } from './codeTheme'
import { DraftReview, NOTES_AT_ONCE, type Rungs } from './DraftReview'
import { cursorLine, draftOverlay } from './draftOverlay'
import { sqlNodes, SqlPre } from './Sql'
import { Rows } from './Rows'
import { CaseRun, type Ran } from './CaseRun'
import { CopyButton } from './CopyButton'
import { allCasesScript, caseScript } from '../../core/caseScript'
import { Recipes } from './Recipes'
import { Defence, Questions, ReadCard } from './ReadStep'
import { blockCount, BlockHead, Fold, Plan, StageHead, StageMap } from './Stages'
import { scrollToStage, useStageScroll } from './stageScroll'
import { stopProject, warmProject, withProjectDb } from './projectEngine'
import { forgetProjectFile, openProjectFile, useProjectFile } from './projectFileStore'
import { closeTriggerProject } from './projectOpen'
import { useProjectLang } from './projectLang'
import { splitSetup } from '../../core/projectTimeline'
import { twoColumns } from '../../core/tableColumns'
import { CommandRows } from './CommandRows'
import { commandOf } from '../../core/commandRows'
import { FlowRows } from './FlowRows'
import { AllLinks, TableLinks } from './TableLinks'
import { Ctx, useOpen, type Open } from './openContext'
import { Origin } from './Origin'
import { readRows } from '../../core/readLayout'
import { CaseTable, DayTable, DayView, Strip, timelineRefs, useDay, useView, ViewSwitch, type Day } from './Timeline'
import { DataButton, DataPanel } from './DataPanel'
import { ProgressFiles } from './ProgressFiles'
import { foldOnMove, toggleStage } from '../../core/foldStages'
import { focusOnCode, stageHex } from '../../core/stageLook'
import { useStageLook } from './stageLookStore'
import { ConditionBuilder } from './ConditionBuilder'
import { useDataPanel } from './panelStore'
import { hintName, Pager, usePage } from './Pager'
import { PROJECT_KEY, projectStore } from './projectStore'
import './project.css'

const words = (e: unknown) => String(e instanceof Error ? e.message : e)
/** the desk of the code stands in one screen (project.css) */
const wide = () => window.matchMedia('(min-width: 1001px)').matches
/** The same, followed while the window changes. */
const useWide = () => useSyncExternalStore((changed) => {
  const q = window.matchMedia('(min-width: 1001px)')
  q.addEventListener('change', changed)
  return () => q.removeEventListener('change', changed)
}, wide)


function openOf(route: string, bundle: ProjectBundle, lang: ProjectLang): Open {
  const { project, lessons } = lang === 'en' && bundle.translation ? translateBundle(bundle, bundle.translation) : bundle
  const key = route === 'file' ? fileProgressKey(project.id) : PROJECT_KEY
  const defenceKeys = Object.fromEntries(Object.entries(bundle.lessons).map(([id, l]) => [id, (l?.defence ?? []).map((q) => q.question)]))
  return { route, key, project, lessons, steps: project.steps, useProject: projectStore(key, project.steps.map((s) => s.id)), defenceKeys, bilingual: !!bundle.translation }
}

/** The editor knows the project's tables, not the workbench's. */
function editorFor(open: Open, step: ProjectStep) {
  const columns: Record<string, string[]> = Object.fromEntries(open.project.tables.map((t) => [t.name, t.columns.split(', ').map((c) => c.split(' ')[0])]))
  const rows = columns[stepTable(step)] ?? []
  return { ...SQL_ENGINE, language: () => sql({ dialect: PROJECT_SQL, schema: tsqlSchema({ ...columns, inserted: rows, deleted: rows }), upperCaseKeywords: true }) }
}

const isReady = (open: Open) => (s: ProjectStep) => !!open.lessons[s.id] || !!s.read

/** The rule this browser was on last, beside the progress; nothing without localStorage. */
const lastRule = {
  read: (key: string) => { try { return localStorage.getItem(`${key}.at`) } catch { return null } },
  keep: (key: string, id: string) => { try { localStorage.setItem(`${key}.at`, id) } catch { /* the page says that nothing is kept */ } },
}

/** Where the page opens: the step of the address, else `openingId`. */
function openingStep(open: Open, asked: string | null): ProjectStep {
  const known = open.steps.find((s) => s.id === asked)
  if (known) return known
  const id = openingId(open.steps, isReady(open), open.useProject.getState().progress, lastRule.read(open.key))
  return open.steps.find((s) => s.id === id)!
}

const KAYAK_BUNDLE: ProjectBundle = { project: KAYAKS, lessons: KAYAK_LESSONS }

export default function ProjectPage({ project: route, step }: { project: string; step: string | null }) {
  const file = useProjectFile((s) => s.bundle)
  const revision = useProjectFile((s) => s.revision)
  const bundle = route === 'file' ? file : KAYAK_BUNDLE
  const lang = useProjectLang((s) => s.lang)
  const open = useMemo(() => bundle && openOf(route, bundle, lang), [route, bundle, lang])
  if (!open) return <NoProject />
  return (
    <Ctx.Provider value={open}>
      <Project key={`${route} ${revision}`} asked={step} />
    </Ctx.Provider>
  )
}

/** The frame of the page. A project file can be dropped anywhere on it (`data-pack-drop`: not a table for the workbench). */
function Frame({ children, ...rest }: { children: ReactNode; step?: string; root?: React.Ref<HTMLDivElement> }) {
  const drop = (e: DragEvent) => {
    const file = e.dataTransfer.files[0]
    if (!file) return
    e.preventDefault()
    void take(file)
  }
  const { theme } = useCodeTheme()
  const look = useStageLook()
  return (
    <div className="mk-root tp-root" data-testid="project-page" data-step={rest.step} data-code={theme} data-strength={look.strength} data-pack-drop="" ref={rest.root} onDrop={drop} style={{ '--tp-stage-hex': stageHex(look.color) } as CSSProperties}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}>
      {children}
    </div>
  )
}

async function take(file: File) {
  // read before the file opens: the page that comes with it writes its own step into the address
  const was = projectFromHash(location.hash)?.project
  const to = await openProjectFile(file)
  if (!to || useProjectFile.getState().incoming) document.querySelector('.tp-root')?.scrollTo(0, 0)
  if (to && was !== to) location.hash = projectHash(to)
}

function OpenButton({ primary = false }: { primary?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" hidden data-testid="project-file-input"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(f) }} />
      <button type="button" className={`mk-btn${primary ? ' primary' : ''} tp-open`} onClick={() => input.current?.click()} data-testid="project-open" aria-label="Open project file…"
        title="A .project.json file of your own. It is read in this browser and not uploaded."><FolderOpen size={15} aria-hidden="true" /> <span>Open project file…</span></button>
    </>
  )
}

function FileErrors() {
  const errors = useProjectFile((s) => s.errors)
  if (!errors.length) return null
  return (
    <div className="tp-problem" role="alert" data-testid="project-file-errors">
      <b>This file did not open.</b>
      <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
    </div>
  )
}

/** One choice for every block of code on the page, apart from the app's theme. */
function CodeThemeButton() {
  const { theme, choose } = useCodeTheme()
  const Icon = darkCode(theme) ? Moon : Sun
  return (
    <label className="mk-btn tp-codepick" title="Colours of the code">
      <Icon size={15} aria-hidden="true" /> <span>Code:</span>
      <select value={theme} onChange={(e) => choose(codeChoice(e.target.value) ?? 'light')} data-testid="code-theme" aria-label="Colours of the code">
        {[false, true].map((dark) => (
          <optgroup key={String(dark)} label={dark ? 'Dark' : 'Light'}>
            {CODE_THEMES.filter((t) => t[2] === dark).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

/** For a file with a translation: the language of the project's texts. The page's own words stay English. */
function LangSwitch() {
  const { lang, choose } = useProjectLang()
  return (
    <div className="tp-lang" role="group" aria-label="Language of the project texts" data-testid="project-lang">
      {(['en', 'ru'] as const).map((l) => (
        <button key={l} type="button" className="mk-btn" aria-pressed={lang === l} onClick={() => choose(l)} data-testid={`lang-${l}`} title={l === 'en' ? 'Project texts in English' : 'Project texts in Russian'}>{l.toUpperCase()}</button>
      ))}
    </div>
  )
}

const Brand = () => <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeTriggerProject() }}>Quaera Lab</a>
const CloseButton = () => <button type="button" className="mk-btn mk-close tp-close" onClick={closeTriggerProject} aria-label="Close this page" title="Close"><X size={16} /></button>

/** `#project=file` with no file open. */
function NoProject() {
  return (
    <Frame>
      <header className="mk-top">
        <Brand />
        <h1 className="mk-title">A project of your own <span className="mk-muted">T-SQL triggers, step by step</span></h1>
        <span className="tp-download" />
        <CloseButton />
      </header>
      <div className="mk-wrap tp-wrap">
        <FileErrors />
        <div className="mk-card" data-testid="project-none">
          <p>Open a trigger project file (<code className="mono">.project.json</code>), or drop it on this page.</p>
          <p className="mk-muted">The file is read and kept in this browser. Nothing is uploaded.</p>
          <div className="mk-row"><OpenButton primary /><a className="mk-btn" href={projectHash(KAYAKS.id)}>Try the sample project, {KAYAKS.title}</a></div>
        </div>
      </div>
    </Frame>
  )
}

function Project({ asked }: { asked: string | null }) {
  const open = useOpen()
  const { route, lessons, steps, useProject } = open
  const { title, intro } = open.project
  // by id: in another language the same step is another object, and that must not move the page
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stepId = useMemo(() => openingStep(open, asked).id, [asked])
  const step = steps.find((s) => s.id === stepId)!
  const lesson = lessons[step.id]
  const progress = useProject((s) => s.progress)
  const saved = useProject((s) => s.saved)
  const memoryOnly = useProjectFile((s) => s.memoryOnly)
  const opened = useProjectFile((s) => s.opened)
  const root = useRef<HTMLDivElement>(null)
  // on a wide window the project's header scrolls away, so the two choices of reading go up into Lab's bar, which stays
  const wideHead = useWide()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById('head-slot')), [])
  const reading = <><CodeThemeButton />{open.bilingual && <LangSwitch />}</>
  useEffect(() => {
    // a phone waits for the first tap: the engine is a second copy in memory
    if (window.innerWidth >= 768) warmProject(open.project)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open.project.database, open.project.setup])
  useEffect(() => {
    root.current?.scrollTo(0, 0)
    if (location.hash !== projectHash(route, step.id)) history.replaceState(history.state, '', location.pathname + location.search + projectHash(route, step.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, step.id])
  useEffect(() => { if (!step.read) lastRule.keep(open.key, step.id) }, [open.key, step.id, step.read])
  const n = steps.indexOf(step) + 1
  const group = stepGroups(steps).find((g) => g.steps.includes(step))!
  const rule = ruleNumber(steps, step)
  const where = rule ? `Rule ${rule} of ${steps.filter((s) => !s.read).length}` : `${GROUP_NAME[group.id]}, ${group.steps.indexOf(step) + 1} of ${group.steps.length}`
  return (
    <Frame step={step.id} root={root}>
      <header className="mk-top">
        <Brand />
        <h1 className="mk-title"><span lang={langOf(title)}>{title}</span> <span className="mk-muted">T-SQL triggers, step by step</span></h1>
        {route === 'file' ? <ExportButton /> : <FileButton />}
        {!(wideHead && slot) && reading}
        <OpenButton />
        {/* shown on a narrow window only: there the map scrolls away and this header stays */}
        {lesson && <DataButton where="header" />}
        {route === 'file' && <button type="button" className="mk-btn" onClick={forgetProjectFile} data-testid="project-forget" title="Forget this file. Your progress stays for the next time you open it.">Close this project</button>}
        <CloseButton />
      </header>
      <div className="mk-wrap tp-wrap">
        <FileErrors />
        <IncomingProgress />
        {route === 'file' && <p className="mk-muted" data-testid="project-private">Opened from your file{opened && <> on <span data-testid="project-opened">{opened}</span></>}. It is read and kept in this browser; nothing is uploaded. If the file has changed since, open it again: this page shows the copy it kept.</p>}
        {route === 'file' && memoryOnly && <p className="mk-warn" data-testid="project-memory">This browser could not keep the file{memoryOnly === 'full' ? ': there is not enough room left in its storage for this site. It stays open until you close the page' : ''}: after a reload, open it again.</p>}
        {!saved && <p className="mk-warn" data-testid="project-unsaved">This browser does not keep data for this site. Your work is lost when you close the page: use Download .sql first.</p>}
        <StepTabs route={route} steps={steps} current={step} progress={progress} ready={isReady(open)} />
        {n === 1 && !stepDone(step, progress[step.id]) && <p className="tp-intro" lang={langOf(intro)}>{intro}</p>}
        <h2 className="tp-h"><span className="mk-muted">{where}</span> <span lang={langOf(step.title)}>{step.title}</span></h2>
        {lesson ? <Step key={step.id} step={step} lesson={lesson} /> : step.read ? <Reading key={step.id} step={step} read={step.read} /> : <Soon step={step} />}
      </div>
      {wideHead && slot && createPortal(reading, slot)}
    </Frame>
  )
}

/** The progress that came with a file: into an empty place it goes at once, over something of the learner's own after a press. */
function IncomingProgress() {
  const { route, project, steps, useProject } = useOpen()
  const incoming = useProjectFile((s) => s.incoming)
  const progress = useProject((s) => s.progress)
  const [loaded, setLoaded] = useState('')
  const mine = incoming && incoming.route === route && incoming.project === project.id ? incoming : null
  const here = Object.values(progress).some((p) => started(p) || p.quiz?.some((q) => q >= 0) || !!p.built || Object.values(p.defence ?? {}).some((d) => d.text.trim()))
  const ids = steps.map((s) => s.id)
  const take = () => {
    if (!mine) return
    useProject.getState().load(mine.raw)
    useProjectFile.setState({ incoming: null })
    setLoaded(mine.name)
  }
  useEffect(() => {
    if (mine && !here) take()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine])
  if (mine && here)
    return (
      <div className="mk-note" role="group" aria-label="Progress in the file" data-testid="copy-confirm">
        <p><b>In the file</b> ({mine.name}{mine.savedAt && <>, saved {new Date(mine.savedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</>}): {sumText(progressSum(steps, readRaw(mine.raw, ids)))}.</p>
        <p><b>Now here:</b> {sumText(progressSum(steps, progress))}.</p>
        <div className="mk-row">
          <button type="button" className="mk-btn primary" data-testid="copy-replace" onClick={take}>Use the file's progress</button>
          <button type="button" className="mk-btn" data-testid="copy-keep" onClick={() => useProjectFile.setState({ incoming: null })}>Keep what is here</button>
        </div>
        <p className="mk-muted">Code that is replaced stays under "Earlier versions" of its step.</p>
      </div>
    )
  return loaded ? <p className="mk-note" role="status" data-testid="copy-loaded"><b>Opened with your progress</b> from {loaded}: {sumText(progressSum(steps, progress))}.</p> : null
}

/** A step without code: cards to read, then questions. */
function Reading({ step, read }: { step: ProjectStep; read: ReadStep }) {
  const { steps, useProject } = useOpen()
  const mine = useProject((s) => s.progress[step.id])
  const patch = useProject((s) => s.patch)
  const left = read.quiz.filter((q, i) => !q.options[mine?.quiz?.[i] ?? -1]).length
  // the last introduction leads into the first rule, with its questions answered or not
  const startsRules = ruleNumber(steps, steps[steps.indexOf(step) + 1] ?? step) === 1
  return (
    <div className="tp-reading" data-testid="project-read">
      <StageMap stage={read.stage ?? 1} open={steps[0] === step} />
      <p className="tp-rule"><Words text={step.rule} /></p>
      {steps[0] === step && <><Origin /><AllLinks open={!read.blocks.some((b) => b.diagram)} /></>}
      {readRows(read.blocks).map((row) => row.length === 1
        ? <ReadCard key={row[0]} block={read.blocks[row[0]]} alone />
        : <div key={row[0]} className="tp-readrow" data-testid="read-row">{row.map((i) => <ReadCard key={i} block={read.blocks[i]} alone={false} />)}</div>)}
      <section className="mk-card" data-testid="project-quiz">
        <h3 className="mk-h3">Questions</h3>
        <Questions name={step.id} quiz={read.quiz} picked={mine?.quiz} onPick={(quiz) => patch(step.id, { quiz })} />
        <p role="status" data-testid="read-status">{left ? `This step is done when every question has an answer: ${left} to go.` : <b>This step is done.</b>}</p>
        {(!left || startsRules) && <NextStep step={step} quiet={!!left} />}
      </section>
      <YourFile />
    </div>
  )
}

function Soon({ step }: { step: ProjectStep }) {
  const { route, steps, lessons } = useOpen()
  const first = steps.find((s) => lessons[s.id])!
  return (
    <div className="mk-card" data-testid="project-soon">
      <p><b>Rule.</b> <Words text={step.rule} /></p>
      <p className="mk-muted">This step is coming soon. Its example, hints and checks are being written.</p>
      <a className="mk-btn primary" href={projectHash(route, first.id)}>Go to step {steps.indexOf(first) + 1}</a>
    </div>
  )
}

function save({ project, useProject }: Open) {
  download(projectFile(project, useProject.getState().progress), projectFileName(project), 'application/sql;charset=utf-8')
}

/** On a project of one's own the header leads to the export: the card says what is not in it yet. */
function ExportButton() {
  const { steps, useProject } = useOpen()
  const code = steps.filter((s) => !s.read).length
  const left = useProject((s) => notExported(steps, s.progress).length)
  return (
    <button type="button" className="mk-btn tp-download" data-testid="project-export-open" onClick={() => {
      document.querySelector('[data-testid="project-file"]')?.scrollIntoView({ block: 'center' })
      document.querySelector<HTMLElement>('[data-testid="project-export"]')?.focus({ preventScroll: true })
    }}>
      <Download size={15} aria-hidden="true" /> <span>Export SQL</span> <span className="mk-muted tp-count">{code - left} of {code} rules</span>
    </button>
  )
}

function FileButton() {
  const open = useOpen()
  const { steps } = open
  const code = steps.filter((x) => !x.read)
  const count = open.useProject((s) => code.filter((x) => s.progress[x.id]?.passed).length)
  return (
    <button type="button" className="mk-btn tp-download" onClick={(e) => e.detail < 2 && save(open)} data-testid="project-download" title="The tables, their rows and your triggers in one file for SQL Server (SSMS)">
      <Download size={15} aria-hidden="true" /> <span>Download .sql</span> <span className="mk-muted tp-count">{count} of {code.length} rules</span>
    </button>
  )
}

/** "Run this case" and "Copy for SQL Server" of a case. */
interface CaseTools {
  ran: Record<string, Ran>
  run: (c: ProjectCase) => void
  staleRun: (id: string) => boolean
  project: Open['project']
}

function CaseActions({ c, tools }: { c: ProjectCase; tools: CaseTools }) {
  const running = tools.ran[c.id]?.status === 'running'
  return (
    <div className="mk-row tp-case-actions">
      <button type="button" className="mk-btn" onClick={() => tools.run(c)} disabled={running} data-testid={`run-case-${c.id}`}>
        {running ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />} Run this case
      </button>
      <CopyButton label="Copy for SQL Server" text={() => caseScript(tools.project, c)} testId={`copy-case-${c.id}`} />
    </div>
  )
}

/** What came out of a case, against what it expects: the rows, the errors, the triggers that fired. */
function caseParts(c: ProjectCase, r: CaseResult | undefined) {
  const want = expectedRows(c.expect)
  const failed = !!r && !r.ok
  // a refusal the case asks for is not a mistake: it is said, quietly
  const errors = r?.errors.map((e, i) => <p key={i} className={c.fails && r.ok ? 'tp-none' : 'tp-err'}>{e}</p>)
  const got = r && (
    <div className="tp-cell"><span className="tp-lab">Got</span><Rows columns={c.columns} rows={r.rows} other={want} label={`Got in case ${c.id}`} />{failed && errors}</div>
  )
  const expected = <div className="tp-cell"><span className="tp-lab">Expected{c.fails ? ': refused with an error, and then' : ''}</span><Rows columns={c.columns} rows={want} label={`Expected in case ${c.id}`} /></div>
  return { failed, errors, got, expected }
}

/** A case. Before Check and after it passes: what it tries and what is expected, what came out folded away. After it fails: a
 *  whole row, Expected beside Got, with the errors and the triggers that fired. */
function CaseRow({ c, r, stale, tools }: { c: ProjectCase; r?: CaseResult; stale: boolean; tools?: CaseTools }) {
  const { failed, errors, got, expected } = caseParts(c, r)
  return (
    <li className="tp-case" data-testid={`case-${c.id}`} data-result={r ? (r.ok ? 'pass' : 'fail') : undefined} data-stale={stale || undefined}>
      <div className="tp-what">
        <span><b>{c.id}</b> <span lang={langOf(c.what)}>{c.what}</span></span>
        {r && <span className="tp-badge" data-ok={r.ok || undefined}>{r.ok ? 'PASS' : 'FAIL'}</span>}
      </div>
      <div className="tp-pair">
        {expected}
        {failed && got}
      </div>
      {!failed && errors}
      <div className="tp-folds">
        <details className="tp-statement"><summary>The statement</summary><SqlPre code={c.do} /></details>
        {r?.ok && (
          <details className="tp-got">
            <summary>{r.trace?.firings.length ? 'Got, and triggers that fired' : 'Got'}</summary>
            {got}
            {r.trace && <div className="tp-trace"><TriggerTrace trace={r.trace} /></div>}
          </details>
        )}
      </div>
      {failed && r?.trace && <div className="tp-trace"><TriggerTrace trace={r.trace} /></div>}
      {tools && <CaseActions c={c} tools={tools} />}
      {tools?.ran[c.id] && <CaseRun c={c} ran={tools.ran[c.id]} stale={tools.staleRun(c.id)} onStop={stopProject} />}
    </li>
  )
}

/** Under the row of a case in the table of cases: all of it at once. */
function CaseDetail({ c, r, tools }: { c: ProjectCase; r?: CaseResult; tools: CaseTools }) {
  const { failed, errors, got, expected } = caseParts(c, r)
  return (
    <div className="tp-case-detail">
      <div className="tp-trio">
        <div className="tp-cell"><span className="tp-lab">The statement</span><SqlPre code={c.do} /></div>
        {expected}
        {got}
      </div>
      {!failed && errors}
      {r?.trace && <div className="tp-trace"><TriggerTrace trace={r.trace} /></div>}
      <CaseActions c={c} tools={tools} />
      {tools.ran[c.id] && <CaseRun c={c} ran={tools.ran[c.id]} stale={tools.staleRun(c.id)} onStop={stopProject} />}
    </div>
  )
}

// ---- the step ----

type Checked =
  | { status: 'idle' }
  | { status: 'running'; message: string }
  | { status: 'problem'; problem: DraftProblem }
  | { status: 'stopped' }
  | { status: 'done'; results: CaseResult[]; earlier: CaseResult[]; code: string; ok: boolean; /** all cases would pass with these texts written with their own capitals */ capital?: string; /** failed cases that pass with the ready code of the rules not done yet */ needs: string[] }

/** The rule in four lines. Their names follow the language of the lines, as on the time line. */
function Brief({ brief }: { brief: NonNullable<StepLesson['brief']> }) {
  const lang = langOf(brief.task)
  const names = lang === 'ru' ? ['Задача', 'Без триггера', 'Что требуется', 'Как решаем'] : ['The task', 'Without the trigger', 'What is asked', 'How we solve it']
  return (
    <dl className="tp-brief" lang={lang} data-testid="project-brief">
      {[brief.task, brief.wrong, brief.need, brief.how].map((v, i) => <div key={names[i]}><dt>{names[i]}</dt><dd><Words text={v} /></dd></div>)}
    </dl>
  )
}

function Step({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const open = useOpen()
  const { useProject } = open
  // the map follows the student: the card a hand or the keyboard is in says the stage, and Check is one of its own
  const [stage, setStage] = useState(() => {
    const p = useProject.getState().progress[step.id]
    return openingStage(stepDone(step, p), !!p?.level || p?.draft !== undefined || !!p?.passed)
  })
  const root = useRef<HTMLDivElement>(null)
  const follow = (e: { target: EventTarget }) => {
    const n = e.target instanceof Element && e.target.closest('[data-stage]')?.getAttribute('data-stage')
    if (n) setStage(Number(n))
  }
  const patch = useProject((s) => s.patch)
  const kept = useProject((s) => s.progress[step.id]?.folded)
  const folded = (n: number) => !!kept?.includes(n)
  const list = (l: readonly number[]) => (l.length ? [...l] : undefined)
  const toggle = (n: number) => {
    const now = useProject.getState().progress[step.id]
    const next = toggleStage(n, now?.folded, now?.opened)
    patch(step.id, { folded: list(next.folded), opened: list(next.opened) })
  }
  /** "Fold stages 1-4" and "Unfold all": by hand, so what is unfolded stays open */
  const foldAll = (fold: boolean) => patch(step.id, { folded: fold ? [...FOLDABLE] : undefined, opened: fold ? undefined : [...FOLDABLE] })
  const allFolded = FOLDABLE.every(folded)
  /** A move on to stage `to` folds what was read before it; `anchor` stays where it is on the screen, or nothing folds. */
  const moveTo = useCallback((to: number, anchor?: Element | null, held?: { top: number; scroll: number } | null) => {
    const now = useProject.getState().progress[step.id]
    const next = foldOnMove(to, now?.folded, now?.opened)
    if (!next) return
    const page = root.current?.closest<HTMLElement>('.tp-root')
    const before = held?.top ?? anchor?.getBoundingClientRect().top
    const scrolled = held?.scroll ?? page?.scrollTop ?? 0
    flushSync(() => patch(step.id, { folded: next }))
    if (!page || !anchor || before === undefined) return
    page.scrollTop += anchor.getBoundingClientRect().top - before
    // a page that got too short cannot hold the anchor: the second press of a double click would land on something else, so this
    // fold waits for the next move
    if (Math.abs(anchor.getBoundingClientRect().top - before) < 2) return
    flushSync(() => patch(step.id, { folded: now?.folded }))
    page.scrollTop = scrolled
  }, [patch, step.id, useProject])
  /** The first typing or Insert. The place is measured now: by the next frame the editor has scrolled to its cursor. */
  const begin = () => {
    const desk = root.current?.querySelector('.tp-desk')
    const page = root.current?.closest<HTMLElement>('.tp-root')
    const held = desk && page ? { top: desk.getBoundingClientRect().top, scroll: page.scrollTop } : null
    // three frames on: Insert puts the old scroll position back on the next two, which would undo the scroll of a fold
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => moveTo(5, desk, held))))
  }
  // what the last Check said of the cases of this step: the line of a folded stage 3 says it too
  const [verdict, setVerdict] = useState<{ passed: number; of: number; failed: string[] } | null>(null)
  /** after the page is drawn: a folded stage has no place to scroll to */
  const show = (selector: string) => requestAnimationFrame(() => {
    const at = root.current?.querySelector<HTMLElement>(selector)
    if (at) scrollToStage(at)
    at?.focus({ preventScroll: true })
  })
  const go = (n: number) => {
    setStage(n)
    if (folded(n)) toggle(n)
    moveTo(n)
    // the export card stands under the grid
    if (n === 7) { const file = document.querySelector<HTMLElement>('[data-testid="project-file"]'); return void (file && scrollToStage(file)) }
    show(n <= 4 ? `[data-fold="${n}"]` : `[data-stage="${n}"][data-main], [data-stage="${n}"]`)
  }
  useStageScroll(root, setStage)
  useFocusOnCode(root)
  /** the line of stage 3: with a failed case, it leads to the first */
  const cases = () => {
    const first = folded(3) ? verdict?.failed[0] : undefined
    toggle(3)
    if (first) requestAnimationFrame(() => root.current?.querySelector(`[data-testid="case-${first}"]`)?.scrollIntoView({ block: 'center' }))
  }
  const day = useDay(open.project, step, lesson.guess.rows)
  const view = useView(step)
  const tableNames = open.project.tables.filter((t) => step.tables.includes(t.name)).map((t) => t.name)
  const learn = [lesson.theory?.length ? 'theory' : '', lesson.story ? '' : 'an example', lesson.quiz?.length ? `${lesson.quiz.length} quick question${lesson.quiz.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')
  return (
    <>
    <StageMap stage={stage} open={false} onPick={go} extra={<DataButton where="map" />} />
    <div className="tp-tools">
      <button type="button" className="mk-btn" data-testid="fold-all" onClick={() => foldAll(!allFolded)}>{allFolded ? 'Unfold all' : 'Fold stages 1-4'}</button>
      <button type="button" className="mk-link tp-progress-link" data-testid="progress-link" onClick={() => {
        const at = document.querySelector('[data-testid="progress-files"]')
        const more = at?.closest('details')
        if (more) more.open = true
        at?.scrollIntoView({ block: 'center' })
        at?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
      }}>Save or load progress</button>
      {!!lesson.defence?.length && <DefenceLink step={step} />}
    </div>
    <div className="tp-grid" ref={root} onPointerDownCapture={follow} onFocusCapture={follow}>
      <Work step={step} lesson={lesson} day={day} onCheck={() => setStage(6)} onVerdict={setVerdict} onBegin={begin}
        before={
          <>
            <Fold n={1} className="tp-rulecard" folded={folded(1)} onToggle={() => toggle(1)} summary={<span lang={langOf(lesson.brief?.task ?? step.rule)}>{plainText(lesson.brief?.task ?? step.rule)}</span>}>
              <div>
                <h3 className="mk-h3">Rule</h3>
                {lesson.simple && <p className="tp-simple" lang={langOf(lesson.simple)} data-testid="project-simple"><b>In simple words.</b> <Words text={lesson.simple} /></p>}
                {lesson.flow && <FlowRows flow={lesson.flow} label="What the rule changes" />}
                <div className="tp-rule1">
                  <blockquote className="tp-rule" data-testid="project-rule"><Words text={step.rule} /></blockquote>
                  {lesson.brief && <Brief brief={lesson.brief} />}
                </div>
                {!!lesson.blocks?.length && (
                  <div className="tp-rule-blocks" data-testid="rule-blocks">
                    <h4 className="tp-h4">{blockCount(lesson.blocks.length)}</h4>
                    <ol>{lesson.blocks.map((b, i) => <li key={b.from}><span className="tp-block-n" aria-hidden="true">{i + 1}</span> <Words text={b.question} /></li>)}</ol>
                  </div>
                )}
              </div>
            </Fold>
            <Fold n={2} className="tp-place" folded={folded(2)} onToggle={() => toggle(2)} summary={tableNames.join(', ')}>
              <Tables step={step} wide rows={day && {
                view, count: day.rows?.length ?? 0, node: <><ViewSwitch step={step} /><div className="tp-place-fill">
                  {view === 'table' || !day.rows ? <DayView step={step} day={day} /> : <>
                    {/* the unseen table keeps the place: the time line lies over it and scrolls, so nothing around moves */}
                    <div className="tp-sizer" aria-hidden="true"><DayTable step={step} day={day} sizer /></div>
                    <div className="tp-over" tabIndex={0} role="group" aria-label="Time line of the rows"><DayView step={step} day={day} /></div>
                  </>}
                </div></>,
              }} />
            </Fold>
          </>
        }
        cases={(card) => (
          <Fold n={3} folded={folded(3)} onToggle={cases} summary={verdict?.failed.length ? <b className="tp-fold-bad">{verdict.passed} of {verdict.of} pass, failed: {verdict.failed.join(', ')}</b> : `${step.cases.length} case${step.cases.length === 1 ? '' : 's'}, guess first`}>
            {card}
            <Guess step={step} lesson={lesson} day={day} />
          </Fold>
        )}
        after={
          <Fold n={4} folded={folded(4)} onToggle={() => toggle(4)} summary={learn}>
            {!!lesson.theory?.length && (
              <section className="mk-card tp-theory" data-testid="project-theory" data-stage={4} tabIndex={-1}>
                <h3 className="mk-h3">Theory</h3>
                <TheoryText theory={lesson.theory} />
              </section>
            )}
            {!lesson.story && <Example lesson={lesson} />}
            <Quiz step={step} lesson={lesson} />
            <div className="tp-continue"><button type="button" className="mk-btn primary" onClick={() => go(5)} data-testid="continue-write">Continue: write it</button></div>
          </Fold>
        } />
    </div>
    </>
  )
}

// the code card is about 550-900 px high: on a taller window it would never fill half of the page
const FULL_HD_PAGE = 900

/** "Focus on step 5" (under "Aa"): while the code is what the screen is about, the page around it is a shade darker. A wide
 *  window only: a phone has no margins. */
function useFocusOnCode(grid: React.RefObject<HTMLElement | null>) {
  const on = useStageLook((s) => s.shade)
  useEffect(() => {
    const page = grid.current?.closest<HTMLElement>('.tp-root')
    if (!page || !on) return
    let was = false
    const look = () => {
      const card = page.querySelector('.tp-codecard')
      let part = 0
      if (card && wide()) {
        const [c, p] = [card.getBoundingClientRect(), page.getBoundingClientRect()]
        part = Math.max(0, Math.min(c.bottom, p.bottom) - Math.max(c.top, p.top)) / Math.min(p.height, FULL_HD_PAGE)
      }
      was = focusOnCode(was, part)
      page.toggleAttribute('data-focus5', was)
    }
    look()
    page.addEventListener('scroll', look, { passive: true })
    window.addEventListener('resize', look)
    // a fold, another level or the words of a Check move the code without a scroll
    const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(look)
    if (grid.current) grown?.observe(grid.current)
    return () => {
      grown?.disconnect()
      page.removeEventListener('scroll', look)
      window.removeEventListener('resize', look)
      page.removeAttribute('data-focus5')
    }
  }, [on, grid])
}

/** The questions of the defence are at the foot of the page: this says they are there, and leads to them. */
function DefenceLink({ step }: { step: ProjectStep }) {
  const { useProject, defenceKeys } = useOpen()
  const keys = defenceKeys[step.id] ?? []
  const kept = useProject((s) => s.progress[step.id]?.defence)
  const written = keys.filter((k) => kept?.[k]?.text.trim()).length
  return (
    <p className="tp-defend-link">
      <button type="button" className="mk-link" data-testid="defence-link" onClick={() => {
        const card = document.querySelector('[data-testid="project-defence"]')
        const fold = card?.querySelector('details')
        if (fold) fold.open = true
        card?.scrollIntoView({ block: 'center' })
        card?.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true })
      }}>Defend it aloud</button> <span className="mk-muted">{written} of {keys.length} written</span>
    </p>
  )
}

function Quiz({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const { useProject } = useOpen()
  const kept = useProject((s) => s.progress[step.id]?.quiz)
  const patch = useProject((s) => s.patch)
  const quiz = lesson.quiz
  if (!quiz?.length) return null
  const answered = quiz.filter((_, i) => (kept?.[i] ?? -1) >= 0).length
  return (
    <section className="mk-card" data-testid="project-quiz" data-stage={4}>
      {/* folded: with the theory and the questions both open the stage is two screens high */}
      <details className="tp-quizfold">
        <summary><h3 className="mk-h3">Quick questions</h3> <span className="mk-muted">{quiz.length}, {answered ? `${answered} answered` : 'open to answer'}</span></summary>
        <Questions name={step.id} quiz={quiz} picked={kept} onPick={(q) => patch(step.id, { quiz: q })} />
      </details>
    </section>
  )
}

/** From this width of its own box the list of a rule stands in two columns. */
const TWO_COLUMNS_FROM = 620

function Tables({ step, shown, wide, rows }: { step: ProjectStep; /** the rows are read without a press */ shown?: boolean; /** two columns where there is room */ wide?: boolean
  /** the rows of the day: on a wide screen they stand beside the descriptions, their lines taller to reach about the same height */
  rows?: { view: 'table' | 'timeline'; count: number; node: ReactNode } | null }) {
  const { project } = useOpen()
  const mine = project.tables.filter((t) => step.tables.includes(t.name))
  const parts = useMemo(() => splitSetup(project.setup), [project.setup])
  // measured, not a CSS grid: the page is read column by column as it is seen, and in one column in the order of the file
  const box = useRef<HTMLDivElement>(null)
  const [two, setTwo] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!wide || !el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([e]) => setTwo(e.contentRect.width >= TWO_COLUMNS_FROM))
    watch.observe(el)
    return () => watch.disconnect()
  }, [wide])
  const aboutOf = (t: (typeof mine)[number]) => step.about?.[t.name] ?? t.about
  const all = mine.map((_, i) => i)
  const columns = two && mine.length > 1
    // about how many lines each one takes
    ? twoColumns(mine.map((t) => 2 + aboutOf(t).split('\n').reduce((n, l) => n + Math.ceil(l.length / 75 || 1), 0) + Math.ceil(t.columns.length / 75)))
    : [all]
  const list = (
    <div ref={box} className="tp-tables-box" data-columns={columns.length}>
      {columns.map((c, n) => (
        <dl key={n} className="tp-tables">
          {c.map((i) => <div key={mine[i].name}><dt className="mono">{mine[i].name}</dt><dd><About text={aboutOf(mine[i])} /><div className="tp-cols"><span className="tp-cols-h">Columns</span> <span className="mono mk-muted">{mine[i].columns}</span></div></dd></div>)}
        </dl>
      ))}
    </div>
  )
  const more = (
    <>
      <TableRows names={mine.map((t) => t.name)} show={step.show} shownAtOnce={shown} />
      <details className="mk-ref tp-sqlwin">
        <summary>All {parts.count} tables and their rows (SQL)</summary>
        {project.source && <p className="mk-muted" data-testid="project-source"><Words text={project.source} /></p>}
        <div className="tp-sqlparts">
          <div><h4 className="tp-h4">Tables</h4><SqlPre code={parts.tables} className="tp-setup" /></div>
          {parts.rows && <div><h4 className="tp-h4">Our test rows</h4><SqlPre code={parts.rows} className="tp-setup" /></div>}
        </div>
      </details>
    </>
  )
  // without rows of the day the diagram of links stands beside the descriptions, where the window has room
  if (!rows) return <>{wide ? <div className="tp-placelinks">{list}<TableLinks names={step.tables} /></div> : list}{more}</>
  // one box whatever the width: the list of tables stays where it is, and the columns are only a matter of CSS
  return (
    <div className="tp-place2box">
      <div className="tp-place2" data-view={rows.view} style={{ '--tp-rows': rows.count } as CSSProperties}>
        <div>{list}</div>
        <div className="tp-place-rows">{rows.node}<div><TableLinks names={step.tables} />{more}</div></div>
      </div>
    </div>
  )
}

/** What stops the code: one main mistake in plain words where it can be told, and the database's own words. */
function Problem({ problem, code, board, place }: { problem: DraftProblem; code: string; board: CodeLine[] | null; place: Place }) {
  const { project } = useOpen()
  // a problem found before the run is in plain words already, and names its place itself
  const plain = problem.kind === 'error' && problem.line === undefined ? plainError(code, project.tables) : null
  const said = problem.text.replace(/in the command that begins on line (\d+)|\bline (\d+)\b/g, (m, a, b) => {
    const at = place(0, Number(a ?? b))
    return at.startsWith('in field') ? at : m
  })
  return (
    <div className="tp-problem" data-testid="project-problem" data-kind={problem.kind}>
      <b>{problem.title}</b>
      {plain ? (
        <>
          <p data-testid="plain-error">{place(0, plain.line).replace(/^./, (c) => c.toUpperCase())}: {plain.message}</p>
          <p className="mk-muted">The database says: {said}</p>
        </>
      ) : <p>{said}</p>}
      {problem.kind === 'error' && problem.line === undefined && !plain && <Spot code={code} message={problem.text} board={board} />}
    </div>
  )
}

/** The line to look at, and on a level with blanks the blank in it. */
function Spot({ code, message, board }: { code: string; message: string; board: CodeLine[] | null }) {
  const { project } = useOpen()
  const spot = errorSpot(code, message, project.tables)
  if (!spot) return null
  // on Tiles and Type every answer is one line, so the lines of the board are the lines of the code; on Lines no number is said
  const blanks = board && code.split('\n').length === board.length ? blanksOf(board.filter((l) => l.line === spot.line)).map((b) => b.n) : []
  return (
    <div data-testid="error-spot">
      <p><b>Look at line {spot.line}{blanks.length > 0 && `, blank ${blanks.join(' and ')}`}.</b> {spot.tip}</p>
      <pre className="mono gd-code">{spot.text}</pre>
    </div>
  )
}

interface TableData {
  name: string
  header: string[]
  rows: (string | number | null)[][]
  /** the rows of this rule, where the step says which they are */
  mine?: (string | number | null)[][]
}

/** The rows the tables of the rule start with, read from the database itself. With `show`, first the columns and the rows that
 *  matter for the rule. */
function TableRows({ names, show: first, shownAtOnce }: { names: string[]; show?: ProjectStep['show']; shownAtOnce?: boolean }) {
  const { project } = useOpen()
  const [shown, setShown] = useState<{ message?: string; tables?: TableData[]; error?: string }>({})
  const read = async () => {
    setShown({ message: 'Reading the tables…' })
    try {
      const tables = await withProjectDb(project.database, async (db) => {
        await db.fresh(project.setup, [])
        const out: TableData[] = []
        const rowsOf = async (query: string) => {
          const r = await db.run(query)
          if (!r.table) throw new Error(r.errors.join('\n'))
          return r.table
        }
        for (const name of names) {
          const where = first?.[name]?.where
          out.push({ name, ...(await rowsOf(`SELECT * FROM ${name}`)), ...(where ? { mine: (await rowsOf(`SELECT * FROM ${name} WHERE ${where}`)).rows } : {}) })
        }
        return out
      }, (message) => setShown({ message }))
      setShown({ tables })
    } catch (e) {
      setShown({ error: words(e) })
    }
  }
  const show = () => {
    if (shown.message) return
    if (shown.tables) return setShown({})
    void read()
  }
  useEffect(() => {
    if (shownAtOnce) void read()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownAtOnce])
  return (
    <div data-testid="table-rows">
      <button type="button" className="mk-btn" onClick={show} disabled={!!shown.message} aria-expanded={!!shown.tables}>
        {shown.message ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}{shown.tables ? 'Hide the rows' : 'Show the rows as tables'}
      </button>
      {shown.message && <span className="mk-muted" role="status"> {shown.message}</span>}
      {shown.error && <p className="tp-err" role="alert">{shown.error} Press the button to try again.</p>}
      {shown.tables?.map((t) => <OneTable key={t.name} table={t} columns={first?.[t.name]?.columns} />)}
    </div>
  )
}

function OneTable({ table: t, columns }: { table: TableData; columns?: string[] }) {
  const [allColumns, setAllColumns] = useState(false)
  const [allRows, setAllRows] = useState(false)
  const lower = columns?.map((c) => c.toLowerCase())
  const picked = lower ? t.header.flatMap((h, i) => (lower.includes(h.toLowerCase()) ? [i] : [])) : []
  const cut = !allColumns && picked.length > 0 && picked.length < t.header.length
  const rows = !allRows && t.mine ? t.mine : t.rows
  return (
    <div className="tp-table-rows" data-testid={`rows-${t.name}`}>
      <b className="mono">{t.name}</b> <span className="mk-muted">{rows.length === t.rows.length ? `${rows.length} rows` : `${rows.length} of ${t.rows.length} rows`}</span>
      {picked.length > 0 && picked.length < t.header.length && <button type="button" className="mk-link" aria-pressed={allColumns} onClick={() => setAllColumns(!allColumns)}>{allColumns ? 'Only the columns of the rule' : `All ${t.header.length} columns`}</button>}
      {t.mine && t.mine.length < t.rows.length && <button type="button" className="mk-link" aria-pressed={allRows} onClick={() => setAllRows(!allRows)}>{allRows ? 'Only the rows of the rule' : 'All rows'}</button>}
      <Rows columns={cut ? picked.map((i) => t.header[i]) : t.header} rows={cut ? rows.map((r) => picked.map((i) => r[i])) : rows} label={`Rows of ${t.name}`} />
    </div>
  )
}

function Example({ lesson }: { lesson: StepLesson }) {
  const e = lesson.example
  const { project } = useOpen()
  const [run, setRun] = useState<{ message?: string; result?: ScriptRun; error?: string }>({})
  const exec = async () => {
    if (run.message) return
    setRun({ message: 'Running…' })
    try {
      const result = await withProjectDb(project.database, async (db) => {
        await db.fresh(e.setup, [e.code])
        return db.run(e.then)
      }, (message) => setRun({ message }))
      setRun({ result })
    } catch (x) {
      setRun({ error: words(x) })
    }
  }
  return (
    <section className="mk-card" data-testid="project-example" data-stage={4} tabIndex={-1}>
      <h3 className="mk-h3">Example, on another table</h3>
      <p lang={langOf(e.title)}><b>{e.title}.</b></p>
      <AnnotatedCode code={e.code} notes={e.notes} colour={sqlNodes} />
      <p className="tp-try">Then a command with several rows:</p>
      <SqlPre code={e.then} />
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
          <p><Words text={e.sees} /></p>
          <TriggerTrace trace={run.result.trace} />
        </div>
      )}
    </section>
  )
}

/** The step's rule told about other tables: what matches what, one question, then the solved code that runs. */
function Story({ lesson, title, named }: { lesson: StepLesson; title: string; /** of the details that open one at a time */ named?: string }) {
  const story = lesson.story!
  const [shown, setShown] = useState(false)
  return (
    <details className="tp-story" data-testid="project-story" name={named}>
      <summary>{title}</summary>
      <ul className="tp-pairs">{story.pairs.map(([here, there], i) => <li key={i}><span><Words text={here} /></span> <span aria-hidden="true">→</span><span className="tp-sr">=</span> <span><Words text={there} /></span></li>)}</ul>
      <p><b><Words text={story.ask} /></b></p>
      {!shown ? <button type="button" className="mk-btn" onClick={() => setShown(true)} data-testid="story-answer">Show the answer</button> : (
        <>
          <p role="status"><Words text={story.answer} /></p>
          <Example lesson={lesson} />
        </>
      )}
    </details>
  )
}

function Guess({ step, lesson, day }: { step: ProjectStep; lesson: StepLesson; day: Day | null }) {
  const g = lesson.guess
  const { project, useProject } = useOpen()
  const [yes, no] = g.words ?? ['Saved.', 'Left out.']
  const kept = useProject((s) => s.progress[step.id]?.guess)
  const answered = kept?.length === g.rows.length ? kept : null
  const patch = useProject((s) => s.patch)
  const [ticks, setTicks] = useState<boolean[]>(() => answered ?? g.rows.map(() => false))
  const right = answered ? g.rows.filter((r, i) => r.yes === answered[i]).length : 0
  const refs = timelineRefs(g.rows)
  const view = useView(step)
  const timed = !!day && refs.length > 0
  // folded under the cases, which fill the screen; a guess already made is shown with its step
  const [openAtStart] = useState(!!answered)
  return (
    <section className="mk-card" data-testid="project-guess" data-stage={3} data-rows={(timed ? view === 'table' : commandOf(g.statement)) ? '' : undefined} data-strips={timed && view === 'timeline' ? '' : undefined}
      onPointerEnter={() => useDataPanel.getState().look(timelineRefs(g.rows))} onFocus={() => useDataPanel.getState().look(timelineRefs(g.rows))}>
      <details className="tp-quizfold" open={openAtStart || undefined}>
      <summary><h3 className="mk-h3">Guess first</h3> <span className="mk-muted">{answered ? `${right} of ${g.rows.length} right` : 'predict what one command does, then see the rows'}</span></summary>
      {timed && <div className="tp-guess-head"><ViewSwitch step={step} /></div>}
      <div className="tp-guessbox">
        <div className="tp-guesscols">
          <div className="tp-guess-ask">
            <p><Words text={g.prompt} /></p>
            <details className="mk-ref"><summary>The statement</summary><SqlPre code={g.statement} /></details>
          </div>
          {timed && view === 'table' && <div className="tp-guess-data"><DayTable step={step} day={day} refs={refs} /></div>}
          {!timed && commandOf(g.statement) && <div className="tp-guess-data"><CommandRows project={project} statement={g.statement} /></div>}
          <ul className="tp-guess">
            {g.rows.map((r, i) => (
              <li key={i} data-right={answered ? answered[i] === r.yes : undefined}>
                <label>
                  <input type="checkbox" checked={(answered ?? ticks)[i]} disabled={!!answered} onChange={(e) => setTicks(ticks.map((t, j) => (j === i ? e.target.checked : t)))} /> <span lang={langOf(r.label)}>{r.label}</span>
                </label>
                {day && view === 'timeline' && r.ref !== undefined && <div className="tp-tl tp-tl-guess"><Strip step={step} day={day} moment={r} /></div>}
                {answered && <p className="tp-because"><b lang={langOf(r.yes ? yes : no)}>{r.yes ? yes : no}</b> <Words text={r.why} /></p>}
              </li>
            ))}
          </ul>
          <div className="tp-guess-act">
            {answered ? (
              <div role="status">
                <p><b>{right} of {g.rows.length} right.</b> <Words text={g.after} /></p>
                <button type="button" className="mk-link" onClick={() => { patch(step.id, { guess: undefined }); setTicks(g.rows.map(() => false)) }}>Guess again</button>
              </div>
            ) : (
              <button type="button" className="mk-btn" onClick={() => patch(step.id, { guess: ticks })} data-testid="guess-answer">Show the answer</button>
            )}
          </div>
        </div>
      </div>
      </details>
    </section>
  )
}

/** The hints of the rule, one at a time; the solution, once shown, takes their place. */
function RuleHints({ hints, of, solution }: { hints: string[]; of: number; solution: ReactNode }) {
  const count = hints.length + (solution ? 1 : 0)
  const [at, setAt] = usePage(count)
  const [shut, setShut] = useState(false)
  // a hint just opened is in sight
  useEffect(() => setShut(false), [count])
  return (
    <>
      <div className="tp-hints" data-testid="project-hints" role="status">
        {!shut && <Pager at={at} count={count} name={solution && at === hints.length ? 'Answer' : hintName(at, of)} onAt={setAt} />}
        <button type="button" className="mk-link tp-hint-hide" aria-expanded={!shut} onClick={() => setShut(!shut)}>{shut ? `Show the hint${count > 1 ? 's' : ''}` : 'Hide'}</button>
        {!shut && at < hints.length && <p><Words text={hints[at]} /></p>}
      </div>
      {!shut && solution && at === hints.length && solution}
    </>
  )
}

/** The text of the line before and after the cursor, in a field or in the editor. */
function cursorIn(target: HTMLElement): [string, string] | null {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const at = target.selectionStart ?? 0
    return [target.value.slice(0, at), target.value.slice(at)]
  }
  const sel = getSelection()
  const node = sel?.anchorNode
  const line = (node instanceof Element ? node : node?.parentElement)?.closest('.cm-line')
  if (!sel || !node || !line) return null
  const range = document.createRange()
  range.setStart(line, 0)
  range.setEnd(node, sel.anchorOffset)
  const before = range.toString()
  return [before, line.textContent!.slice(before.length)]
}

function Work({ step, lesson, day, onCheck, onVerdict, onBegin, before, cases, after }: { step: ProjectStep; lesson: StepLesson; day: Day | null; onCheck: () => void; /** the first typing in the code */ onBegin: () => void; onVerdict: (v: { passed: number; of: number; failed: string[] } | null) => void; before: ReactNode; cases: (card: ReactNode) => ReactNode; after: ReactNode }) {
  const open = useOpen()
  const { project, steps, useProject } = open
  const { theme } = useCodeTheme()
  const editor = useMemo(() => editorFor(open, step), [open, step])
  const progress = useProject((s) => s.progress)
  const mine = progress[step.id]
  const { patch, update } = useProject.getState()
  const levels = useMemo(() => levelsOf(step, lesson), [step, lesson])
  const levelled = levels.length > 1
  const level = openLevel(levels, mine, !!lesson.gaps?.length)
  const skeleton = lesson.gaps?.length ? '' : lesson.start
  const [text, setText] = useState(() => startText(steps, progress, step, skeleton))
  // the editor keeps its own text: a new `epoch` makes it again when the text comes from elsewhere
  const [epoch, setEpoch] = useState(0)
  const [checked, setChecked] = useState<Checked>({ status: 'idle' })
  const outside = useProject((s) => s.outside)
  const seenOutside = useRef(outside)
  useEffect(() => {
    if (seenOutside.current === outside) return
    seenOutside.current = outside
    const now = startText(steps, useProject.getState().progress, step, skeleton)
    if (now === text) return
    setText(now)
    setEpoch((e) => e + 1)
    setChecked({ status: 'idle' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outside])
  const busy = useRef(false)
  const root = useRef<HTMLElement>(null)
  const insert = useRef<((snippet: string) => void) | null>(null)
  const rewrite = useRef<((edits: (doc: string) => Edit[]) => void) | null>(null)
  const result = useRef<HTMLDivElement>(null)
  // the start of the result comes into sight, and a page where it is already in sight does not move
  useEffect(() => {
    if (checked.status !== 'done' && checked.status !== 'problem') return
    const at = result.current
    const page = at?.closest('.tp-root')
    if (!at || !page) return
    if (!wide()) return void at.scrollIntoView({ block: 'nearest' })
    const [r, p] = [at.getBoundingClientRect(), page.getBoundingClientRect()]
    const short = r.top + 90 - p.bottom // its heading and the first line
    if (short > 0) page.scrollBy(0, short)
    else if (r.top < p.top) at.scrollIntoView({ block: 'center' })
  }, [checked])
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  const missing = missingBefore(steps, progress, step.id)
  const say = (c: Checked) => alive.current && setChecked(c)
  /** ready code for the rules before that are not passed; what the student wrote stays */
  const fromHere = () => {
    update((fresh) => startFromHere(steps, fresh, step.id))
    const next = useProject.getState().progress
    if (next[step.id]?.draft === undefined) replace(startText(steps, next, step, skeleton), false)
  }

  // ---- the open level ----
  const work = mine?.levels?.[level]
  const board = useMemo(() => (level === 'tiles' || level === 'type' || level === 'lines' ? levelCode(step, lesson, level) : null), [step, lesson, level])
  const blanks = useMemo(() => (board ? blanksOf(board) : []), [board])
  const answers = useMemo(() => knownAnswers(blanks, work?.answers, level === 'tiles' ? tilesOf(blanks) : undefined), [blanks, work, level])
  const made = board ? assemble(board, answers) : { code: level === 'see' ? ownSolution(step) : text, missing: [] }
  const hinted = useMemo(() => keptHints(blanks, work?.hints), [blanks, work])
  const [empty, setEmpty] = useState<string[]>([])
  // "Show which answers differ": asked for after a Check that failed, and gone with the next one
  /** the answers as the last Check took them */
  const sent = useRef<Record<string, string>>({})
  // ---- Review my draft (Blank) ----
  const [reviewing, setReviewing] = useState(false)
  // the review follows the typing, a moment behind it
  const [reviewed, setReviewed] = useState(text)
  const [rungs, setRungs] = useState<Rungs>({})
  const [allNotes, setAllNotes] = useState(false)
  const [peek, setPeek] = useState<number | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setReviewed(text), 600)
    return () => clearTimeout(t)
  }, [text])
  const reviewInput = (draft: string) => ({ draft, sample: ownSolution(step), blocks: lesson.blocks, trigger: step.script ? undefined : step.trigger })
  const review = useMemo(() => (reviewing && level === 'blank' ? reviewDraft(reviewInput(reviewed)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reviewing, level, reviewed, step, lesson])
  const reviewPassed = !!review && (mine?.passed?.code === reviewed || (checked.status === 'done' && checked.ok && checked.code === reviewed))
  const shownNotes = review && !reviewPassed ? review.notes.slice(0, allNotes ? undefined : NOTES_AT_ONCE) : []
  // Blank: a name written wrong is underlined once the editor is left, and so is the place an error of the database points to
  const [writing, setWriting] = useState(false)
  const typos = useMemo(() => (level === 'blank' && !writing ? findTypos(text, ownSolution(step), open.project.tables) : []), [level, writing, text, step, open.project])
  // a bracket with no other half and a word that cannot stand there: after the editor is left or Check is pressed, a stray word
  // also once the cursor has left its line
  const [cursor, setCursor] = useState(1)
  const [asked, setAsked] = useState<string | null>(null)
  const slips = useMemo(() => (level === 'blank' ? codeSlips(text, undefined, open.project.tables.map((t) => t.name)).filter((s) => !writing || asked === text || (s.kind === 'stray' && s.line !== cursor)) : []), [level, text, writing, asked, cursor, open.project])
  const values = useMemo(() => ({ lists: listsOf(checkLists(project.setup), step.tables), words: project.valueWords }), [project, step])
  const capitals = useMemo(() => (level === 'blank' && (!writing || asked === text) ? caseSlips(text, [...values.lists.flatMap((l) => l.values), ...writtenTexts(ownSolution(step))]) : []), [level, text, writing, asked, values, step])
  /** the fields of Lines, line by line of the code they make: a message names what is seen, not a line that is not */
  const fields = useMemo(() => (board && level === 'lines' ? fieldsAt(board, answers) : null), [board, level, answers])
  const place: Place = (_, line) => (fields?.[line] ? `in field ${fields[line]}` : `on line ${line}`)
  /** Before a run: a bracket, a quote, BEGIN or CASE left open. The database would name another place, or none. */
  const shapeOf = (code: string): DraftProblem | null => {
    if (draftProblem(code, step.trigger, stepTable(step), step.script)) return null
    const s = brokenShape(code, place)
    return s && { kind: 'error', title: 'The code cannot run yet', text: s.message, line: s.line }
  }
  // the last Check was of this very code and did not pass
  const failedNow = checked.status === 'done' ? !checked.ok && checked.code === made.code : checked.status === 'problem' && checked.problem.kind !== 'blank' && asked === made.code
  const questions = useMemo(() => (level === 'blank' && (!writing || asked === text) ? codeHints(text, { failed: failedNow }) : []), [level, text, writing, asked, failedNow])
  const onCursor = useMemo(() => cursorLine(setCursor), [])
  const failedAt = level === 'blank' && checked.status === 'problem' && checked.problem.kind === 'error' ? (checked.problem.line ?? plainError(text, open.project.tables)?.line ?? errorSpot(text, checked.problem.text, open.project.tables)?.line) : undefined
  const marksKey = JSON.stringify([
    [...shownNotes.flatMap((n) => (n.line === null ? [] : [n.line])), ...(failedAt ? [failedAt] : [])],
    shownNotes.flatMap((n) => ((rungs[n.id] ?? 0) >= 2 ? [{ after: n.after, text: rungs[n.id] >= 3 ? n.answer : n.ghost }] : [])),
    [...typos.map((t) => [t.from, t.from + t.word.length]), ...[...slips.filter((s) => s.kind === 'stray' || s.kind === 'from'), ...questions].map((s) => [s.from, s.to])],
    slips.filter((s) => s.kind === 'bracket' || s.kind === 'open').map((s) => [s.from, s.to]),
  ])
  const overlay = useMemo(() => {
    const [spots, ghosts, words, bad] = JSON.parse(marksKey)
    return [onCursor, draftOverlay(spots, ghosts, words, bad)]
  }, [marksKey, onCursor])
  const help = useMemo(() => [overlay ?? [], indentGuides], [overlay])
  /** looked at: a hint, as on the other levels */
  const seen = (part: number) => {
    const now = useProject.getState().progress[step.id]?.peeked ?? []
    if (!now.includes(part)) patch(step.id, { peeked: [...now, part] })
  }
  const openPeek = (part: number | null) => {
    setPeek(part)
    if (part !== null) seen(part)
  }
  const openRung = (note: ReviewNote, rung: number) => {
    setRungs({ ...rungs, [note.id]: rung })
    const part = review?.parts[note.part]
    if (rung >= 2 && part) seen(part.key)
  }
  const closeReview = () => {
    setReviewing(false)
    setRungs({})
    setAllNotes(false)
    setPeek(null)
  }
  const peeked = mine?.peeked ?? []
  const writeAgain = () => {
    if (!confirm('Take the parts you looked at out of the editor, to write them again from memory? The code that passed stays in your file.')) return
    const code = withoutParts(reviewInput(text), peeked)
    closeReview()
    replace(code, true)
    // the editor is made again when it is in sight
    requestAnimationFrame(() => root.current?.querySelector('.tp-editor')?.scrollIntoView({ block: 'nearest' }))
    patch(step.id, { peeked: undefined, hints: undefined, solutionSeen: undefined })
  }
  const patchLevel = (l: Level, w: Partial<LevelWork>) => {
    const now = useProject.getState().progress[step.id]
    patch(step.id, { levels: { ...now?.levels, [l]: { ...now?.levels?.[l], ...w } } })
  }
  const pickLevel = (l: Level) => {
    patch(step.id, { level: l })
    setChecked({ status: 'idle' })
    setEmpty([])
  }
  /** this level from the start: the answers and the hints go, that it was passed stays */
  const again = () => {
    const was = snapshot()
    useProject.getState().keep(step.id, 'start-again', was)
    setUndo(was)
    patchLevel(level, { answers: {}, hints: {} })
    setChecked({ status: 'idle' })
    setEmpty([])
  }

  /** the text at its longest since the last earlier version: half of it gone is a large deletion */
  const longest = useRef(text)
  const typed = (v: string) => {
    if (lostMuch(longest.current, v)) {
      useProject.getState().keep(step.id, 'delete', { draft: longest.current, levels: useProject.getState().progress[step.id]?.levels })
      longest.current = v
    } else if (v.length > longest.current.length) longest.current = v
  }
  /** what the step holds now, before something takes its place */
  const snapshot = () => ({ draft: level === 'blank' ? (text === startText(steps, { ...progress, [step.id]: {} }, step, skeleton) ? undefined : text) : mine?.draft, levels: mine?.levels })
  /** "Start again" can be taken back until the next one */
  const [undo, setUndo] = useState<Snapshot | null>(null)
  const putBack = (was: Snapshot) => {
    useProject.getState().keep(step.id, 'restore', snapshot())
    patch(step.id, { draft: was.draft, levels: was.levels })
    const code = was.draft ?? startText(steps, useProject.getState().progress, step, skeleton)
    longest.current = code
    setText(code)
    setEpoch((e) => e + 1)
    setChecked({ status: 'idle' })
    setEmpty([])
    setUndo(null)
  }
  const replace = (code: string, keep: boolean) => {
    longest.current = code
    setText(code)
    setEpoch((e) => e + 1)
    setChecked({ status: 'idle' })
    patch(step.id, { draft: keep ? code : undefined })
  }

  const check = async () => {
    if (busy.current) return // a double click is one Check
    sent.current = answers
    setAsked(made.code)
    onCheck()
    if (board && made.missing.length) {
      setEmpty(made.missing.map((b) => b.key))
      return say({ status: 'problem', problem: { kind: 'blank', title: missingText(made.missing, level), text: 'Fill it in, then press Check. A hint can help.' } })
    }
    const shape = shapeOf(made.code)
    if (shape) return say({ status: 'problem', problem: shape })
    busy.current = true
    const code = made.code
    const at = levelled ? level : undefined
    say({ status: 'running', message: 'Checking…' })
    try {
      const now = useProject.getState().progress
      const others = otherTriggers(steps, now, step)
      // the cases of the steps before that are in the file: a new rule must not break an old one
      const before = steps.slice(0, steps.indexOf(step)).filter((s) => now[s.id]?.passed).flatMap((s) => s.cases)
      const out = await withProjectDb(project.database, async (db): Promise<Checked> => {
        const problem = await db.tryDraft(project, others, code, step)
        if (problem) return { status: 'problem', problem }
        const all_cases = [...step.cases, ...before]
        const got: CaseResult[] = []
        for (const c of all_cases) {
          say({ status: 'running', message: `Case ${got.length + 1} of ${all_cases.length}…` })
          got.push(await db.runCase(project, [...others, code], c))
        }
        const results = got.slice(0, step.cases.length)
        // only the capitals of a stored text: said as such when the same code with them set right passes everything
        let capital: string | undefined
        const slipped = got.every((r) => r.ok) ? [] : caseSlips(code, [...values.lists.flatMap((l) => l.values), ...writtenTexts(ownSolution(step))])
        if (slipped.length) {
          const fixed = fixCase(code, slipped)
          let all = true
          // only the cases that failed: capitals change what is stored, so a case that passed has nothing new to say, and a Check is slow
          for (const [i, c] of all_cases.entries()) if (!got[i].ok && !(await db.runCase(project, [...others, fixed], c)).ok) { all = false; break }
          if (all) capital = slipped.map((s) => `'${s.wrote}' should be '${s.want}'`).join(', ')
        }
        const error = commonError(results.filter((_, i) => !step.cases[i].fails))
        if (error) return { status: 'problem', problem: { kind: 'error', title: 'The trigger stops with an error, whatever the rows are', text: error } }
        // a failed case that passes once the rules not done yet are there with their ready code: that is what it lacks, not this code
        const needs: string[] = []
        if (missingBefore(steps, now, step.id).length) {
          const ready = otherTriggers(steps, startFromHere(steps, now, step.id), step)
          for (const [i, c] of step.cases.entries()) if (!results[i].ok && (await db.runCase(project, [...ready, code], c)).ok) needs.push(c.id)
        }
        return { status: 'done', results, earlier: got.slice(step.cases.length), code, ok: got.every((r) => r.ok), capital, needs }
      }, (message) => say({ status: 'running', message }))
      if (out.status === 'done' && out.ok) {
        patch(step.id, passStep(step, useProject.getState().progress[step.id], code, at))
      }
      say(out)
    } catch (e) {
      say(e instanceof ProjectStopped ? { status: 'stopped' } : { status: 'problem', problem: { kind: 'error', title: 'The check could not run', text: `${words(e)}\nPress Check to try again. If it stays like this, reload the page: your code is kept.` } })
    } finally {
      busy.current = false
    }
  }

  // ---- one case alone ----
  const [ran, setRan] = useState<Record<string, Ran>>({})
  const sayRun = (id: string, r: Ran) => alive.current && setRan((all) => ({ ...all, [id]: r }))
  const runOne = async (c: ProjectCase) => {
    if (busy.current) return // one job at a time, so a double click runs it once
    if (board && made.missing.length) return sayRun(c.id, { status: 'problem', title: missingText(made.missing, level), text: 'Fill it in, then run the case.' })
    const shape = shapeOf(made.code)
    if (shape) return sayRun(c.id, { status: 'problem', title: shape.title, text: shape.text })
    busy.current = true
    const code = made.code
    sayRun(c.id, { status: 'running', message: 'Running…' })
    try {
      const others = otherTriggers(steps, useProject.getState().progress, step)
      const out = await withProjectDb(project.database, async (db): Promise<Ran> => {
        const problem = await db.tryDraft(project, others, code, step)
        if (problem) return { status: 'problem', title: problem.title, text: problem.text }
        const triggers = [...others, code]
        const before = await db.before(project, triggers, c)
        return { status: 'done', before, result: await db.runCase(project, triggers, c), code }
      }, (message) => sayRun(c.id, { status: 'running', message }))
      sayRun(c.id, out)
    } catch (e) {
      sayRun(c.id, { status: 'problem', title: e instanceof ProjectStopped ? 'Stopped.' : 'The case could not run', text: e instanceof ProjectStopped ? 'Nothing was changed.' : `${words(e)}\nRun it again. If it stays like this, reload the page: your code is kept.` })
    } finally {
      busy.current = false
    }
  }
  const tools: CaseTools = { ran, run: (c) => void runOne(c), staleRun: (id) => { const r = ran[id]; return r?.status === 'done' && r.code !== made.code }, project }

  const heads = useMemo(() => (lesson.blocks?.length ? Object.fromEntries(lesson.blocks.map((b, i) => [b.from, <BlockHead key={b.from} block={b} n={i + 1} />])) : undefined), [lesson])
  const running = checked.status === 'running'
  const done = checked.status === 'done' ? checked : null
  const failed = !!board && !made.missing.length && ((checked.status === 'problem' && checked.problem.kind !== 'blank') || (!!done && !done.ok))
  // Tiles and Type have one sample per blank; on Lines many texts are right, so nothing is compared there. A mark is of the answer
  // that was checked: it goes as soon as the blank is changed
  const compared = failed && (level === 'tiles' || level === 'type') ? blanks.filter((b) => answers[b.key] === sent.current[b.key]) : []
  const marked = differing(compared, answers)
  const right = compared.filter((b) => !marked.includes(b))
  const openMarked = () => patchLevel(level, { hints: { ...hinted, ...Object.fromEntries(marked.map((b) => [b.key, hintsFor(b).length])) } })
  const stale = !!done && done.code !== made.code
  // a failed case with numbers of its own, and a comparison by order in the code to try them in
  const borderCase = level !== 'see' && done && !done.ok && !stale && comparesByOrder(made.code) ? step.cases.find((c) => c.situation && done.results.some((r) => r.id === c.id && !r.ok))?.id : undefined
  const passes = done ? done.results.filter((r) => r.ok).length : 0
  const failedIds = done && !stale ? done.results.filter((r) => !r.ok).map((r) => r.id).join(' ') : ''
  useEffect(() => {
    onVerdict(failedIds ? { passed: passes, of: step.cases.length, failed: failedIds.split(' ') } : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedIds, passes])
  const brokeEarlier = done?.earlier.filter((r) => !r.ok) ?? []
  const hints = mine?.hints ?? 0
  const opened = hintCount(blanks, hinted)
  const advice = levelled ? levelAdvice(levels, level, opened.answers) : null
  const taken = levelled && level === 'blank' && done?.ok && !stale && mine?.passed?.from === 'solution'
  // the result of Check in a few words, beside the button
  const short = checked.status === 'problem' ? checked.problem.title
    : !done ? null
    : stale ? 'The code has changed since this Check.'
    : done.ok ? `${passes} of ${done.results.length} pass`
    : passes < done.results.length ? `${passes} of ${done.results.length} pass, failed: ${done.results.filter((r) => !r.ok).map((r) => r.id).join(', ')}`
    : 'An earlier rule broke.'

  const side = level === 'lines' || level === 'blank'
  const isWide = useWide()
  // the skeleton or the picture of the tables: beside the code on a wide window, over it on a narrow one
  const aside = useAside((s) => s.aside)
  const points = skeletonOf(lesson.theory)
  const written = level === 'type' || level === 'lines' || level === 'blank'
  const beside = !written ? null : aside === 'tables' ? <TableMap project={open.project} step={step} /> : aside === 'skeleton' && points.length ? <Skeleton points={points} /> : null
  const over = isWide ? null : beside
  // the table of the alias at the cursor is marked in the picture; aliases come from the learner's own text and the given code
  const pointAt = (e: { target: EventTarget }) => {
    if (aside !== 'tables' || !(e.target instanceof HTMLElement) || !e.target.closest('.tp-desk-main')) return
    const at = cursorIn(e.target)
    const written = level === 'blank' ? text : board?.map((l) => l.pieces.map((p) => ('blank' in p ? answers[p.blank.key] ?? ' ' : p.text)).join('')).join('\n') ?? ''
    useAside.getState().point(at && litAt(written, at[0], at[1], step.tables))
  }
  // the list of the tables stays under the picture; the skeleton takes its place
  const sideOf = (list: ReactNode) => (!isWide || !beside ? list : aside === 'tables' ? <>{beside}{list}</> : beside)
  const condition = !!lesson.conditions?.length && (level === 'lines' || level === 'blank') && (
    <ConditionBuilder conditions={lesson.conditions} exists={usesExists(step)} work={mine?.built} onWork={(built) => patch(step.id, { built })} />
  )
  const tables = (
    <div className="tp-side-tables">
      <h4 className="tp-h4">Tables of this rule</h4>
      <Tables step={step} />
    </div>
  )

  return (
    <>
    <div className="tp-work">
      {before}
      {missing.length > 0 && (
        <div className="mk-note" data-testid="start-from-here">
          {ruleNames(steps, missing)} {missing.length === 1 ? 'is' : 'are'} not done yet. You can start here anyway: ready code for {missing.length === 1 ? 'it' : 'them'} goes into your file, marked as not yours.
          <div className="mk-row">
            <button type="button" className="mk-btn" onClick={fromHere}>Start from here</button>
          </div>
        </div>
      )}
      {cases(
        <section className="mk-card tp-casecard" aria-label="Cases" data-stage={3} data-main="" tabIndex={-1}>
          <h3 className="mk-h3">Cases: what your {step.script ? 'script' : 'trigger'} must do</h3>
          <p className="mk-muted tp-lead">Check makes the tables again for every case, runs its statement and compares the rows with the expected ones.{step.cases.some((c) => c.situation) && ' Press a case for its statement and rows, or to run it alone.'}{day && <> <ViewSwitch step={step} /></>}</p>
          <div className="mk-row tp-copyall">
            <CopyButton label="Copy all cases" text={() => allCasesScript(project, step)} testId="copy-all-cases" />
            <span className="mk-muted">Scripts for SQL Server: first install the database and your triggers with {open.route === 'file' ? '“Download .sql with tables” (stage 7)' : '“Download .sql”'}. Each case is rolled back.</span>
          </div>
          <div className="tp-casebox" data-testid="project-cases">
            {step.cases.some((c) => c.situation) ? (
              <CaseTable step={step} day={day} cases={step.cases} stale={stale} resultOf={(id) => done?.results.find((r) => r.id === id)}
                detail={(c) => <CaseDetail c={c} r={done?.results.find((r) => r.id === c.id)} tools={tools} />} onRun={tools.run} />
            ) : (
              <ol className="tp-cases">
                {step.cases.map((c) => <CaseRow key={c.id} c={c} r={done?.results.find((r) => r.id === c.id)} stale={stale} tools={tools} />)}
              </ol>
            )}
          </div>
        </section>
      )}
      {after}
    </div>
      <section className="mk-card tp-codecard" onKeyUp={pointAt} onMouseUp={pointAt} onFocus={pointAt} onInput={pointAt} ref={root} aria-label="Your trigger" data-stage={5} data-checked={checked.status === 'done' || checked.status === 'problem' || undefined} tabIndex={-1}>
        <div className="tp-code-head">
          <StageHead n={5} />
          <h3 className="mk-h3 tp-sr">Your {step.script ? 'script' : 'trigger'}</h3>
          {levelled && <LevelSwitch levels={levels} level={level} done={(l) => !!mine?.levels?.[l]?.done || (l === 'blank' && mine?.passed?.from === 'own' && !mine.passed.level)} disabled={running} onPick={pickLevel} />}
          {written && (
            <div className="tp-write-tools" role="toolbar" aria-label="Help with writing">
              {!!points.length && <button type="button" className="mk-btn" aria-pressed={aside === 'skeleton'} onClick={() => useAside.getState().toggle('skeleton')} data-testid="skeleton-toggle" aria-label="Skeleton" title="Skeleton: the order of the parts of a trigger, with a question for each"><ListTree size={14} aria-hidden="true" /> Skeleton</button>}
              <button type="button" className="mk-btn" aria-pressed={aside === 'tables'} onClick={() => useAside.getState().toggle('tables')} data-testid="tables-toggle" aria-label="Tables" title="Tables: the tables of this rule and how they are linked"><Network size={14} aria-hidden="true" /> Tables</button>
              {level === 'blank' && (
                <button type="button" className="mk-btn" data-testid="project-format" aria-label="Format" title="Format: indent the code. Only spaces and line breaks change; Ctrl+Z takes it back" onClick={() => rewrite.current?.(formatEdits)}><WrapText size={14} aria-hidden="true" /> Format</button>
              )}
            </div>
          )}
        </div>
        <div className="tp-desk" data-desk={level}>
        {level === 'see' && <div className="tp-desk-main"><AnnotatedCode code={ownSolution(step)} notes={lesson.solutionNotes} heads={heads} colour={sqlNodes} /></div>}
        {board && (level === 'tiles' || level === 'type' || level === 'lines') && (
          <LevelBoard key={level} level={level} failed={failedNow} outline={level === 'tiles' ? null : level === 'lines' ? <>{over}{condition}<div className="tp-helps"><SelfCheck /></div></> : over} code={board} blocks={lesson.blocks} answers={answers} work={{ ...work, hints: hinted }} empty={empty} wrong={marked.map((b) => b.key)} right={right.map((b) => b.key)} values={values} schema={open.project.tables} tables={level === 'type' || isWide ? sideOf(tables) : null} onAnswers={(a) => { onBegin(); patchLevel(level, { answers: a }) }}
            onHint={(k, n) => patchLevel(level, { hints: { ...hinted, [k]: n } })} onCheck={() => void check()} />
        )}
        {level === 'blank' && <div className="tp-desk-main">
          {over}
          {condition}
          <div className="tp-helps"><SelfCheck />{!!lesson.blocks?.length && <Plan blocks={lesson.blocks} />}</div>
          <BookContext.Provider value={editor}>
            <div className="tp-editor" onFocus={() => setWriting(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) afterPress(() => setWriting(e.target.ownerDocument.activeElement?.closest('.tp-editor') != null)) }}><CellEditor look={CODE_LOOK[darkCode(theme) ? 'dark' : 'light']} key={epoch} insert={insert} rewrite={rewrite} value={text} label={`Your trigger ${step.trigger}`} minLines={11} tabIndents extra={help} onChange={(v) => { onBegin(); typed(v); setUndo(null); setText(v); setPeek(null); patch(step.id, { draft: v }) }} onRun={() => void check()} onCheck={() => void check()} /></div>
          </BookContext.Provider>
          {slips.length + questions.length > 0 && <ul className="tp-typos" role="status" data-testid="slips">{[...new Set([...slips, ...questions].map((s) => (s.kind === 'from' || s.kind === 'nested' ? s.message : `Line ${s.line}: ${s.message}`)))].map((m) => <li key={m}><TriangleAlert size={13} aria-hidden="true" /> {m}</li>)}</ul>}
          {typos.length > 0 && <ul className="tp-typos" role="status" data-testid="typos">{typos.map((t) => <li key={t.from}><TriangleAlert size={13} aria-hidden="true" /> Line {text.slice(0, t.from).split('\n').length}: {t.message}</li>)}</ul>}
          {capitals.length > 0 && <ul className="tp-typos" role="status" data-testid="capitals">{[...new Set(capitals.map((c) => `Line ${c.line}: ${caseSlipText(c)}`))].map((m) => <li key={m}><TriangleAlert size={13} aria-hidden="true" /> {m}</li>)}</ul>}
          {!!lesson.blocks?.length && lesson.blocks.length > 1 && <BlockCheck key={step.id} blocks={lesson.blocks} draft={text} input={reviewInput} />}
          <p className="mk-muted tp-tabhint">Tab indents. To leave the editor with the keyboard: Esc, then Tab.</p>
        </div>}
        <div className="mk-row tp-actions">
          {/* Check keeps its place while it runs: the second click of a double click must not land on Stop */}
          <button type="button" className="mk-btn primary" disabled={running} onClick={() => void check()} title="Ctrl+Enter" data-testid="project-check" data-stage={6}><Check size={15} aria-hidden="true" /> Check</button>
          {level === 'blank' && (
            <button type="button" className="mk-btn" aria-expanded={reviewing} data-testid="project-review" title="Compare your text with the sample, without running it" onClick={() => {
              if (reviewing) return closeReview()
              setReviewed(text)
              setReviewing(true)
            }}><ScanText size={14} aria-hidden="true" /> {reviewing ? 'Hide the review' : 'Review my draft'}</button>
          )}
          {running && <button type="button" className="mk-btn" onClick={stopProject} data-testid="project-stop"><Square size={13} aria-hidden="true" /> Stop</button>}
          {level === 'blank' && (hints < 3 ? (
            <button type="button" className="mk-btn" onClick={() => patch(step.id, { hints: hints + 1 })} data-testid="project-hint"><Lightbulb size={14} aria-hidden="true" /> Hint {hints + 1} of 3</button>
          ) : !mine?.solutionSeen && (
            <button type="button" className="mk-btn" onClick={() => patch(step.id, { solutionSeen: true })} data-testid="project-solution-show">Show the solution</button>
          ))}
          {level !== 'see' && <button type="button" className="mk-btn tp-again" onClick={() => {
            if (board) {
              if (!Object.values(answers).some((a) => a.trim()) || confirm('Empty this level? What you filled in here is lost.')) again()
              return
            }
            const start = startText(steps, { ...progress, [step.id]: {} }, step, skeleton)
            if (text === start || confirm('Put the starting code back? You can take it back with Undo.')) {
              const was = snapshot()
              useProject.getState().keep(step.id, 'start-again', was)
              if (text !== start) setUndo(was)
              replace(start, false)
              // a new attempt from an empty editor: the hints and the solution close again
              if (levelled) patch(step.id, { hints: undefined, solutionSeen: undefined })
              patch(step.id, { peeked: undefined })
              closeReview()
            }
          }} data-testid="project-again"><RotateCcw size={13} aria-hidden="true" /> Start again</button>}
          {undo && <button type="button" className="mk-link tp-undo" data-testid="undo-again" onClick={(e) => {
            // this button goes away: the keyboard stays in the same row
            const row = e.currentTarget.parentElement
            putBack(undo)
            requestAnimationFrame(() => row?.querySelector<HTMLElement>('[data-testid="project-again"]')?.focus({ preventScroll: true }))
          }}>Undo Start again</button>}
          {running && <span className="mk-muted" role="status" data-testid="project-running"><Loader2 size={13} className="animate-spin tp-spin" aria-hidden="true" /> {checked.message}</span>}
          {!running && short && (
            <span className="tp-short" data-testid="check-short" data-ok={(done?.ok && !stale) || undefined}>
              <span title={short}>{short}</span> <button type="button" className="mk-link" onClick={() => result.current?.scrollIntoView({ block: 'start' })}>Stage 6</button>
            </span>
          )}
        </div>
        {side && (
          <div className="tp-desk-side" data-testid="project-side">
            <div className="tp-stick">
              {sideOf(tables)}
              <Recipes key={`recipes-${level}`} onInsert={level === 'blank' ? (s) => insert.current?.(s) : undefined} />
            </div>
          </div>
        )}
        <div className="tp-desk-foot">
        <div className="tp-stage6" ref={result} data-testid="project-stage6" data-stage={6} data-main="" tabIndex={-1}>
        <div className="tp-band"><StageHead n={6} /><SavedLine route={open.route} project={project.id} step={step.id} useProject={useProject} onRestore={putBack} /></div>
        {(checked.status === 'idle' || running) && (
          <p className="mk-muted tp-lead" data-testid="check-waiting">{running ? 'Running the cases…' : `${mine?.passed && stepDone(step, mine) ? 'This step has passed. ' : ''}The result appears here: press Check, next to the code, or Ctrl+Enter.`}</p>
        )}
        <div aria-live="polite" data-testid="project-verdict">
          {checked.status === 'stopped' && <p className="mk-note">Stopped. Nothing was changed.</p>}
          {checked.status === 'problem' && (
            <Problem problem={checked.problem} code={made.code} board={level === 'lines' ? null : board} place={place} />
          )}
          {marked.length > 0 && (
            <div className="mk-row" data-testid="differ">
              <span><b>Look first at blank {marked[0].n}.</b> Marked ✗: {marked.map((b) => b.n).join(', ')}. They differ from the sample answer.</span>
              <button type="button" className="mk-btn" onClick={openMarked} data-testid="differ-answers">Show the right answers for them</button>
            </div>
          )}
          {board && !made.missing.length && (checked.status === 'problem' || (done && !done.ok)) && (
            <details className="mk-ref" data-testid="level-made"><summary>The code your answers make</summary><SqlPre code={made.code} numbered /></details>
          )}
          {done && !done.ok && (
            <div className="tp-problem" data-testid="project-score">
              <b>{passes} of {done.results.length} cases pass.</b>
              {borderCase && <p data-testid="border-tip">Put the numbers of case {borderCase} into your own comparison, the value on the border too. Is it true where the rule says so?</p>}
              <p>{passes < done.results.length ? `Not yet: ${done.results.filter((r) => !r.ok).map((r) => r.id).join(', ')}.${done.results.every((r) => r.ok || done.needs.includes(r.id)) && !stale && missing.length ? '' : ' Compare Expected with Got in the first of them; "Triggers that fired" shows the rows your trigger received.'}` : 'The new rule works, but it broke an earlier one. Look at the cases below.'}</p>
              {!!done.needs.length && !!missing.length && !stale && (
                <div className="mk-note" data-testid="needs-earlier">
                  <p>{done.needs.length === 1 ? 'Case' : 'Cases'} {andList(done.needs)} {done.needs.length === 1 ? 'needs' : 'need'} the {missing.length === 1 ? 'trigger' : 'triggers'} of {ruleNames(steps, missing)}, which {missing.length === 1 ? 'is' : 'are'} not in your file yet: with the ready code {done.needs.length === 1 ? 'this case passes' : 'these cases pass'} as your trigger is now.</p>
                  <div className="mk-row">
                    <button type="button" className="mk-btn" onClick={(e) => {
                      const card = e.currentTarget.closest('.tp-codecard')
                      fromHere()
                      setChecked({ status: 'idle' })
                      card?.querySelector<HTMLElement>('[data-testid="project-check"]')?.focus()
                    }}>Start from here</button>
                    <span className="mk-muted">Then press Check again.</span>
                  </div>
                </div>
              )}
            </div>
          )}
          {done?.ok && !stale && (
            <div className="tp-passed" data-testid="project-passed">
              <b>{passes} of {done.results.length} cases pass. {level === 'see' ? 'This is what the finished code does.' : 'The rule is in your file.'}</b>
              {board && <p data-testid="level-hints">Answers opened: {opened.answers} of {blanks.length}. Other hints: {opened.other}.</p>}
              {taken && <p>Your file says that this code is the solution. To make it yours, press Start again and write it from the empty editor.</p>}
              {advice && (
                <div className="mk-row" data-testid="level-advice">
                  <button type="button" className="mk-btn primary" onClick={() => (advice.again ? again() : pickLevel(advice.level))}>{advice.again ? `${LEVEL_NAME[level]} once more` : `Next level: ${LEVEL_NAME[advice.level]}`} {!advice.again && <ChevronRight size={14} aria-hidden="true" />}</button>
                  {advice.again && <span className="mk-muted">With at most one answer opened, the next level is worth trying. You can also pick any level above.</span>}
                </div>
              )}
            </div>
          )}
          {done?.capital && !stale && <p className="tp-problem" data-testid="only-capitals"><b>Only the capitals differ:</b> {done.capital}. A stored text is kept exactly as written; in a WHERE any capitals match.</p>}
          {stale && <p className="mk-muted" data-testid="project-stale">The code has changed since this Check. Press Check again.</p>}
        </div>
        {done && done.earlier.length > 0 && (
          <details className="mk-ref" open={brokeEarlier.length > 0} data-testid="project-earlier">
            <summary>Earlier steps: {done.earlier.length - brokeEarlier.length} of {done.earlier.length} cases still pass</summary>
            <div className="tp-casebox">
              <ol className="tp-cases">
                {(brokeEarlier.length ? brokeEarlier : done.earlier).map((r) => <CaseRow key={r.id} c={steps.flatMap((s) => s.cases).find((c) => c.id === r.id)!} r={r} stale={stale} />)}
              </ol>
            </div>
          </details>
        )}
        </div>
        {level === 'tiles' && !isWide && tables}
        {review && <DraftReview review={review} passed={reviewPassed} rungs={rungs} all={allNotes} peek={peek} onRung={openRung} onAll={() => setAllNotes(!allNotes)} onPeek={openPeek} />}
        {level === 'blank' && peeked.length > 0 && (mine?.passed?.code === text || (!!done?.ok && !stale)) && (
          <div className="mk-row" data-testid="write-again">
            <button type="button" className="mk-btn" onClick={writeAgain}>Write the missed parts again</button>
            <span className="mk-muted">Parts you looked at: {peeked.length}.</span>
          </div>
        )}
        {level === 'blank' && (hints > 0 || mine?.solutionSeen) && (
          <RuleHints hints={lesson.hints.slice(0, hints)} of={lesson.hints.length} solution={mine?.solutionSeen ? (
            <div data-testid="project-solution">
              <h4 className="tp-h4">Solution</h4>
              <AnnotatedCode code={ownSolution(step)} notes={lesson.solutionNotes} heads={heads} colour={sqlNodes} />
              <div className="mk-row"><button type="button" className="mk-btn" onClick={() => { useProject.getState().keep(step.id, 'solution', snapshot()); replace(ownSolution(step), true) }}>Put it in the editor</button><span className="mk-muted">Your file will say that this code is the solution.</span></div>
            </div>
          ) : null} />
        )}
        </div>
        </div>
      </section>
    <div className="tp-rest">
      {mine?.passed && stepDone(step, mine) && <After step={step} lesson={lesson} />}
      {mine?.passed && stepDone(step, mine) && lesson.story && <div className="mk-card"><Story lesson={lesson} title="Same rule, another story" named="tp-after" /></div>}
      {!!lesson.defence?.length && <Defence questions={lesson.defence} keys={open.defenceKeys[step.id]!} kept={mine?.defence} early={!stepDone(step, mine)} onChange={(defence) => patch(step.id, { defence })} />}
      <YourFile />
    </div>
    <DataPanel
      data={<>{day && <><ViewSwitch step={step} /><DayView step={step} day={day} /></>}<Tables step={step} shown /></>}
      rule={(
        <>
          <p className="tp-rule"><Words text={step.rule} /></p>
          {lesson.simple && <p><b>In simple words.</b> <Words text={lesson.simple} /></p>}
          {lesson.brief && <Brief brief={lesson.brief} />}
        </>
      )}
      recipes={(
        <>
          {lesson.story && <Story lesson={lesson} title="Similar solved example" />}
          <Recipes startOpen onInsert={level === 'blank' ? (snippet) => insert.current?.(snippet) : undefined} />
        </>
      )} />
    </>
  )
}

function NextStep({ step, quiet }: { step: ProjectStep; quiet?: boolean }) {
  const { route, steps, lessons } = useOpen()
  const next = steps[steps.indexOf(step) + 1]
  if (!next) return null
  return lessons[next.id] || next.read
    ? <a className={`mk-btn${quiet ? '' : ' primary'}`} href={projectHash(route, next.id)} data-testid="next-step">{step.read && ruleNumber(steps, next) === 1 ? 'Start rule 1' : 'Next'}: <span lang={langOf(next.title)}>{next.title}</span> <ChevronRight size={14} aria-hidden="true" /></a>
    : <p className="mk-muted">Next: <span lang={langOf(next.title)}>{next.title}</span> (coming soon).</p>
}

function After({ step, lesson }: { step: ProjectStep; lesson: StepLesson }) {
  const wrong = step.wrong.find((w) => w.id === lesson.mistake.wrong)
  return (
    <section className="mk-card tp-after" data-testid="project-why">
      <details className="tp-why" name="tp-after" open>
        <summary><h3 className="mk-h3">Why it matters</h3></summary>
        <p><Words text={lesson.why} /></p>
        <p><b>A frequent mistake.</b> <Words text={lesson.mistake.text} /></p>
        {wrong && <details className="mk-ref"><summary>The code of that mistake</summary><SqlPre code={wrong.sql[wrong.sql.length - 1]} /></details>}
        {lesson.where && <p><b>Where you will meet this again.</b> <Words text={lesson.where} /></p>}
      </details>
      <NextStep step={step} />
    </section>
  )
}

const FROM = { own: 'your code', solution: 'the solution', given: 'ready code' }

function YourFile() {
  const open = useOpen()
  const { project, steps, useProject } = open
  const progress = useProject((s) => s.progress)
  const [comments, setComments] = useState(false)
  const sections = fileSections(steps, progress)
  const left = notExported(steps, progress)
  const code = steps.filter((s) => !s.read).length
  const none = left.length === code
  return (
    <section className="mk-card tp-export" data-testid="project-file" data-stage={7} tabIndex={-1}>
      <div className="tp-export-line">
        <StageHead n={7} say={<span data-testid="export-count">{code - left.length} of {code} rules ready</span>} />
        <button type="button" className="mk-btn primary" disabled={none} onClick={(e) => e.detail < 2 && download(exportSql(project, progress, comments), exportName(project), 'application/sql;charset=utf-8')} data-testid="project-export"><Download size={15} aria-hidden="true" /> Export SQL</button>
        <label className="tp-keep"><input type="checkbox" checked={comments} onChange={(e) => setComments(e.target.checked)} /> Keep comments</label>
      </div>
      <details className="tp-export-more" data-testid="export-more">
        <summary>Levels, files and progress</summary>
        <h3 className="mk-h3">Your file</h3>
        {sections.length === 0 ? (
          <p className="mk-muted">When all cases pass, your trigger goes into one .sql file, which grows from step to step.</p>
        ) : (
          <ul className="tp-file">
            {sections.map((s) => <li key={s.trigger}><FileCode2 size={14} aria-hidden="true" /> <code className="mono">{s.trigger}</code> <span className="mk-muted">step {steps.indexOf(s.step) + 1}, {FROM[s.from]}{s.level && <>, level {LEVEL_NAME[s.level]} <span aria-hidden="true">{levelDots(s.level)}</span></>}</span></li>)}
          </ul>
        )}
        {left.length > 0 && <p data-testid="export-left"><b>Not in the export yet:</b> {left.map((s, i) => <span key={s.id}>{i > 0 && ', '}step {steps.indexOf(s) + 1} <code className="mono">{s.trigger}</code></span>)}.</p>}
        <p className="mk-muted tp-lead">Export SQL gives clean code for the database <code className="mono">{project.exportDatabase ?? project.database}</code>: the version of each object that passed Check, without tables and rows. It can be run again and again.</p>
        <div className="mk-row tp-study">
          <button type="button" className="mk-btn" onClick={() => save(open)} data-testid="project-study"><Download size={15} aria-hidden="true" /> Download .sql with tables</button>
          <span className="mk-muted">To study: open it in SSMS and press F5. It makes its own database, <code className="mono">{project.database}</code>.</span>
        </div>
        <ProgressFiles project={project.id} steps={steps} useProject={useProject} />
      </details>
    </section>
  )
}
