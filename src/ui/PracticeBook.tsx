// One long page of practice on Kaiyo Trading (`#practice=sql`, `#practice=python`): a note, an example
// to run, a task to solve, and so on. It lies over the workbench and shares its engines. Only the
// editors on screen exist; the rest show their text, so a page of 70 cells stays light.
import { nextIndent, opensBlock } from '../core/indent'
import { useSyncExternalStore, Fragment, Suspense, createContext, lazy, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react'
import { openSqlServerCheck } from './sqlserverOpen'
import { EditorView, basicSetup } from 'codemirror'
import { Decoration, keymap, placeholder, ViewPlugin, type DecorationSet } from '@codemirror/view'
import { indentLess, indentMore, insertNewlineKeepIndent, isolateHistory } from '@codemirror/commands'
import { closeCompletion, completionStatus, selectedCompletion } from '@codemirror/autocomplete'
import { Compartment, Prec, type Extension, type StateCommand } from '@codemirror/state'
import { MSSQL, sql as sqlLang } from '@codemirror/lang-sql'
import { python } from '@codemirror/lang-python'
import { oneDark } from '@codemirror/theme-one-dark'
import type { Table } from 'apache-arrow'
import { ArrowDown, ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, ChevronDown, ChevronRight, DatabaseBackup, ExternalLink, Eye, ShieldCheck, GraduationCap, Lightbulb, Loader2, Play, RotateCcw, Square, Table2, Target, TriangleAlert, Wrench, X, XCircle } from 'lucide-react'
import { create } from 'zustand'
import { PracticeNav } from './PracticeNav'
import { ClassPage } from './ClassPage'
import { GoDeeper } from './GoDeeper'
import { AnnotatedCode, NotesToggle } from './AnnotatedCode'
import { notesOf } from '../core/annotated'
import { placeSnippet } from '../core/snippetPlace'
import { useNotes } from './notesState'
import { useDeeper } from './deeperState'
import { SectionTestCard, openSectionTest } from './SectionTestCard'
import { classHomeIds, classHomeOrder } from '../core/classHome'
import { deeperFromHash, hashWithoutTest, inlineTestFromHash, inlineTestHash, lastPartOf, sectionTestExamId, testSectionOf, type InlineTest } from '../core/sectionTest'
import { deepTheoryOf } from '../data/deepTheory'
import { CoverageButton, CoverageOverview, ExampleButton, FinishCard, LevelTag, SplitHandle, StepHeader, TypeTag, ViewSwitch, useStepSplit, type StepNav } from './PracticeSteps'
import { continueTarget, readMode, saveMode, lockInTip, solvedIn, startTask, stepsOf, type PracticeMode } from '../core/practiceSteps'
import { ExpectedRows, ResultCompare } from './ResultCompare'
import { BookOpen, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { setTheoryHidden, useTheoryHidden } from './theoryFold'
import { classTheory } from '../core/classLesson'
import { expectedKind } from '../core/taskType'
import { compareResults, describeVerdict, type ResultData, type Verdict } from '../core/check'
import type { Output } from '../core/ipynb'
import './practiceTableKeys.css'
import { fabricNotes, hashWithStep, hashWithView, sameQuery, nextTask, offersKnown, practiceCounts, practiceFromHash, practiceView, topicNeighbours, practiceSections, practiceReturnUrl, readProgress, type BookKind, type FabricNote, type PracticeProgress, type PracticeView, type SectionTasks } from '../core/sqlPractice'
import { cancelQuery } from '../db/engine'
import { resultRows } from '../db/export'
import { SECTIONS as SQL_SECTIONS, SECTION_TASKS as SQL_TASKS } from '../data/sqlPractice'
import { SECTIONS as PY_SECTIONS, SECTION_TASKS as PY_TASKS } from '../data/pyPractice'
import { aliasesIn, BOOK_TABLES } from '../data/pyPractice/tables'
import { sectionLabel, taskNumber, tasksOf, type PracticeBlock, type PracticeExampleCell, type PracticeNote, type PracticeSection, type PracticeTables, type PracticeTaskCell } from '../data/practiceBook'
import { DataGrid } from './DataGrid'
import { Menu, useLongPress, type MenuItem } from './Menu'
import { completionSchema, darkBackground, lightTheme } from './SqlEditor'
import { tsqlSchema } from '../core/tsqlNames'
import { OutputView } from './PythonOutput'
import { pythonLoading } from './DialectBar'
import { openSheet } from './starterSheets'
import { sheetOfBook } from '../core/starterSheets'
import { addTab, chooseSqlPractice, clearPracticeReturn, leavePracticeForCanvas, openAndRun, openPracticeBook, restartPython, runPracticePython, runPracticeQuery, startPython, useLab } from './store'
import { followQuaeraLink } from '../core/quaeraLink'
import './practiceNote.css'
import { Prose, TermChips } from './Prose'
import { WhyCard } from './WhyCard'
import { insideTargets, whyEstimateText, whyKey } from '../core/whyIntro'
import { SUBSECTION_DEFS } from '../data/examPrep/subsectionDefs'
import { newTermsOf, termRanges } from '../core/terms'
import { buildIndex, exampleAnchor, noteAnchor, type PracticeIndex, type TermIntro } from '../core/practiceIndex'
import { dayOf, pickWarmUp } from '../core/practiceRecall'
import { Hint, IndexContext, JumpContext, RecallSearch, jumpTo } from './PracticeRecall'
import { PowerBiPracticePage } from './PowerBiPractice'
import { PAGE_SECTIONS as EXAM_SECTIONS, PAGE_TASKS as EXAM_PAGE_TASKS, SECTION_TASKS as EXAM_TASKS } from '../data/examPrep'
import { CHANGES_DATA, comparePrints, compareStates, describePrints, describeState, optionLetter, withThen, type PrintVerdict, type StateVerdict } from '../core/examPrep'
import type { TsqlMessage } from '../core/tsqlRun'
import type { TriggerTrace as Trace } from '../core/triggerTrace'
import { TriggerTrace } from './TriggerTrace'
import { checkExamWrite, restoreExam, runExam, useExamTables } from './examRun'
import { CourseScriptStrip, openCourseScript } from './CourseScriptDialog'
import { StartOver } from './StartOver'
import { hintSeen, markHintSeen } from '../core/onceHint'
import { COURSE_COVERAGE, COVERAGE_DOC_URL, COVERAGE_RULE } from '../data/examCoverage'
import { DM_LAST_KEY, lastLabel, parseLast } from '../core/dmProgress'
import { readProgress as readDmProgress } from './dmProgressStore'
import { openCoursePage } from './courseOpen'
import { PRACTICE_NAMES, readLastPractice, writeLastPractice, type PracticeKindName } from '../core/practiceLast'
import { openVerifyKeys } from './VerifyKeys'
import { dbmsShortFromHash, dbmsShortHash } from '../core/dbmsShort'
import { DBMS_SHORT_CHAPTERS, DBMS_SHORT_MINUTES } from '../data/dbmsShort/meta'
import './dbmsShortEntry.css'
import { TsqlSupportPanel, UnsupportedLink } from './TsqlSupport'

const LINE = 20

export function progressStore(key: string) {
  const load = () => {
    try {
      return readProgress(localStorage.getItem(key))
    } catch {
      return readProgress(null)
    }
  }
  const store = create<PracticeProgress>(load)
  store.subscribe((p) => {
    try {
      localStorage.setItem(key, JSON.stringify(p))
    } catch {
      /* progress stays for this visit */
    }
  })
  return store
}

/** What a run of a cell gives: the rows to compare, and what to show. */
interface BookRun {
  /** the answer to compare; for SQL also the grid */
  table: Table | null
  more: boolean
  notes: FabricNote[]
  /** Python: what the cell showed, in order, with its DataFrames by place */
  outputs?: Output[]
  frames?: Record<number, Table>
  failed?: boolean
  /** T-SQL run as a T-SQL tab runs it (exam page): statements that failed while the script went on, in SQL Server's words */
  messages?: string[]
  /** what the translation to DuckDB says (exam page) */
  translation?: string[]
  /** the interpreter ran it (exam page, section 7): SSMS's Messages in order */
  output?: TsqlMessage[]
  /** the triggers that fired (exam page) */
  trace?: Trace
}

/** A page's language: how it runs a cell and what it says. */
export interface BookEngine {
  /** what the button that reveals the card calls it on a phone; "example" by default */
  cardName?: string
  kind: BookKind
  title: string
  /** one line under the title: what the book is for */
  subtitle?: string
  sections: PracticeSection[]
  tasks: SectionTasks[]
  /** the sections before any was cut into parts: an old address (`section=procedures&t=14`) counts its tasks there */
  whole?: SectionTasks[]
  useProgress: ReturnType<typeof progressStore>
  /** where each function or keyword is first taught: hint links and the search */
  index: PracticeIndex
  language: (tables: ReturnType<typeof useLab.getState>['tables']) => Extension
  comment: string
  writeHint: string
  empty: string
  intro: ReactNode
  /** Shown after the last task, if the book has a next step elsewhere. */
  outro?: ReactNode
  run: (code: string, tag: string, isStopped: () => boolean, onProgress: (text: string) => void) => Promise<BookRun>
  /** the cell's result as rows to compare */
  rows: (code: string, tag: string) => Promise<ResultData>
  stop: (tag: string) => void
  openInLab: (code: string, title: string) => void
  openTitle: string
  /** how code names a table, a few rows of it, and one of its columns (for the right-click menu) */
  tableRef: (t: BookTable) => string
  peek: (t: BookTable) => string
  columnRef: (t: BookTable, column: string) => string
  /** two earlier tasks before a section (default on) */
  warmUp?: boolean
  /** never offer to mark a section as known (class mode) */
  noSkip?: boolean
  /** a Check passed: the task and the code that passed (the Data Mining project keeps it for its notebook) */
  onSolved?: (taskId: string, code: string) => void
}

type BookTable = PracticeTables['tables'][number]

const linkStyle = { color: 'var(--accent)' }

export const SQL_ENGINE: BookEngine = {
  kind: 'sql',
  title: 'SQL for Analysis',
  subtitle: 'Read data and answer business questions: SELECT, JOIN, GROUP BY, window functions.',
  sections: SQL_SECTIONS,
  tasks: SQL_TASKS,
  useProgress: progressStore('stratalab.sql-practice.v1'),
  index: buildIndex('sql', SQL_SECTIONS),
  language: (tables) => sqlLang({ dialect: MSSQL, schema: tsqlSchema(completionSchema(tables, 'main')), upperCaseKeywords: false }),
  comment: '--',
  writeHint: 'Write your query here',
  empty: 'There is no query to run yet.',
  intro: (
    <>
      Look, remember, solve. For an explanation from the start, see the{' '}
      <a href="https://quaera.app" target="_blank" rel="noreferrer" style={linkStyle} onClick={(e) => followQuaeraLink(e, 'https://quaera.app')}>
        SQL track on quaera.app
      </a>
      . Your queries are T-SQL, translated to DuckDB in this browser: nearly the same as Fabric Warehouse, and a yellow note marks where it is not.
      <span className="block mt-3 px-3 py-2 rounded-md" style={{ background: 'var(--accent-soft)', borderLeft: '3px solid var(--accent)', color: 'var(--text)' }}>
        <strong>Why every table starts with quaera.</strong>
        <br />
        Tables live in a schema, a folder inside the database, and here that schema is called <strong>quaera</strong>. So a table is always written with it in front:{' '}
        <code className="mono px-1 rounded" style={{ background: 'var(--panel)', border: '1px solid var(--line)', fontWeight: 600 }}>SELECT * FROM quaera.dim_product</code>. Without{' '}
        <code className="mono px-1 rounded" style={{ background: 'var(--panel)', border: '1px solid var(--line)', fontWeight: 600 }}>quaera.</code> the database does not know where to look.
      </span>
    </>
  ),
  run: async (code, tag, isStopped, onProgress) => {
    const { table, more } = await runPracticeQuery(code, tag, isStopped, (p) => onProgress(p === 'download' ? 'Getting the T-SQL translator (once)…' : 'Starting the T-SQL translator…'), {}, true)
    return { table, more, notes: fabricNotes(code) }
  },
  rows: async (code, tag) => resultRows((await runPracticeQuery(code, tag, () => false, undefined, {}, true)).table),
  stop: (tag) => void cancelQuery(tag),
  openInLab: (code, title) => openAndRun(code, title, 'tsql'),
  openTitle: 'Open this query in a T-SQL tab of the workbench',
  tableRef: (t) => `quaera.${t.name}`,
  peek: (t) => `SELECT TOP 100 * FROM quaera.${t.name};`,
  columnRef: (t, c) => `quaera.${t.name}.${c}`,
}

/** A cell as a Python tab has to write it: there the tables are not variables yet. */
function asPythonTab(code: string) {
  const reads = aliasesIn(code).map((a) => `${a} = lab.table("${BOOK_TABLES[a]}")`)
  return ['import numpy as np', 'import pandas as pd', ...reads, '', code].join('\n')
}

const PY_ENGINE: BookEngine = {
  kind: 'python',
  title: 'Python practice · Kaiyo Trading',
  sections: PY_SECTIONS,
  tasks: PY_TASKS,
  useProgress: progressStore('stratalab.python-practice.v1'),
  index: buildIndex('python', PY_SECTIONS),
  language: () => python(),
  comment: '#',
  writeHint: 'Write your code here. The last line is your answer.',
  empty: 'There is no code to run yet.',
  intro: (
    <>
      Look, remember, solve, from a first look at the data to a business answer. For an explanation from the start, see the{' '}
      <a href="https://quaera.app" target="_blank" rel="noreferrer" style={linkStyle} onClick={(e) => followQuaeraLink(e, 'https://quaera.app')}>
        pandas track on quaera.app
      </a>{' '}
      or the{' '}
      <a href="https://pandas.quaera.app" target="_blank" rel="noreferrer" style={linkStyle}>
        pandas notebook
      </a>
      . Every cell starts clean, with <code className="mono">pd</code>, <code className="mono">np</code> and the tables ready as variables, so cells never depend on each other. The last line of a cell is its answer. Python runs in this browser and starts once, in about ten seconds.
    </>
  ),
  outro: (
    <>
      Next:{' '}
      <a href="https://pandas.quaera.app" target="_blank" rel="noreferrer" style={linkStyle}>
        a real Colab notebook on a cloud dataset (BigQuery, TheLook), 137 tasks
      </a>
      .
    </>
  ),
  run: async (code) => {
    const r = await runPracticePython(code)
    const error = r.result.outputs.some((o) => o.output_type === 'error')
    return { table: r.answer, more: false, notes: [], outputs: r.result.outputs, frames: Object.fromEntries(r.frames.map((f) => [f.at, f.table])), failed: error }
  },
  rows: async (code) => {
    const r = await runPracticePython(code)
    const failed = r.result.outputs.find((o) => o.output_type === 'error')
    if (failed && failed.output_type === 'error') throw new Error(`${failed.ename}: ${failed.evalue}`)
    if (!r.answer) throw new Error('The cell gave no answer.')
    return resultRows(r.answer)
  },
  stop: () => restartPython(),
  openInLab: (code, title) => void addTab(asPythonTab(code), title, 'python'),
  openTitle: 'Open this code in a Python tab of the workbench',
  tableRef: (t) => t.alias ?? t.name,
  peek: (t) => `${t.alias ?? t.name}.head(100)`,
  columnRef: (t, c) => `${t.alias ?? t.name}["${c}"]`,
}

const tsqlProgress = (p: string) => (p === 'download' ? 'Getting the T-SQL translator (once)…' : 'Starting the T-SQL translator…')

const EXAM_ENGINE: BookEngine = {
  kind: 'exam',
  title: 'Database Development (T-SQL)',
  subtitle: 'Build tables and make the database enforce its own rules: constraints, procedures, triggers, views. Prep for the DBMS exam.',
  sections: EXAM_SECTIONS,
  tasks: EXAM_PAGE_TASKS,
  whole: EXAM_TASKS,
  useProgress: progressStore('stratalab.exam-practice.v1'),
  index: buildIndex('sql', EXAM_SECTIONS),
  language: (tables) => sqlLang({ dialect: MSSQL, schema: tsqlSchema(completionSchema(tables, 'main')), upperCaseKeywords: false }),
  comment: '--',
  writeHint: 'Write your T-SQL here',
  empty: 'There is no query to run yet.',
  warmUp: false,
  intro: (
    <>
      Selection and NULL, joins, subqueries, grouping, changing data, constraints, procedures and triggers, in the order a database course teaches them, on a small library of our own: shelves, authors, books, members, loans, reviews and a log. Read the note, run the example, then solve the task by analogy; a <b>Fix the query</b> task starts with a query that has a mistake in it. Nothing is graded. Write SQL Server's T-SQL: <code className="mono">books</code>, <code className="mono">dbo.books</code> and <code className="mono">exam.dbo.books</code> are the same table. Queries here say <code className="mono">books</code>, and what you create gets <code className="mono">dbo.</code> in front, as Microsoft recommends. Tasks that change data compare your tables with the answer's, and <b>Restore tables</b> puts the library back as it was (and drops the procedures and triggers you made). Your own course scripts run in a T-SQL tab:{' '}
      <button className="underline" style={{ color: 'var(--accent)' }} onClick={() => openCourseScript()}>
        how to load one
      </button>
      .
    </>
  ),
  run: async (code, tag, isStopped, onProgress) => {
    const r = await runExam(code, tag, isStopped, (p) => onProgress(tsqlProgress(p)))
    return { table: r.table, more: r.more, notes: [], messages: r.messages, translation: r.notes, output: r.output, trace: r.trace }
  },
  rows: async (code, tag) => {
    const r = await runExam(code, tag, () => false)
    if (!r.table) throw new Error('The query gave no result.')
    return resultRows(r.table)
  },
  stop: (tag) => void cancelQuery(tag),
  openInLab: (code, title) => openAndRun(code, title, 'tsql'),
  openTitle: 'Open this query in a T-SQL tab of the workbench',
  tableRef: (t) => t.name,
  peek: (t) => `SELECT * FROM ${t.name};`,
  columnRef: (t, c) => `${t.name}.${c}`,
}

const ENGINES: Record<BookKind, BookEngine> = { sql: SQL_ENGINE, python: PY_ENGINE, exam: EXAM_ENGINE }

/** The first row of the Practice menu: the practice opened last, with the section it was left in and how much of it is solved. */
export function practiceContinue(): { label: string; open: () => void; kind: PracticeKindName } | null {
  const last = readLastPractice()
  if (!last) return null
  const name = PRACTICE_NAMES[last.kind]
  if (last.kind === 'powerbi') return { label: name, kind: last.kind, open: () => openPracticeBook('powerbi') }
  // Data Mining course page: the topic and how many of its questions are answered correctly, read from what the page saved
  if (last.kind === 'dm') {
    const where = parseLast(localStorage.getItem(DM_LAST_KEY))
    return { label: lastLabel(name, where, readDmProgress()), kind: last.kind, open: () => openCoursePage('dm', where?.topic) }
  }
  const kind = last.kind
  const engine = ENGINES[kind]
  // a section that was cut into parts since: its first part
  const section = engine.tasks.find((s) => s.id === last.at) ?? engine.tasks.find((s) => s.parent === last.at)
  const solved = engine.useProgress.getState().solved
  // a section that is gone (renamed, removed) or the overview: the book as a whole
  if (!section) {
    const all = engine.tasks.flatMap((s) => (s.bonus ? [] : s.taskIds))
    return { label: `${name} · ${solvedIn(all, solved)}/${all.length}`, kind, open: () => openPracticeBook(kind) }
  }
  const title = engine.sections.find((s) => s.id === section.id)?.title ?? section.id
  const count = section.taskIds.length ? ` ${solvedIn(section.taskIds, solved)}/${section.taskIds.length}` : ''
  return { label: `${name} · ${title}${count}`, kind, open: () => openPracticeBook(kind, section.id) }
}

export const BookContext = createContext<BookEngine>(SQL_ENGINE)
/** One task per screen: its cell starts a line shorter, so more tasks fit without scrolling. */
export const OneByOne = createContext(false)
const useBook = () => useContext(BookContext)

/** The page's one right-click menu: any block asks for it to open at a point, with its own items. */
export const MenuContext = createContext<(at: { x: number; y: number }, items: MenuItem[]) => void>(() => {})

const copy = (text: string) => void navigator.clipboard?.writeText(text).catch(() => {})

/** What the user has selected on the page, if anything: offered first in every menu. */
function selectionItems(): MenuItem[] {
  const sel = window.getSelection()?.toString() ?? ''
  return sel.trim() ? [['Copy selection', () => copy(sel)], 'separator'] : []
}

/** Handlers for an element that opens the menu on right-click, and on a long press on a touch screen. */
function useContextMenu(items: () => MenuItem[]) {
  const open = useContext(MenuContext)
  const longPress = useLongPress((at) => open(at, [...selectionItems(), ...items()]))
  return {
    ...longPress,
    onContextMenu: (e: React.MouseEvent) => {
      // A link keeps the browser's menu (open in a new tab); the innermost block wins.
      if ((e.target as HTMLElement).closest('a')) return
      e.preventDefault()
      e.stopPropagation()
      open({ x: e.clientX, y: e.clientY }, [...selectionItems(), ...items()])
    },
  }
}

const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export { Prose }

const newTermMark = Decoration.mark({ class: 'cm-new-term' })

/** Marks the words of `needles` in a read-only example: the link from a note's new terms to the code that uses them. */
function termMarks(needles: string[], ignoreCase: boolean): Extension {
  const build = (doc: string): DecorationSet => Decoration.set(termRanges(doc, needles, ignoreCase).map(([a, b]) => newTermMark.range(a, b)))
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = build(view.state.doc.toString())
      }
      update(u: { docChanged: boolean; view: EditorView }) {
        if (u.docChanged) this.decorations = build(u.view.state.doc.toString())
      }
    },
    { decorations: (v) => v.decorations },
  )
}

/** Each press is a step of its own in the history: Ctrl+Z takes back one indent, not the typing around it. */
const oneStep = (command: StateCommand) => (view: EditorView) => command({ state: view.state, dispatch: (tr) => view.dispatch({ changes: tr.changes, selection: tr.selection, scrollIntoView: true, userEvent: 'input.indent', annotations: isolateHistory.of('full') }) })

/** Tab indents instead of leaving the editor; CodeMirror itself lets Esc then Tab leave. */
const TAB_KEYS = [
  {
    key: 'Tab',
    run: oneStep(({ state, dispatch }) => (state.selection.ranges.every((r) => r.empty) ? (dispatch(state.update(state.replaceSelection('  '))), true) : indentMore({ state, dispatch }))),
    // an editor that has nothing to take out still keeps the focus
    shift: (view: EditorView) => (oneStep(indentLess)(view), true),
  },
  // CodeMirror does this by itself only when nothing else wants Esc, and with text selected something does
  { key: 'Escape', run: (view: EditorView) => (view.setTabFocusMode(2000), false) },
  // an open list of names takes Enter for itself, unless the chosen name is already written in full: then Enter would do nothing
  // after BEGIN and "(" the next line goes one level in
  {
    key: 'Enter',
    run: (view: EditorView) => {
      const { state } = view
      const sel = state.selection.main
      const line = state.doc.lineAt(sel.from)
      const before = line.text.slice(0, sel.from - line.from)
      if (completionStatus(state) === 'active') {
        const typed = /[\w@]+$/.exec(before)?.[0].toLowerCase()
        if (!typed || selectedCompletion(state)?.label.toLowerCase() !== typed) return false
        closeCompletion(view)
      }
      if (state.selection.ranges.length > 1 || !opensBlock(before)) return insertNewlineKeepIndent(view)
      const insert = `\n${nextIndent(before)}`
      // a closing bracket right after goes on a line of its own
      const after = state.doc.sliceString(sel.to, line.to).startsWith(')') ? `\n${/^\s*/.exec(line.text)![0]}` : ''
      view.dispatch({ changes: { from: sel.from, to: sel.to, insert: insert + after }, selection: { anchor: sel.from + insert.length }, scrollIntoView: true, userEvent: 'input' })
      return true
    },
  },
]

export function CellEditor({ value, onChange, onRun, onCheck, minLines, hint, label, marks, insert, rewrite, look: own, tabIndents, extra }: { value: string; onChange: (v: string) => void; onRun: () => void; onCheck?: () => void; minLines: number; hint?: string; label: string; /** words to mark (an example's link to its note) */ marks?: string[]; /** filled while the editor stands: puts a skeleton at the cursor */ insert?: MutableRefObject<((snippet: string) => void) | null>; /** filled while the editor stands: changes the text in one step of the history */ rewrite?: MutableRefObject<((edits: (doc: string) => { from: number; to: number; insert: string }[]) => void) | null>; /** its own colours, in place of the app theme's */ look?: Extension; /** Tab and Shift+Tab indent, Enter keeps the indent; Esc then Tab leaves */ tabIndents?: boolean; /** marks of the page's own in the text */ extra?: Extension }) {
  const box = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const text = useRef(value)
  const handlers = useRef({ onChange, onRun, onCheck })
  handlers.current = { onChange, onRun, onCheck }
  const [visible, setVisible] = useState(false)
  const book = useBook()
  const dark = useLab((s) => s.theme === 'dark')
  const tables = useLab((s) => s.tables)
  // The language (it knows the tables) and the theme change in place: the editor is not made again under the learner's hands, which would drop the focus and a key typed meanwhile.
  const live = useRef<EditorView | null>(null)
  const [language] = useState(() => new Compartment())
  const [look] = useState(() => new Compartment())
  const [more] = useState(() => new Compartment())
  const marksKey = marks?.join(' ') ?? ''
  // until the learner has put the cursor somewhere, a skeleton goes to the end of the text, not above its first line
  const touched = useRef(false)

  useEffect(() => {
    if (!insert) return
    insert.current = (snippet) => {
      const view = live.current
      if (!view) return
      const doc = view.state.doc.toString()
      const sel = view.state.selection.main
      const at = touched.current ? sel : { from: doc.length, to: doc.length }
      const p = placeSnippet(doc, at.from, at.to, snippet)
      const held: [Element, number][] = []
      for (let e = view.dom.parentElement; e; e = e.parentElement) held.push([e, e.scrollTop])
      // one step of its own in the history: Ctrl+Z takes the skeleton out and nothing else
      view.dispatch({ changes: { from: p.from, to: p.to, insert: p.insert }, selection: p.select, annotations: isolateHistory.of('full'), userEvent: 'input' })
      view.contentDOM.focus({ preventScroll: true })
      // WebKit scrolls to the cursor of an editable text all the same, at once or a frame later: put the page back where it was
      const back = () => { for (const [e, top] of held) if (e.scrollTop !== top) e.scrollTop = top }
      back()
      requestAnimationFrame(() => { back(); requestAnimationFrame(back) })
      // the editor comes into sight after a double click is over: a page that jumps at once puts the second click on something else
      setTimeout(() => live.current === view && view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'nearest' }) }), 500)
    }
    return () => void (insert.current = null)
  }, [insert])

  useEffect(() => {
    if (!rewrite) return
    rewrite.current = (edits) => {
      const view = live.current
      if (!view) return
      const changes = edits(view.state.doc.toString())
      // the cursor moves with the text around it; view.focus() puts it back into the page, contentDOM.focus() would not
      if (changes.length) view.dispatch({ changes, annotations: isolateHistory.of('full'), userEvent: 'input' })
      view.focus()
    }
    return () => void (rewrite.current = null)
  }, [rewrite])

  useEffect(() => {
    // The last entry is the current one: after a jump to a linked task two can arrive together, the older "not in view" first.
    // Once made, the editor stays: the placeholder is not the editor's height (a long cell in a narrow column: 1750 px against 1510), so
    // going back to it moved the cell across the margin and the two swapped for ever, the column jumping under the finger (WebKit).
    const seen = new IntersectionObserver((entries) => entries[entries.length - 1].isIntersecting && setVisible(true), { rootMargin: '600px 0px' })
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || !host.current) return
    const view = new EditorView({
      parent: host.current,
      doc: text.current,
      extensions: [
        Prec.highest(
          keymap.of([
            { key: 'Mod-Enter', run: () => (handlers.current.onRun(), true) },
            { key: 'Mod-Shift-Enter', run: () => (handlers.current.onCheck?.(), true) },
            ...(tabIndents ? TAB_KEYS : []),
          ]),
        ),
        more.of(extra ?? []),
        basicSetup,
        EditorView.lineWrapping,
        // No clipping box around the editor, so the completion list can reach out of it: round the editor itself.
        EditorView.theme({ '&': { borderRadius: '5px' }, '.cm-scroller': { borderRadius: '5px' }, '.cm-gutters': { borderRadius: '5px 0 0 5px' } }),
        language.of(book.language(tables)),
        look.of(own ?? (dark ? [Prec.high(darkBackground), oneDark] : lightTheme)),
        // The current-line band is neutral grey in a task cell (not the accent green) and absent in an example (nothing to point at).
        Prec.highest(EditorView.theme({ '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: handlers.current.onCheck ? 'color-mix(in srgb, var(--text) 5%, transparent)' : 'transparent' } })),
        hint ? placeholder(hint) : [],
        marks?.length ? termMarks(marks, book.kind === 'sql') : [],
        EditorView.contentAttributes.of({ 'aria-label': label }),
        EditorView.updateListener.of((u) => {
          if (u.selectionSet || (u.focusChanged && u.view.hasFocus)) touched.current = true
          if (!u.docChanged) return
          text.current = u.state.doc.toString()
          handlers.current.onChange(text.current)
        }),
      ],
    })
    live.current = view
    return () => {
      live.current = null
      view.destroy()
    }
    // The text lives in the ref: the editor is rebuilt only for what its setup depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, marksKey])

  useEffect(() => {
    live.current?.dispatch({ effects: [language.reconfigure(book.language(tables)), look.reconfigure(own ?? (dark ? [Prec.high(darkBackground), oneDark] : lightTheme))] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark, tables, own])

  useEffect(() => {
    live.current?.dispatch({ effects: more.reconfigure(extra ?? []) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extra])

  const lines = Math.max(minLines, text.current.split('\n').length)
  return (
    <div ref={box} style={{ minHeight: lines * LINE + 8, border: '1px solid var(--line)', borderRadius: 6, background: 'var(--code-bg)' }}>
      {visible ? (
        <div ref={host} data-testid="practice-editor" />
      ) : (
        <pre className="mono m-0 px-10 py-1 overflow-hidden" style={{ fontSize: 13, lineHeight: `${LINE}px` }}>
          {text.current}
        </pre>
      )}
    </div>
  )
}

export type Run =
  | { status: 'idle' }
  | { status: 'running'; message: string }
  | { status: 'error'; message: string }
  | { status: 'done'; ms: number; result: BookRun }

/** Running one cell: Stop, what is being started the first time, and the notes on Fabric. */
export function useCellRun(id: string) {
  const book = useBook()
  const [run, setRun] = useState<Run>({ status: 'idle' })
  const stopped = useRef(false)
  const exec = async (code: string): Promise<BookRun | null> => {
    if (!code.trim()) {
      setRun({ status: 'error', message: book.empty })
      return null
    }
    stopped.current = false
    const t0 = performance.now()
    setRun({ status: 'running', message: 'Running…' })
    try {
      const result = await book.run(code, `practice-${id}`, () => stopped.current, (message) => setRun({ status: 'running', message }))
      setRun({ status: 'done', ms: performance.now() - t0, result })
      return result
    } catch (e) {
      setRun({ status: 'error', message: e instanceof Error ? e.message : String(e) })
      return null
    }
  }
  /** Adds a note under a finished run. */
  const note = (n: FabricNote) => setRun((r) => (r.status === 'done' ? { ...r, result: { ...r.result, notes: [...r.result.notes, n] } } : r))
  const stop = () => {
    stopped.current = true
    book.stop(`practice-${id}`)
  }
  return { run, exec, stop, note }
}

const SHOWN_ROWS = 10
const ROW_H = 26
const HEAD_H = 46
/** Room for the horizontal scrollbar of a wide table, so a short table needs no vertical scroll. */
const SCROLLBAR_H = 16

export function Grid({ table, tight = false }: { table: Table; tight?: boolean }) {
  return (
    <div className="rounded-md overflow-hidden" style={{ height: Math.min(table.numRows, SHOWN_ROWS) * ROW_H + HEAD_H + 2 + (table.numRows <= SHOWN_ROWS ? SCROLLBAR_H : 0), border: '1px solid var(--line)' }}>
      <DataGrid table={table} compact tight={tight} />
    </div>
  )
}

/** A cell whose last line is one number or short text: its text, or null for a table, a chart or a long value. */
function singleValue(o: Output): string | null {
  if (o.output_type !== 'execute_result' || o.data['image/png']) return null
  const text = (o.data['text/plain'] ?? '').trim()
  return text && text.length <= 60 && !text.includes('\n') ? text : null
}

function SingleValue({ text }: { text: string }) {
  return (
    <div className="inline-flex items-baseline gap-2 rounded-md px-3 py-1.5" style={{ background: 'var(--panel-2)' }}>
      <span style={{ color: 'var(--muted)', fontSize: 12 }}>Result</span>
      <span className="mono font-semibold" style={{ fontSize: 18 }}>
        {text}
      </span>
    </div>
  )
}

export function RunResult({ run, onRetry }: { run: Run; onRetry?: () => void }) {
  const book = useBook()
  const kernel = useLab((s) => s.python)
  if (run.status === 'idle') return null
  if (run.status === 'running')
    return (
      <div className="flex items-center gap-2 py-1" role="status" style={{ color: 'var(--muted)' }}>
        <Loader2 size={14} className="animate-spin" /> {book.kind === 'python' && kernel.status === 'loading' ? (kernel.text.startsWith('Loading ') ? pythonLoading(kernel, true) : 'Starting Python (once, about ten seconds)…') : run.message}
      </div>
    )
  if (run.status === 'error')
    return (
      <div className="rounded-md px-2.5 py-1.5 flex gap-2 whitespace-pre-wrap" role="status" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
        <XCircle size={15} className="shrink-0 mt-0.5" />
        <span className="min-w-0 break-words">
          {run.message}
          {book.kind !== 'python' && <span className="block"><UnsupportedLink texts={[run.message]} /></span>}
        </span>
      </div>
    )
  const { result } = run
  const rows = result.table?.numRows ?? 0
  return (
    <div className="space-y-1.5">
      {result.outputs ? (
        result.outputs.map((o, i) => {
          const single = !result.frames?.[i] && singleValue(o)
          return single ? <SingleValue key={i} text={single} /> : <OutputView key={i} o={o} onRetry={onRetry} frame={result.frames?.[i] && <Grid table={result.frames[i]} />} />
        })
      ) : result.table && result.table.numCols > 0 ? (
        <Grid table={result.table} />
      ) : result.output || result.messages?.length ? null : (
        <div style={{ color: 'var(--muted)' }}>Done: no rows to show.</div>
      )}
      {!!result.output?.length && (
        <div className="rounded-md px-3 py-1.5 mono overflow-x-auto" role="log" aria-label="Messages" data-testid="run-output" style={{ background: 'var(--panel-2)', fontSize: 12.5, maxHeight: 260, overflowY: 'auto' }}>
          <div style={{ color: 'var(--muted)', fontFamily: 'inherit', fontSize: 11 }}>Messages</div>
          {result.output.map((l, i) => (
            <div key={i} className="whitespace-pre-wrap" style={{ color: l.kind === 'error' ? 'var(--danger)' : 'var(--text)', padding: '1px 0' }}>
              {l.text || ' '}
            </div>
          ))}
          <UnsupportedLink texts={result.output.filter((l) => l.kind === 'error').map((l) => l.text)} />
        </div>
      )}
      <TriggerTrace trace={result.trace} />
      <div style={{ color: 'var(--muted)', fontSize: 12 }}>
        {result.table && !(result.outputs?.some(singleValue) && Object.keys(result.frames ?? {}).length === 0) && (
          <>
            {rows.toLocaleString('en-US')}
            {result.more ? '+' : ''} row{rows === 1 ? '' : 's'} ·{' '}
          </>
        )}
        {run.ms.toFixed(0)} ms
      </div>
      {result.notes.map((n) => (
        <div key={n.id} className="rounded-md px-2.5 py-1.5 flex gap-2" style={{ background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
          <TriangleAlert size={15} className="shrink-0 mt-0.5" />
          <span>{n.text}</span>
        </div>
      ))}
      {!!result.messages?.length && (
        <div className="rounded-md px-2.5 py-1.5 flex gap-2 whitespace-pre-wrap" role="status" data-testid="run-messages" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
          <XCircle size={15} className="shrink-0 mt-0.5" />
          <span className="min-w-0 break-words">
            {result.messages.join('\n')}
            <span className="block">
              <UnsupportedLink texts={result.messages} />
            </span>
          </span>
        </div>
      )}
      {!!result.translation?.length && (
        <details>
          <summary className="cursor-pointer select-none" style={{ color: 'var(--muted)', fontSize: 12 }}>
            What Lab did with your T-SQL ({result.translation.length})
          </summary>
          <ul className="m-0 mt-1 pl-5 space-y-0.5" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            {result.translation.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** The page is wide for code and result tables; running text keeps a line length that reads well. */
const READABLE = 'max-w-[46rem]'

/** A task's question: running text, and code between lines of three backticks shown as a block. */
function Question({ text }: { text: string }) {
  const parts = text.split(/\n*```\n?([\s\S]*?)\n?```\n*/)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <pre key={i} className="mono m-0 px-3 py-2 rounded-md overflow-x-auto" style={{ background: 'var(--panel-2)', fontSize: 13 }}>
            {p}
          </pre>
        ) : p.trim() ? (
          <p key={i} className={`m-0 ${READABLE}`} style={{ fontSize: 15, lineHeight: 1.5 }}>
            <Prose text={p} />
          </p>
        ) : null,
      )}
    </>
  )
}

export function NoteBlock({ block, afterWork, anchor, children }: { block: PracticeNote; afterWork: boolean; anchor: string; children?: ReactNode }) {
  return (
    <div id={anchor} data-testid={block.topic ? 'note-new' : undefined} className={`${block.topic ? 'pn-new space-y-2' : afterWork ? 'space-y-2 pt-5 mt-2' : 'space-y-2'}`} style={{ scrollMarginTop: 72, ...(afterWork && !block.topic ? { borderTop: '1px solid var(--line)' } : {}) }}>
      <div className="font-semibold" style={block.topic ? undefined : { color: 'var(--muted)', fontWeight: 500 }}>
        {block.topic ? (<><span className="pn-label">New:</span> <span className="pn-topic">{block.topic}</span><TermChips terms={newTermsOf(block.text)} /></>) : 'Reminder'}
      </div>
      <p className={`m-0 ${READABLE}`} style={{ fontSize: 15, lineHeight: 1.55 }}>
        <Prose text={block.text} newTerms={!!block.topic} />
      </p>
      {block.syntax && block.syntaxNotes && notesOf(block.syntax, block.syntaxNotes) ? (
        <AnnotatedCode code={block.syntax} notes={block.syntaxNotes} />
      ) : (
        block.syntax && (
          <pre className="mono m-0 px-3 py-2 rounded-md overflow-x-auto" style={{ background: 'var(--panel-2)', fontSize: 13 }}>
            {block.syntax}
          </pre>
        )
      )}
      {block.trap && (
        <p className={`m-0 flex gap-2 ${READABLE}`} style={{ color: 'var(--warn-text)' }}>
          <TriangleAlert size={15} className="shrink-0 mt-0.5" />
          <span>
            <Prose text={block.trap} />
          </span>
        </p>
      )}
      {children}
      {block.tryIt?.map((t) => (
        <ExampleBlock key={t.id} tryIt block={{ kind: 'example', id: t.id, title: t.title, code: t.code, sees: t.sees }} />
      ))}
    </div>
  )
}

function TableItem({ table: t, first }: { table: BookTable; first: boolean }) {
  const book = useBook()
  const open = useContext(MenuContext)
  const tableItems = (): MenuItem[] => [
    [`Copy ${book.tableRef(t)}`, () => copy(book.tableRef(t))],
    [book.kind === 'python' ? 'Copy a look at the rows' : 'Copy SELECT TOP 100', () => copy(book.peek(t))],
    ['Open a look at the rows in Lab', () => (leavePracticeForCanvas(), book.openInLab(book.peek(t), t.name))],
  ]
  // Over a column name the menu is about the column first, then about its table.
  const columnItems = (c: string): MenuItem[] => [
    [`Copy ${c}`, () => copy(c)],
    [`Copy ${book.columnRef(t, c)}`, () => copy(book.columnRef(t, c))],
  ]
  const itemsAt = (target: Element | null): MenuItem[] => {
    const column = target?.closest('[data-column]')?.getAttribute('data-column')
    return [...selectionItems(), ...(column ? [...columnItems(column), 'separator' as const] : []), ...tableItems()]
  }
  const longPress = useLongPress((at) => open(at, itemsAt(document.elementFromPoint(at.x, at.y))))
  return (
    <li
      className="px-3 py-2"
      style={first ? undefined : { borderTop: '1px solid var(--line)' }}
      {...longPress}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        open({ x: e.clientX, y: e.clientY }, itemsAt(e.target as Element))
      }}
    >
      <span className="mono font-semibold">{t.alias ?? t.name}</span>
      <span style={{ color: 'var(--muted)' }}>
        {t.alias ? ` (${t.name})` : ''} · one row: {t.row}
      </span>
      <div className="mono" style={{ color: 'var(--muted)', fontSize: 12, overflowWrap: 'anywhere' }}>
        {t.columns.map((c, i) => (
          <span key={c} data-column={c}>
            {c}
            {i < t.columns.length - 1 ? ', ' : ''}
          </span>
        ))}
      </div>
    </li>
  )
}

export function TablesBlock({ block }: { block: PracticeTables }) {
  return (
    <>
      <ul className="m-0 p-0 list-none rounded-lg overflow-hidden" style={{ border: '1px solid var(--line)' }}>
        {block.tables.map((t, i) => (
          <TableItem key={t.name} table={t} first={i === 0} />
        ))}
      </ul>
      {block.keys && (
        <div className="table-keys">
          <strong>Keys with another name</strong>
          <ul>
            {block.keys.map((k) => (
              <li key={k} className="mono">
                {k}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** Opens the cell in the workbench, in a tab of its language. */
function OpenInLab({ code, title }: { code: string; title: string }) {
  const book = useBook()
  return (
    <button
      className="btn btn-ghost"
      disabled={!code.trim()}
      title={code.trim() ? book.openTitle : 'Write some code first'}
      onClick={() => {
        leavePracticeForCanvas()
        book.openInLab(code, title)
      }}
    >
      <ExternalLink size={14} /> <span className="hidden sm:inline">Open in Lab</span>
    </button>
  )
}

export function RunButton({ run, exec, stop }: { run: Run; exec: () => void; stop: () => void }) {
  const ready = useLab((s) => s.engine.status === 'ready')
  if (run.status === 'running')
    return (
      <button className="btn" onClick={stop}>
        <Square size={14} /> Stop
      </button>
    )
  return (
    <button className="btn" disabled={!ready} onClick={exec} title={ready ? 'Run (Ctrl+Enter)' : 'The engine is still loading'}>
      <Play size={14} /> Run
    </button>
  )
}

/**
 * An example of the page, or (`tryIt`) a "Try it" under a note: the same cell, but it starts from the tables as Restore
 * makes them (what a task of yours left behind is put away first) and puts them back after the run, so it can be run again and
 * again with the same result.
 */
export function ExampleBlock({ block, marks, tryIt = false }: { block: PracticeExampleCell; marks?: string[]; tryIt?: boolean }) {
  const [text, setText] = useState(block.code)
  // Notes belong to the code as written: they show while it is untouched, and "Edit the code" trades them for the editor
  const [editing, setEditing] = useState(false)
  const notesHidden = useNotes((s) => s.hidden)
  const noted = !!notesOf(block.code, block.notes)
  const readThrough = noted && !editing && !notesHidden
  const { run, exec, stop } = useCellRun(block.id)
  const book = useBook()
  // The library page: an example that changes data is put back after its run, so the tasks after it meet the usual tables.
  const restores = book.kind === 'exam' && CHANGES_DATA.test(text)
  const go = () =>
    void (async () => {
      if (tryIt && book.kind === 'exam' && useExamTables.getState().changed) await restoreExam().catch(() => {})
      await exec(text)
      if (restores) await restoreExam().catch(() => {})
    })()
  const ready = useLab((s) => s.engine.status === 'ready')
  const menu = useContextMenu(() => [
    run.status === 'running' ? ['Stop', stop] : ['Run', go, { disabled: !ready, keys: 'Ctrl+Enter' }],
    'separator',
    ['Copy code', () => copy(text)],
    ['Open in Lab', () => (leavePracticeForCanvas(), book.openInLab(text, block.title)), { disabled: !text.trim() }],
  ])
  return (
    <div id={exampleAnchor(block.id)} className={tryIt ? 'space-y-2 pn-try' : 'space-y-2'} data-testid={tryIt ? 'try-it' : undefined} style={{ scrollMarginTop: 72 }} {...menu}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold flex-1 min-w-[12rem]">
          <span style={{ color: tryIt ? 'var(--accent)' : 'var(--muted)', fontWeight: tryIt ? 700 : 500 }}>{tryIt ? 'Try it' : 'Example'} · </span>
          {block.title}
        </span>
        {tryIt && !ready && (
          <span role="status" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            The engine is loading…
          </span>
        )}
        <RunButton run={run} exec={go} stop={stop} />
        <OpenInLab code={text} title={block.title} />
      </div>
      {readThrough ? (
        <div className="space-y-1">
          <AnnotatedCode code={block.code} notes={block.notes} />
          <button type="button" className="btn btn-ghost" style={{ padding: '1px 8px', fontSize: 12.5 }} onClick={() => setEditing(true)} data-testid="edit-annotated">
            Edit the code (notes go away)
          </button>
        </div>
      ) : (
        <>
          {noted && (
            <div className="flex gap-2 justify-end">
              <NotesToggle />
              {editing && (
                <button type="button" className="ac-btn" onClick={() => { setEditing(false); setText(block.code) }}>
                  Back to the notes
                </button>
              )}
            </div>
          )}
          <CellEditor value={block.code} onChange={setText} onRun={go} minLines={1} label={`Example: ${block.title}`} marks={marks} />
        </>
      )}
      {restores && (
        <p className="m-0" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
          {tryIt ? 'Starts from the usual tables and puts them back after the run: run it as often as you like.' : 'This one changes data: the tables are put back as they were after the run.'}
        </p>
      )}
      <RunResult run={run} onRetry={go} />
      {block.sees && run.status === 'done' && (
        <p className={`m-0 ${READABLE}`}>
          <span className="font-semibold">What you see: </span>
          <Prose text={block.sees} />
        </p>
      )}
    </div>
  )
}

// The sentence on the two forms of a solution is said once per page load, under the first task that shows both.
let formsSaid = false

/** Both forms of a solution, the one with more lines first: naming the steps and one long line give the same result. */
function SolutionForms({ solution, alt }: { solution: string; alt: string }) {
  const [says] = useState(() => {
    const first = !formsSaid
    formsSaid = true
    return first
  })
  const lines = (c: string) => c.split('\n').length
  const steps = lines(solution) >= lines(alt) ? solution : alt
  const oneLine = steps === solution ? alt : solution
  return (
    <div className="space-y-1.5">
      {says && (
        <p className="m-0" style={{ color: 'var(--muted)', fontSize: 12 }}>
          Both forms give the same result. Naming the steps is easier to read and to debug; one line is what you will often see in other people’s code.
        </p>
      )}
      {(
        [
          ['Step by step', steps],
          ['In one line', oneLine],
        ] as const
      ).map(([label, code]) => (
        <div key={label}>
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>{label}</div>
          <pre className="mono m-0 mt-0.5 px-3 py-2 rounded-md overflow-x-auto" style={{ background: 'var(--panel-2)', fontSize: 13 }}>
            {code}
          </pre>
        </div>
      ))}
    </div>
  )
}

type CheckState = { verdict: Verdict; trap: string | null; got: ResultData; expected: ResultData } | null

/** `warm`: the cell is shown again as a warm-up, so its ids and run tags must not meet those of the task in its own section. */
const expectedCache = new Map<string, Promise<ResultData | null>>()
/** The rows of a Fix task's solution, run once per task; an error gives null (nothing shown) and is not kept. */
function computedExpected(book: BookEngine, block: PracticeTaskCell): Promise<ResultData | null> {
  let p = expectedCache.get(block.id)
  if (!p) {
    p = book.rows(block.solution, `practice-${block.id}-expected`).catch(() => null)
    expectedCache.set(block.id, p)
    void p.then((d) => d === null && expectedCache.delete(block.id))
  }
  return p
}

function TaskBlock({ section, block, onNext, warm = false }: { section: PracticeSection; block: PracticeTaskCell; onNext: (id: string) => void; warm?: boolean }) {
  const key = (warm ? 'warm-' : '') + block.id
  const book = useBook()
  const oneByOne = useContext(OneByOne)
  const useProgress = book.useProgress
  const number = taskNumber(section, block)
  // A "Fix the query" cell opens with its broken query until the learner changes it; their own text, empty included, stays.
  const saved = useProgress((p) => p.drafts[block.id] ?? block.start ?? '')
  const hints = useProgress((p) => p.hints[block.id] ?? 0)
  const solved = useProgress((p) => p.solved.includes(block.id))
  const [initial, setInitial] = useState(saved)
  const [editorKey, setEditorKey] = useState(0)
  const text = useRef(saved)
  const { run, exec, stop, note } = useCellRun(key)
  const [check, setCheck] = useState<CheckState>(null)
  const [checking, setChecking] = useState(false)
  const [offer, setOffer] = useState(false)
  const [solutionShown, setSolutionShown] = useState(false)
  const [state, setState] = useState<StateVerdict | null>(null)
  const [prints, setPrints] = useState<PrintVerdict | null>(null)
  const ready = useLab((s) => s.engine.status === 'ready')
  // A Fix task with no hand-written result: the rows of its solution, run once and kept (exam page only)
  const [computed, setComputed] = useState<ResultData | null>(null)
  const wantRows = book.kind === 'exam' && expectedKind(block) === 'computed'
  useEffect(() => {
    if (!wantRows || !ready) return
    let live = true
    void computedExpected(book, block).then((d) => live && setComputed(d))
    return () => {
      live = false
    }
  }, [wantRows, ready, block.id])
  // one by one, the task scrolls in its own column: what Check says is brought into sight
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!oneByOne || !(check || state || prints)) return
    const said = card.current?.querySelectorAll('[role="status"]')
    said?.[said.length - 1]?.scrollIntoView({ block: 'nearest' })
  }, [check, state, prints])

  const change = (v: string) => {
    text.current = v
    useProgress.setState((p) => ({ drafts: { ...p.drafts, [block.id]: v } }))
  }
  const go = () => {
    setCheck(null)
    setState(null)
    setPrints(null)
    void exec(text.current)
  }
  /** Progress after a Check: solved (and the offer to skip the section), or the time it last failed. */
  const record = (ok: boolean) => {
    if (!ok) return useProgress.setState((p) => ({ failedAt: { ...p.failedAt, [block.id]: Date.now() } }))
    const p = useProgress.getState()
    const section_ = book.tasks.find((s) => s.id === section.id)!
    if (!warm && !book.noSkip) setOffer(offersKnown(section_, block.id, p))
    const { [block.id]: _gone, ...stillFailed } = p.failedAt
    useProgress.setState({ solved: p.solved.includes(block.id) ? p.solved : [...p.solved, block.id], solvedAt: { ...p.solvedAt, [block.id]: Date.now() }, failedAt: stillFailed })
  }
  const doCheck = async () => {
    if (checking) return
    setCheck(null)
    setState(null)
    setPrints(null)
    setChecking(true)
    try {
      if (block.writes || block.prints) {
        // Changes data or prints: the solution and then the learner's script (each with the task's own test after it),
        // each on a fresh copy; the tables and / or the Messages are compared.
        const tables = block.writes ?? []
        const res = await checkExamWrite(block.id, withThen(block.solution, block.then), tables, async () => {
          const ran = await exec(withThen(text.current, block.then))
          return ran && !ran.failed ? ran : null
        })
        if (!res) return
        const verdict = compareStates(res.got, res.expected, tables)
        const said = block.prints ? comparePrints(res.gotPrints, res.expectedPrints, block.prints === 'any-order') : null
        record(verdict.ok && (!said || said.ok))
        if (tables.length && (!verdict.ok || !said || said.ok)) setState(verdict)
        if (said && (verdict.ok || !tables.length)) setPrints(said)
        return
      }
      const ran = await exec(withThen(text.current, block.then))
      if (!ran || ran.failed) return
      if (!ran.table || ran.table.numCols === 0) {
        if (book.kind === 'python') note({ id: 'no-answer', text: 'Nothing to check: end the cell with the answer itself, not an assignment. Put the variable’s name on the last line.' })
        return
      }
      const got: ResultData = resultRows(ran.table)
      const expected = await book.rows(withThen(block.solution, block.then), `practice-${key}-answer`)
      const verdict = compareResults(got, expected, block.ordered)
      let trap: string | null = null
      if (!verdict.ok) {
        for (const t of block.traps ?? []) {
          const wrong = await book.rows(t.code, `practice-${key}-trap`)
          if (compareResults(got, wrong, block.ordered).ok) {
            trap = t.says
            break
          }
        }
        if (block.start && sameQuery(text.current, block.start)) trap = book.kind === 'python' ? 'This is still the starting code. Compare your result with the expected one: what differs?' : 'This is still the starting query. Compare your rows with the expected ones: what differs?'
        useProgress.setState((p) => ({ failedAt: { ...p.failedAt, [block.id]: Date.now() } }))
      } else {
        const p = useProgress.getState()
        const section_ = book.tasks.find((s) => s.id === section.id)!
        if (!warm && !book.noSkip) setOffer(offersKnown(section_, block.id, p))
        // A task solved twice is still one solved task; only the time of the last pass moves.
        const { [block.id]: _gone, ...stillFailed } = p.failedAt
        useProgress.setState({ solved: p.solved.includes(block.id) ? p.solved : [...p.solved, block.id], solvedAt: { ...p.solvedAt, [block.id]: Date.now() }, failedAt: stillFailed })
        book.onSolved?.(block.id, text.current)
      }
      setCheck({ verdict, trap, got, expected })
    } catch (e) {
      setCheck(null)
      useLab.setState({ importError: `The answer could not be computed ${book.kind === 'python' ? '' : `(were the ${book.kind === 'exam' ? 'dbo' : 'quaera'} tables changed?${book.kind === 'exam' ? ' Restore tables puts them back.' : ''})`}: ${String(e instanceof Error ? e.message : e).split('\n')[0]}` })
    } finally {
      setChecking(false)
    }
  }
  const showSolution = () => {
    if (!confirm('Show the solution? It is added under what you wrote.')) return
    // Under a broken query the solution would run after it: what is there is kept as comments.
    const mine = block.start ? text.current.trimEnd().replace(/^(?!\s*--)(?=.)/gm, `${book.comment} `) : text.current.trimEnd()
    const next = `${mine}${text.current.trim() ? '\n\n' : ''}${book.comment} Solution:\n${block.solution}\n`
    change(next)
    setInitial(next)
    setEditorKey((k) => k + 1)
    setSolutionShown(true)
    useProgress.setState((p) => (p.peeked.includes(block.id) ? p : { peeked: [...p.peeked, block.id] }))
  }
  const next = check?.verdict.ok ? nextTask(book.tasks, useProgress.getState()) : null
  const said = check ? describeVerdict(check.verdict, book.kind === 'python' ? 'python' : 'sql') : null
  const moreHint = () => useProgress.setState((p) => ({ hints: { ...p.hints, [block.id]: hints + 1 } }))
  const clear = () => {
    if (text.current.trim() && !confirm('Clear your answer?')) return
    change('')
    setInitial('')
    setEditorKey((k) => k + 1)
    setCheck(null)
  }
  const edited = block.start != null && saved !== block.start
  const resetToStart = () => {
    if (block.start == null) return
    if (text.current.trim() && !sameQuery(text.current, block.start) && !confirm(`Replace what you wrote with the starting ${book.kind === 'python' ? 'code' : 'query'}?`)) return
    useProgress.setState((p) => {
      const { [block.id]: _gone, ...drafts } = p.drafts
      return { drafts }
    })
    text.current = block.start
    setInitial(block.start)
    setEditorKey((k) => k + 1)
    setCheck(null)
  }
  const menu = useContextMenu(() => [
    run.status === 'running' ? ['Stop', stop] : ['Run', go, { disabled: !ready, keys: 'Ctrl+Enter' }],
    ['Check', () => void doCheck(), { disabled: !ready || checking, keys: 'Ctrl+Shift+Enter' }],
    'separator',
    [hints < block.hints.length ? `Hint ${hints + 1}/${block.hints.length}` : 'No more hints', moreHint, { disabled: hints >= block.hints.length }],
    ['Show the solution', showSolution],
    'separator',
    ['Copy my answer', () => copy(text.current), { disabled: !text.current.trim() }],
    ['Open in Lab', () => (leavePracticeForCanvas(), book.openInLab(text.current, `Task ${number}`)), { disabled: !text.current.trim() }],
    block.start != null ? [`Reset to the starting ${book.kind === 'python' ? 'code' : 'query'}`, resetToStart, { disabled: !edited }] : ['Clear my answer', clear],
    ...(book.kind === 'exam' ? ([['Copy link to this task', () => copy(`${location.origin}${location.pathname}#practice=exam&task=${block.id}`)]] as MenuItem[]) : []),
  ])
  const editor = <CellEditor key={editorKey} value={initial} onChange={change} onRun={go} onCheck={() => void doCheck()} minLines={oneByOne ? 3 : 4} hint={book.writeHint} label={`Task ${number}: your answer`} />

  return (
    <div ref={card} id={`${warm ? 'warm-' : ''}task-${block.id}`} className="rounded-lg p-3 space-y-2" {...menu} style={{ background: 'var(--panel)', border: `1px solid ${solved ? 'var(--accent)' : 'var(--line)'}`, scrollMarginTop: 72 }}>
      <div className="font-semibold flex items-center gap-x-2 gap-y-1 flex-wrap">
        {solved ? <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} aria-label="Solved" /> : block.start != null && book.kind !== 'exam' ? <Wrench size={16} style={{ color: 'var(--warn-text)' }} /> : <GraduationCap size={16} style={{ color: 'var(--muted)' }} />}
        Task {number} · {block.title}
        {book.kind === 'exam' && <TypeTag task={block} />}
        <LevelTag task={block} sectionId={section.id} />
      </div>
      <Question text={block.question} />
      {block.then && (
        <div className="space-y-1" data-testid="task-then">
          <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>Check runs your script, then this (after a GO):</div>
          <pre className="mono m-0 px-3 py-2 rounded-md overflow-x-auto" style={{ background: 'var(--panel-2)', fontSize: 13 }}>
            {block.then}
          </pre>
        </div>
      )}
      {block.expected || (wantRows && computed) ? (
        <div className="task-with-expected grid gap-2 items-start grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(12rem,18rem)]">
          <div className="min-w-0">{editor}</div>
          <ExpectedRows data={block.expected ?? computed!} title={block.expected ? undefined : 'The result you should get'} limit={block.expected ? undefined : 30} />
        </div>
      ) : (
        editor
      )}
      <div className="task-actions flex items-center gap-1.5 flex-wrap">
        <RunButton run={run} exec={go} stop={stop} />
        <button className="btn btn-primary" disabled={!ready || checking} onClick={() => void doCheck()} title="Run your cell and compare its result with the answer (Ctrl+Shift+Enter)">
          {checking ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Check
        </button>
        <button className="btn" disabled={hints >= block.hints.length} onClick={moreHint}>
          <Lightbulb size={14} /> Hint {hints < block.hints.length ? `${hints + 1}/${block.hints.length}` : ''}
        </button>
        <button className="btn btn-ghost" onClick={showSolution}>
          <Eye size={14} /> Solution
        </button>
        {block.start != null && (
          <button className="btn btn-ghost" disabled={!edited} onClick={resetToStart} title={`Put the starting ${book.kind === 'python' ? 'code' : 'query'} back in the cell`}>
            <RotateCcw size={14} /> Reset to start
          </button>
        )}
        <OpenInLab code={text.current} title={`Task ${number}`} />
        {block.writes && <RestoreButton />}
      </div>
      {block.writes && (
        <p className="m-0" style={{ color: 'var(--muted)', fontSize: 12.5 }}>
          Changes {block.writes.map((t) => `dbo.${t}`).join(', ')}. Run works on the tables as they are now; Check starts from a fresh copy.
        </p>
      )}
      {hints > 0 && (
        <ol className="m-0 p-0 list-none space-y-0.5">
          {block.hints.slice(0, hints).map((h, i) => (
            <li key={i} className="flex gap-1.5">
              <Lightbulb size={13} className="shrink-0 mt-0.5" style={{ color: 'var(--warn-text)' }} />
              <Hint text={h} sectionN={section.n} />
            </li>
          ))}
        </ol>
      )}
      <RunResult run={run} onRetry={go} />
      {solutionShown && block.pg && (
        <details>
          <summary className="cursor-pointer select-none" style={{ color: 'var(--muted)', fontSize: 12 }}>
            In PostgreSQL
          </summary>
          <pre className="mono m-0 mt-1 px-3 py-2 rounded-md overflow-x-auto" style={{ background: 'var(--panel-2)', fontSize: 13 }}>
            {block.pg}
          </pre>
        </details>
      )}
      {solutionShown && block.solutionAlt && <SolutionForms solution={block.solution} alt={block.solutionAlt} />}
      {check && said && (
        <div role="status" className="rounded-md px-2.5 py-1.5 flex gap-2" style={check.verdict.ok ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
          {check.verdict.ok ? <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> : <XCircle size={15} className="shrink-0 mt-0.5" />}
          <span className="flex-1 min-w-0">
            <b>{said.title}</b>
            {check.verdict.ok ? ' ' : <br />}
            <Prose text={check.trap ?? said.detail} />
          </span>
          {next && (
            <button className="btn shrink-0" onClick={() => onNext(next)}>
              Next task <ArrowDown size={14} />
            </button>
          )}
        </div>
      )}
      {check && !check.verdict.ok && <ResultCompare got={check.got} expected={check.expected} trap={check.trap != null} />}
      {state && <StateSaid state={state} next={state.ok && !prints ? nextTask(book.tasks, useProgress.getState()) : null} onNext={onNext} />}
      {prints && <PrintsSaid verdict={prints} next={prints.ok ? nextTask(book.tasks, useProgress.getState()) : null} onNext={onNext} />}
      {block.why && (solved || solutionShown) && <Why text={block.why} />}
      {offer && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex-1 min-w-[12rem]">You solved the hardest task of this section. Skip the rest?</span>
          <button
            className="btn"
            onClick={() => {
              useProgress.setState((p) => ({ known: p.known.includes(section.id) ? p.known : [...p.known, section.id] }))
              setOffer(false)
            }}
          >
            Mark the section as known
          </button>
        </div>
      )}
    </div>
  )
}

/** Puts the exam page's library back as it was. In the header it stands out once the tables were changed. */
export function RestoreButton({ header = false }: { header?: boolean }) {
  const changed = useExamTables((s) => s.changed)
  const restoring = useExamTables((s) => s.restoring)
  const ready = useLab((s) => s.engine.status === 'ready')
  const [done, setDone] = useState(false)
  const go = async () => {
    try {
      await restoreExam()
      setDone(true)
      setTimeout(() => setDone(false), 2000)
    } catch (e) {
      useLab.setState({ importError: `The tables could not be restored: ${String(e instanceof Error ? e.message : e).split('\n')[0]}` })
    }
  }
  return (
    <button
      className={`btn${header && changed ? ' btn-primary' : header ? '' : ' btn-ghost'}`}
      disabled={!ready || restoring}
      onClick={() => void go()}
      title={changed ? 'The tables were changed: put the library back as it was, every table and every row' : 'Put the library back as it was, every table and every row'}
      aria-label={header ? (done ? 'Restored' : changed ? 'Tables changed · Restore' : 'Restore tables') : undefined}
      data-testid={header ? 'restore-tables' : undefined}
    >
      {restoring ? <Loader2 size={14} className="animate-spin" /> : done ? <Check size={14} /> : header ? <DatabaseBackup size={14} /> : <RotateCcw size={14} />} <span className={header ? 'ps-restore-label' : undefined}>{done ? 'Restored' : header && changed ? 'Tables changed · Restore' : 'Restore tables'}</span>
    </button>
  )
}

function Why({ text }: { text: string }) {
  return (
    <div className={`rounded-md px-3 py-2 ${READABLE}`} style={{ background: 'var(--panel-2)' }} data-testid="task-why">
      <span className="font-semibold">Why: </span>
      <Prose text={text} />
    </div>
  )
}

/** What a Check of a task that changes data says, and where yours and the answer's tables part. */
function StateSaid({ state, next, onNext }: { state: StateVerdict; next: string | null; onNext: (id: string) => void }) {
  const said = describeState(state, 'dbo')
  return (
    <>
      <div role="status" className="rounded-md px-2.5 py-1.5 flex gap-2" style={state.ok ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
        {state.ok ? <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> : <XCircle size={15} className="shrink-0 mt-0.5" />}
        <span className="flex-1 min-w-0">
          <b>{said.title}</b>
          {state.ok ? ' ' : <br />}
          <Prose text={said.detail} />
        </span>
        {next && (
          <button className="btn shrink-0" onClick={() => onNext(next)}>
            Next task <ArrowDown size={14} />
          </button>
        )}
      </div>
      {!state.ok && state.problem === 'differs' && (
        <div className="space-y-1">
          <div style={{ color: 'var(--muted)', fontSize: 12 }}>
            dbo.{state.table} after your script, and after the answer:
          </div>
          <ResultCompare got={state.got} expected={state.expected} trap={false} />
        </div>
      )}
    </>
  )
}

/** What a Check by Messages says. */
function PrintsSaid({ verdict, next, onNext }: { verdict: PrintVerdict; next: string | null; onNext: (id: string) => void }) {
  const said = describePrints(verdict)
  return (
    <div role="status" data-testid="prints-said" className="rounded-md px-2.5 py-1.5 flex gap-2" style={verdict.ok ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
      {verdict.ok ? <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> : <XCircle size={15} className="shrink-0 mt-0.5" />}
      <span className="flex-1 min-w-0">
        <b>{said.title}</b>
        {verdict.ok ? ' ' : <br />}
        <Prose text={said.detail} />
      </span>
      {next && (
        <button className="btn shrink-0" onClick={() => onNext(next)}>
          Next task <ArrowDown size={14} />
        </button>
      )}
    </div>
  )
}

/** One option's code run on the library, then the tables put back: trying an option changes nothing. */
function OptionRun({ id, code, look }: { id: string; code: string; look?: string }) {
  const { run, exec, stop } = useCellRun(id)
  const exam = useBook().kind === 'exam'
  const go = async () => {
    await exec(look ? `${code.trimEnd().replace(/;?$/, ';')}\n${look}` : code)
    if (exam) await restoreExam().catch(() => {})
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 flex-wrap">
        <RunButton run={run} exec={() => void go()} stop={stop} />
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>{look ? 'Runs it, then the query below it to show the effect; the tables are put back after.' : exam ? 'Runs it; the tables are put back after.' : 'Runs it on the table as it is.'}</span>
      </div>
      <RunResult run={run} onRetry={() => void go()} />
    </div>
  )
}

/** A task answered by picking one of a few options (a trap, a rule): each option with code can be run first. */
function ChoiceTask({ section, block, onNext }: { section: PracticeSection; block: PracticeTaskCell; onNext: (id: string) => void }) {
  const book = useBook()
  const useProgress = book.useProgress
  const number = taskNumber(section, block)
  const solved = useProgress((p) => p.solved.includes(block.id))
  const peeked = useProgress((p) => p.peeked.includes(block.id))
  const hints = useProgress((p) => p.hints[block.id] ?? 0)
  const options = block.choice!
  const right = options.findIndex((o) => o.right)
  const [picked, setPicked] = useState<number | null>(null)
  const [checked, setChecked] = useState<number | null>(null)
  const [tried, setTried] = useState<number | null>(null)
  const reveal = solved || peeked
  const check = () => {
    if (picked == null) return
    setChecked(picked)
    if (picked === right) {
      const p = useProgress.getState()
      const { [block.id]: _gone, ...stillFailed } = p.failedAt
      useProgress.setState({ solved: p.solved.includes(block.id) ? p.solved : [...p.solved, block.id], solvedAt: { ...p.solvedAt, [block.id]: Date.now() }, failedAt: stillFailed })
    } else useProgress.setState((p) => ({ failedAt: { ...p.failedAt, [block.id]: Date.now() } }))
  }
  const showAnswer = () => {
    if (!confirm('Show the right option?')) return
    setPicked(right)
    useProgress.setState((p) => (p.peeked.includes(block.id) ? p : { peeked: [...p.peeked, block.id] }))
  }
  const ok = checked != null && checked === right
  const next = ok ? nextTask(book.tasks, useProgress.getState()) : null
  return (
    <div id={`task-${block.id}`} className="rounded-lg p-3 space-y-2" data-testid="choice-task" style={{ background: 'var(--panel)', border: `1px solid ${solved ? 'var(--accent)' : 'var(--line)'}`, scrollMarginTop: 72 }}>
      <div className="font-semibold flex items-center gap-x-2 gap-y-1 flex-wrap">
        {solved ? <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} aria-label="Solved" /> : <GraduationCap size={16} style={{ color: 'var(--muted)' }} />}
        Task {number} · {block.title}
        {book.kind === 'exam' && <TypeTag task={block} />}
        <LevelTag task={block} sectionId={section.id} />
      </div>
      <Question text={block.question} />
      <div role="radiogroup" aria-label={`Task ${number}: options`} className="space-y-1.5">
        {options.map((o, i) => {
          const shownWhy = reveal || checked === i
          const mark = reveal && i === right ? 'var(--accent)' : checked === i && i !== right ? 'var(--warn-text)' : picked === i ? 'var(--accent)' : 'var(--line)'
          return (
            <div key={i} className="rounded-md px-2.5 py-2 space-y-1.5" style={{ border: `1px solid ${mark}`, background: 'var(--work-panel, var(--panel))' }}>
              <label className="flex gap-2 items-start cursor-pointer">
                <input type="radio" name={`choice-${block.id}`} className="mt-1" checked={picked === i} onChange={() => setPicked(i)} />
                <span className="font-semibold w-4 shrink-0">{optionLetter(i)}</span>
                {o.code ? (
                  <pre className="mono m-0 flex-1 min-w-0 whitespace-pre-wrap break-words" style={{ fontSize: 13 }}>
                    {o.text}
                  </pre>
                ) : (
                  <span className="flex-1 min-w-0">
                    <Prose text={o.text} />
                  </span>
                )}
                {o.code && tried !== i && (
                  <button className="btn btn-ghost shrink-0" onClick={(e) => (e.preventDefault(), setTried(i))} title="Run this option on the library">
                    <Play size={13} /> <span className="hidden sm:inline">Try it</span>
                  </button>
                )}
              </label>
              {o.code && tried === i && <OptionRun id={`${block.id}-${i}`} code={o.text} look={block.look} />}
              {shownWhy && (
                <p className="m-0 flex gap-1.5" style={{ color: i === right ? 'var(--accent)' : 'var(--warn-text)', fontSize: 13.5 }}>
                  {i === right ? <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> : <XCircle size={14} className="shrink-0 mt-0.5" />}
                  <span>
                    <Prose text={o.why} />
                  </span>
                </p>
              )}
            </div>
          )
        })}
      </div>
      <div className="task-actions flex items-center gap-1.5 flex-wrap">
        <button className="btn btn-primary" disabled={picked == null} onClick={check}>
          <Check size={14} /> Check
        </button>
        {block.hints.length > 0 && (
          <button className="btn" disabled={hints >= block.hints.length} onClick={() => useProgress.setState((p) => ({ hints: { ...p.hints, [block.id]: hints + 1 } }))}>
            <Lightbulb size={14} /> Hint {hints < block.hints.length ? `${hints + 1}/${block.hints.length}` : ''}
          </button>
        )}
        <button className="btn btn-ghost" onClick={showAnswer}>
          <Eye size={14} /> Answer
        </button>
      </div>
      {hints > 0 && (
        <ol className="m-0 p-0 list-none space-y-0.5">
          {block.hints.slice(0, hints).map((h, i) => (
            <li key={i} className="flex gap-1.5">
              <Lightbulb size={13} className="shrink-0 mt-0.5" style={{ color: 'var(--warn-text)' }} />
              <Hint text={h} sectionN={section.n} />
            </li>
          ))}
        </ol>
      )}
      {checked != null && (
        <div role="status" className="rounded-md px-2.5 py-1.5 flex gap-2" style={ok ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--warn-soft)', color: 'var(--warn-text)' }}>
          {ok ? <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> : <XCircle size={15} className="shrink-0 mt-0.5" />}
          <span className="flex-1 min-w-0">
            <b>{ok ? 'Correct!' : `Not ${optionLetter(checked)}`}</b> {ok ? 'The reasons for every option are under them.' : 'Its reason is under it. Try another one.'}
          </span>
          {next && (
            <button className="btn shrink-0" onClick={() => onNext(next)}>
              Next task <ArrowDown size={14} />
            </button>
          )}
        </div>
      )}
      {block.why && reveal && <Why text={block.why} />}
    </div>
  )
}

export function Block({ section, block, index, afterWork, onNext }: { section: PracticeSection; block: PracticeBlock; index: number; afterWork: boolean; onNext: (id: string) => void }) {
  switch (block.kind) {
    case 'note':
      return <NoteBlock block={block} afterWork={afterWork} anchor={noteAnchor(section.id, index)} />
    case 'tables':
      return <TablesBlock block={block} />
    case 'example':
      return <ExampleBlock block={block} />
    case 'task':
      return block.choice ? <ChoiceTask section={section} block={block} onNext={onNext} /> : <TaskBlock section={section} block={block} onNext={onNext} />
  }
}

/** From section 3 on: two tasks of earlier sections to answer first, because retrieving beats rereading. */
const WARM_FROM = 3

function WarmUp({ section, onNext }: { section: PracticeSection; onNext: (id: string) => void }) {
  const book = useBook()
  const useProgress = book.useProgress
  const folded = useProgress((p) => p.warmFolded.includes(section.id))
  const day = dayOf(new Date())
  // Picked once a day and kept: solving a task changes what would be picked, and the cell must not move under the learner.
  const [ids] = useState(() => {
    const p = useProgress.getState()
    const kept = p.warm[section.id]
    const sections = book.sections.map((s) => ({ id: s.id, n: s.n, taskIds: tasksOf(s).map((t) => t.id) }))
    return kept && kept.day === day ? kept.ids : pickWarmUp(sections, section.id, p, day)
  })
  useEffect(() => {
    const kept = useProgress.getState().warm[section.id]
    if (!kept || kept.day !== day) useProgress.setState((p) => ({ warm: { ...p.warm, [section.id]: { day, ids } } }))
    // once, with the picks of this visit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const cells = ids.flatMap((id) => {
    const home = book.sections.find((s) => tasksOf(s).some((t) => t.id === id))
    const task = home && tasksOf(home).find((t) => t.id === id)
    return home && task ? [{ home, task }] : []
  })
  if (!cells.length) return null
  return (
    <div className="warmup" data-testid="warm-up">
      <button className="warmup-head" aria-expanded={!folded} onClick={() => useProgress.setState((p) => ({ warmFolded: toggled(p.warmFolded, section.id) }))}>
        {folded ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
        Warm-up: {cells.length} task{cells.length === 1 ? '' : 's'} from earlier sections
        <small>{folded ? 'folded' : 'before the new section'}</small>
      </button>
      {!folded && cells.map(({ home, task }) => <TaskBlock key={task.id} section={home} block={task} onNext={onNext} warm />)}
    </div>
  )
}

/** What a section needs to show one task per screen. */
interface StepView extends StepNav {
  /** a new object each time the learner is brought to a note: in a narrow window its card is opened for it */
  reveal: object | null
  onUnsolved: () => void
  onAll: () => void
}

/** What a task says about its tables: the words of its question, its answer and its starting query. */
const taskText = (b?: PracticeBlock) => (b && b.kind === 'task' ? [b.question, b.solution, b.start, b.then].filter(Boolean).join('\n') : '')

/**
 * One by one: the tables under the topic's card, folded to one line until asked for (the Tables button above does the same).
 * The ones the task mentions come first and are open; the rest wait under "Other tables".
 */
function TablesPane({ tables: { block, open, toggle }, text }: { tables: { block: PracticeTables; open: boolean; toggle: () => void }; text: string }) {
  const mine = block.tables.filter((t) => new RegExp(`\\b${t.name.replace(/[^\w]/g, '\\$&')}\\b`, 'i').test(text))
  const rest = mine.length ? block.tables.filter((t) => !mine.includes(t)) : []
  const list = (ts: BookTable[]) => (
    <ul className="m-0 p-0 list-none rounded-lg overflow-hidden" style={{ border: '1px solid var(--line)' }}>
      {ts.map((t, i) => (
        <TableItem key={t.name} table={t} first={i === 0} />
      ))}
    </ul>
  )
  // opened from the header's Tables button, under a long note: brought into sight
  // Not on the first render: a pane that is open from the start must not drag a learner who is reading further up the column down to it
  // (seen on WebKit, where the engine takes seconds to start and the pane is made again when it is ready).
  const pane = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (open) pane.current?.scrollIntoView({ block: 'nearest' })
  }, [open])
  return (
    <div ref={pane} className="ps-tables" data-open={open || undefined} data-testid="tables-pane">
      <button type="button" className="ps-tables-head" aria-expanded={open} onClick={toggle}>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />} <Table2 size={14} /> Tables ({block.tables.length})
      </button>
      {open && (
        <div className="ps-tables-body">
          {list(mine.length ? mine : block.tables)}
          {rest.length > 0 && (
            <details>
              <summary>Other tables ({rest.length})</summary>
              {list(rest)}
            </details>
          )}
          {block.keys && (
            <div className="table-keys">
              <strong>Keys with another name</strong>
              <ul>
                {block.keys.map((k) => (
                  <li key={k} className="mono">
                    {k}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function SectionView({ section, onNext, chosen, step, tables, onStart, head, finish, header, hosted = false }: { /** the Data Mining topic page: its own card stays on the left, so only the header and the task are drawn, as cells of the page's grid */ hosted?: boolean; /** one task per screen: this in place of the whole step header (the Data Mining topic page builds its own, over several kinds of task) */ header?: ReactNode; /** one task per screen: more for the step header (the Data Mining page's tabs) */ head?: ReactNode; /** one task per screen: what the end card calls the group of tasks, and more under it (the Data Mining class page) */ finish?: { unit: string; after: ReactNode }; section: PracticeSection; onNext: (id: string) => void; /** set while this is the one topic shown; a new object each time the learner is brought here */ chosen: object | null; /** one task per screen */ step?: StepView; /** one task per screen: the tables, in the topic's column */ tables?: { block: PracticeTables; open: boolean; toggle: () => void }; /** All topics: opens this section in the chosen view */ onStart?: () => void }) {
  const book = useBook()
  const sheet = sheetOfBook(book.kind)
  const freeSheet = sheet ? () => void openSheet(sheet) : undefined
  const useProgress = book.useProgress
  const known = useProgress((p) => p.known.includes(section.id))
  const [opened, setOpened] = useState(chosen !== null)
  // Asked for by name (the list, a link): shown unfolded, even when marked as known.
  useEffect(() => {
    if (chosen) setOpened(true)
  }, [chosen])
  const tasks = tasksOf(section)
  const open = !!step || !known || opened
  // the exam page walks the class tasks first (Basic, Core), then the at-home ones (Exam+): src/core/classHome.ts
  const place = useMemo(() => (book.kind === 'exam' ? classHomeOrder(tasksOf(section).map((t) => t.level)) : null), [book.kind, section])
  const steps = useMemo(() => {
    const all = stepsOf(section.blocks)
    return place ? place.order.map((i) => all[i]) : all
  }, [section, place])
  const walked = place ? place.order.map((i) => tasks[i]) : tasks
  const testId = book.kind === 'exam' ? testSectionOf(section.id) : null
  const solvedIds = useProgress((p) => p.solved)
  const solved = solvedIn(tasks.map((t) => t.id), solvedIds)
  const current = step ? steps[step.index] : undefined
  const [split, setSplit] = useStepSplit()
  const grid = useRef<HTMLElement>(null)
  // a narrow window: the topic's card is behind "Show example"
  const [exampleOpen, setExampleOpen] = useState(false)
  useEffect(() => {
    if (step?.reveal) setExampleOpen(true)
  }, [step?.reveal])
  // in a narrow window the topic's card, with the tables in it, is behind "Show example": opening the tables brings it
  useEffect(() => {
    if (tables?.open) setExampleOpen(true)
  }, [tables?.open])
  /** the blocks as they come: a task alone, the notes and examples between two tasks together (one card, one by one) */
  const chunks = useMemo(
    () =>
      section.blocks.reduce<{ task: boolean; items: number[] }[]>((all, b, i) => {
        const last = all[all.length - 1]
        if (b.kind !== 'task' && last && !last.task) last.items.push(i)
        else all.push({ task: b.kind === 'task', items: [i] })
        return all
      }, []),
    [section],
  )
  const coverage = section.coverage && <CoverageButton coverage={section.coverage} />
  // Go deeper (exam page only): the long theory of the section, in the topic's card (one by one) or at the top of the section (list)
  // Only in the one topic shown: every section is in the page (the others hidden), and an unseen block must not count as seen.
  const deep = book.kind === 'exam' && (step || chosen) ? deepTheoryOf(section.id) : undefined
  const taskLabel = (id: string) => {
    const home = book.sections.find((s) => tasksOf(s).some((t) => t.id === id))
    const task = home && tasksOf(home).find((t) => t.id === id)
    return home && task ? `${taskNumber(home, task)} ${task.title}` : null
  }
  const theoryHidden = useTheoryHidden()
  const folded = !!step && book.kind === 'exam' && theoryHidden
  const [needOpen, setNeedOpen] = useState(false)
  useEffect(() => setNeedOpen(false), [current?.task])
  useEffect(() => {
    if (folded) useDeeper.getState().setOpen(section.id, false)
  }, [folded, section.id])
  const lessonSteps = useMemo(() => steps.map((s) => ({ section, ...s })), [steps, section])
  const needCard = folded && step ? classTheory(lessonSteps, step.index) : []
  const needNodes = needCard.map(({ section: s, index: i }) => {
    const b = s.blocks[i]
    const prev = s.blocks[i - 1]
    const after = s.blocks[i + 1]
    const has = (j: number) => needCard.some((c) => c.section === s && c.index === j)
    if (b.kind === 'example' && prev?.kind === 'note' && prev.topic && has(i - 1)) return null
    if (b.kind === 'note' && b.topic && after?.kind === 'example' && has(i + 1))
      return (
        <NoteBlock key={`${s.id}-${i}`} block={b} afterWork={false} anchor={noteAnchor(s.id, i)}>
          <ExampleBlock block={after} marks={newTermsOf(b.text).map((t) => t.needle)} />
        </NoteBlock>
      )
    return <Block key={`${s.id}-${i}`} section={s} block={b} index={i} afterWork={false} onNext={onNext} />
  })
  const deepNode = deep && <GoDeeper section={deep} taskLabel={taskLabel} onTask={onNext} example={(ex) => <ExampleBlock block={ex} />} />
  // "Read why" in a narrow window: the topic's card is behind "Show example", so the request opens it
  const deepFocus = useDeeper((s) => s.focus)
  useEffect(() => {
    if (deepFocus?.sectionId === section.id) setExampleOpen(true)
  }, [deepFocus, section.id])
  /** one task per screen: Next in a task's own result goes one step on, not to the first unsolved task of the page */
  const onward = step ? () => step.forward() : onNext
  // "Why this topic" (exam page): one card per section. One task per screen: above the first task. The list: under the heading, once
  // (the first part of a long section; the parts share the card).
  // The whole section (every part of a long one): its time and count, its Inside links, and the tasks "I know this" skips over.
  const sectionKey = section.parent ?? section.id
  const wholeTasks = useMemo(() => (book.kind === 'exam' ? book.sections.filter((s) => (s.parent ?? s.id) === sectionKey).flatMap((s) => tasksOf(s)) : []), [book, sectionKey])
  const why =
    book.kind === 'exam' && section.why ? (
      <WhyCard
        why={section.why}
        storeKey={whyKey(section)}
        meta={whyEstimateText(wholeTasks.map((t) => t.level))}
        links={insideTargets(section.why.inside, SUBSECTION_DEFS[sectionKey])}
        onJump={onNext}
        quick={{ sectionId: sectionKey, tasks: wholeTasks }}
      />
    ) : null
  const whyShown = !!why && (step ? step.index === 0 : open && (!section.parent || section.sub === 1))
  const lead = section.lead ? (
    <p className="m-0 px-3 py-2 rounded-md" style={{ background: 'var(--accent-soft)', fontWeight: 600 }} data-testid="section-lead">
      {section.lead}
    </p>
  ) : null
  return (
    <>
    {step && whyShown && <div className="why-slot-above">{why}</div>}
    {step && lead && <div className="shrink-0 mb-2">{lead}</div>}
    <section ref={grid} id={`section-${section.id}`} data-section={section.id} className={hosted ? 'ps-grid ps-hosted' : step ? 'ps-grid' : 'space-y-4'} data-fold={folded ? 'on' : undefined} style={step ? ({ scrollMarginTop: 64, '--ps-split': split } as CSSProperties) : { scrollMarginTop: 64 }}>
      {step && !hosted && <SplitHandle grid={grid} split={split} onSplit={setSplit} />}
      {folded && (
        <button type="button" className="ps-rail" onClick={() => setTheoryHidden(false)} aria-label="Show theory" title="Show the theory column" data-testid="theory-rail">
          <PanelLeftOpen size={15} /> <span className="ps-rail-h">Show theory</span>
          <span className="ps-rail-v">Theory</span>
        </button>
      )}
      {step && header !== undefined ? header : step ? (
        <StepHeader
          title={section.title}
          index={step.index}
          tasks={walked}
          solved={walked.map((t) => solvedIds.includes(t.id))}
          numbers={place?.order.map((i) => i + 1)}
          groups={
            place
              ? {
                  inClass: place.inClass,
                  onTest: testId && lastPartOf(testId) === section.id ? () => openSectionTest(testId) : undefined,
                  onDeeper: deep ? () => useDeeper.getState().request(section.id, 0) : undefined,
                }
              : undefined
          }
          types={book.kind === 'exam'}
          onTask={step.to} nav={step} tip={section.bonus ? null : lockInTip(tasks.map((t) => t.id), solvedIds, known)}>
          {head}
          {book.kind === 'exam' && (
            <button type="button" className="btn hd-theory" aria-pressed={theoryHidden} onClick={() => setTheoryHidden(!theoryHidden)} data-testid="hide-theory" title={theoryHidden ? 'Show the theory column' : 'Hide the theory column: the task gets the full width'}>
              {theoryHidden ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />} {theoryHidden ? 'Show theory' : 'Hide theory'}
            </button>
          )}
          {coverage}
        </StepHeader>
      ) : (
      <div className="flex items-center gap-2 flex-wrap pb-2" style={{ borderBottom: '1px solid var(--line)' }}>
        <h2 className="m-0 flex-1 min-w-[12rem] text-lg font-semibold">
          {known && (
            <button className="mr-1 align-middle" onClick={() => setOpened(!opened)} aria-expanded={open} aria-label={open ? 'Fold this section' : 'Show this section'}>
              {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          )}
          <span style={{ color: 'var(--muted)' }}>{sectionLabel(section)}</span> {section.title}
        </h2>
        {coverage}
        {onStart && tasks.length > 0 && (
          <button className="btn btn-primary" onClick={onStart} data-testid="section-start">
            {solved > 0 ? 'Continue' : 'Start'} <ArrowRight size={14} />
          </button>
        )}
        {tasks.length > 0 && !known && !section.bonus && (
          <button className="btn btn-ghost" onClick={() => onNext(tasks[tasks.length - 1].id)} title="Jump to this section's hardest task. Solve it to skip the rest.">
            <Target size={14} /> Test me
          </button>
        )}
        {tasks.length > 0 && !section.bonus && (
          <button
            className="btn btn-ghost"
            aria-pressed={known}
            onClick={() => {
              useProgress.setState((p) => ({ known: toggled(p.known, section.id) }))
              setOpened(false)
            }}
            title={known ? 'Back to not known' : 'Fold this section: you remember it. It is not counted as solved.'}
          >
            {known ? <CheckCircle2 size={14} /> : <Check size={14} />} {known ? 'Known' : 'I know this'}
          </button>
        )}
      </div>
      )}
      {!step && lead}
      {!step && whyShown && why}
      {!step && open && deepNode}
      {open && tasks.length > 0 && section.n >= WARM_FROM && book.warmUp !== false && (
        <div hidden={!!step}>
          <WarmUp section={section} onNext={onNext} />
        </div>
      )}
      {current && !folded && !hosted && current.theory.length > 0 && <ExampleButton open={exampleOpen} noun={book.cardName} onToggle={() => setExampleOpen(!exampleOpen)} />}
      {open &&
        chunks.map((chunk) => {
          const blocks = chunk.items.map((i) => {
            const b = section.blocks[i]
            const prev = section.blocks[i - 1]
            // the example of a "New:" note is the walk-through of that note: it sits inside the callout, not after it
            if (b.kind === 'example' && prev?.kind === 'note' && prev.topic) return null
            const after = section.blocks[i + 1]
            const afterWork = !step && i > 0 && prev.kind === 'task'
            if (b.kind === 'note' && b.topic && after?.kind === 'example') {
              return (
                <NoteBlock key={i} block={b} afterWork={afterWork} anchor={noteAnchor(section.id, i)}>
                  <ExampleBlock block={after} marks={newTermsOf(b.text).map((t) => t.needle)} />
                </NoteBlock>
              )
            }
            return <Block key={i} section={section} block={b} index={i} afterWork={afterWork} onNext={onward} />
          })
          const first = chunk.items[0]
          // One by one: hidden, not removed, so that a result or an answer is still there after Prev, Next, or the other view.
          if (chunk.task)
            return (
              <div key={first} className={step ? 'ps-task' : undefined} hidden={!!step && first !== current?.task}>
                <OneByOne.Provider value={!!step}>{blocks}</OneByOne.Provider>
                {folded && first === current?.task && (
                  <div className="ps-under" data-testid="under-task">
                    {needNodes.length > 0 && (
                      <>
                        <button type="button" className="btn ps-need" aria-expanded={needOpen} onClick={() => setNeedOpen(!needOpen)} data-testid="need-theory">
                          <BookOpen size={15} /> {needOpen ? 'Hide the theory' : 'Need the theory?'}
                        </button>
                        {needOpen && (
                          <div className="ps-card" data-testid="need-theory-card">
                            <h3 className="ps-card-title">{section.title}</h3>
                            {needNodes}
                          </div>
                        )}
                      </>
                    )}
                    {tables && <TablesPane tables={tables} text={taskText(section.blocks[current.task])} />}
                  </div>
                )}
              </div>
            )
          if (hosted) return null
          const here = !!current && chunk.items.includes(current.theory[0])
          return (
            <div key={first} className={step ? 'ps-card' : 'space-y-4'} hidden={!!step && !here} data-open={(step && exampleOpen) || undefined} data-testid={step && here ? 'topic-card' : undefined}>
              {step && <h3 className="ps-card-title">{section.title}</h3>}
              {step && here && deepNode}
              {blocks}
              {step && here && tables && <TablesPane tables={tables} text={taskText(current && section.blocks[current.task])} />}
            </div>
          )
        })}
      {step && tables && current && current.theory.length === 0 && (
        <div className="ps-card" data-open={exampleOpen || undefined}>
          {deepNode}
          <TablesPane tables={tables} text={taskText(section.blocks[current.task])} />
        </div>
      )}
      {book.kind === 'exam' && (step ? step.index >= steps.length : open && !!chosen) && testSectionOf(section.id) && lastPartOf(testSectionOf(section.id)!) === section.id && <SectionTestCard sectionId={testSectionOf(section.id)!} />}
      {step && step.index >= steps.length && (finish ? (
        // the end card and what follows it share the one place the grid gives an end card
        <div className="ps-finish space-y-3">
          <FinishCard unit={finish.unit} solved={solved} total={steps.length} nextSection={step.nextSection} onUnsolved={step.onUnsolved} onAll={step.onAll} freeSheet={freeSheet} />
          {finish.after}
        </div>
      ) : (
        <FinishCard solved={solved} total={steps.length} nextSection={step.nextSection} onUnsolved={step.onUnsolved} onAll={step.onAll} freeSheet={freeSheet} />
      ))}
    </section>
    </>
  )
}

const openTheory = () => {
  location.hash = dbmsShortHash()
}

/** The DBMS mock exam, over the practice page. */
function openMockExam() {
  useLab.setState({ practiceBook: null, pipeline: null, build: null })
  location.hash = '#mock=dbms'
}

/** The task each section was left on, for this visit: coming back (from another topic, or from the workbench) opens it. */
const leftAt = new Map<string, string>()

// "Test this section" inside the page: the section test is the mock exam page's exam, shown here without its frame (src/ui/MockExam.tsx, `embed`)
const MockExam = lazy(() => import('./MockExam'))

interface View extends PracticeView {
  anchor?: string
  moved?: boolean
  /** one task per screen: the card after the section's last task */
  done?: boolean
}

// "Theory in short" of the exam page: a page of its own, loaded when the address asks for it
const DbmsTheory = lazy(() => import('./DbmsTheory'))

const useHash = () =>
  useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l)
      return () => window.removeEventListener('hashchange', l)
    },
    () => location.hash,
  )

export function PracticeBookPage() {
  const kind = useLab((s) => s.practiceBook)
  const inClass = useLab((s) => s.examClass)
  const short = dbmsShortFromHash(useHash())
  // the Practice menu's Continue row: the book, and below (in Page) the section
  useEffect(() => {
    if (kind === 'powerbi') writeLastPractice('powerbi', null)
  }, [kind])
  if (!kind) return null
  if (kind === 'powerbi') return <PowerBiPracticePage />
  // class mode: the lesson's tasks only (lab.quaera.app/class)
  if (kind === 'exam' && inClass) return <ClassPage base={EXAM_ENGINE} />
  if (kind === 'exam' && short)
    return (
      <Suspense fallback={<div className="mk-root" data-testid="theory-loading"><p className="mk-wrap">Loading the theory…</p></div>}>
        <DbmsTheory route={short} />
      </Suspense>
    )
  return (
    <BookContext.Provider value={ENGINES[kind]}>
      <IndexContext.Provider value={ENGINES[kind].index}>
        <Page key={kind} />
      </IndexContext.Provider>
    </BookContext.Provider>
  )
}

const SQL_BOOKS = [
  { kind: 'sql', title: SQL_ENGINE.title, who: SQL_ENGINE.subtitle },
  { kind: 'exam', title: EXAM_ENGINE.title, who: EXAM_ENGINE.subtitle },
] as const

/** Two SQL books, one switch: where the learner is shows pressed. Every entry and link opens its own book; nothing is remembered. */
function SqlSwitch({ current }: { current: 'sql' | 'exam' }) {
  return (
    <div role="group" aria-label="Which SQL practice" className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-4 pt-3" data-testid="sql-switch">
      {SQL_BOOKS.map((b) => {
        const on = b.kind === current
        return (
          <button
            key={b.kind}
            type="button"
            className="text-left rounded-lg px-3 py-2"
            aria-pressed={on}
            style={{ border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`, background: on ? 'var(--accent-soft)' : 'transparent', color: 'var(--text)' }}
            onClick={() => chooseSqlPractice(b.kind)}
          >
            <span className="block font-semibold">{b.title}</span>
            {/* the book on screen says this under the page's title */}
            {!on && (
              <span className="block" style={{ color: 'var(--muted)', fontSize: 12 }}>
                {b.who}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function Page() {
  const book = useBook()
  const { sections: SECTIONS, tasks: SECTION_TASKS, useProgress } = book
  const progress = useProgress()
  const counts = practiceCounts(SECTION_TASKS, progress)
  const next = nextTask(SECTION_TASKS, progress)
  const sectionsDone = practiceSections(SECTION_TASKS, progress)
  const main = useRef<HTMLDivElement>(null)
  // The sticky header is two rows at the bigger text: a task or note scrolled to must stop under it, not behind it.
  const head = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = head.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const fit = () => main.current && (main.current.style.scrollPaddingTop = `${Math.max(0, el.offsetHeight - 60)}px`)
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  // One topic or all of them, from the address (`&at=joins`, `&task=<id>`). `moved`: the learner was brought here, so scroll.
  const [first] = useState(() => practiceView(location.hash, SECTION_TASKS, book.whole))
  // One task per screen, or the section as a list. An address with `&section=` asks for the first, whatever was chosen before.
  const [mode, setMode] = useState<PracticeMode>(() => (first.step ? 'step' : readMode(book.kind)))
  const modeNow = useRef(mode)
  modeNow.current = mode
  const idsOf = (id: string | null) => SECTION_TASKS.find((s) => s.id === id)?.taskIds ?? []
  /** The order the tasks are walked in (the exam page: in class, then at home). Addresses keep the section's own numbers. */
  const walkOf = (id: string | null) => {
    const section = book.kind === 'exam' ? SECTIONS.find((s) => s.id === id) : undefined
    return section ? classHomeIds(tasksOf(section)) : idsOf(id)
  }
  /** One task per screen needs to know which: the one asked for, the one with the note asked for, or where the section opens. */
  const resolve = (v: View, m: PracticeMode): View => {
    const ids = idsOf(v.topic)
    if (m !== 'step' || !ids.length || v.task || v.done) return v
    const section = SECTIONS.find((s) => s.id === v.topic)!
    const noted = v.anchor ? stepsOf(section.blocks).findIndex((s) => s.theory.some((i) => v.anchor === noteAnchor(section.id, i) || v.anchor === exampleAnchor((section.blocks[i] as PracticeExampleCell).id))) : -1
    return { ...v, task: ids[noted] ?? startTask(walkOf(v.topic), useProgress.getState().solved, leftAt.get(`${book.kind}:${v.topic}`)) }
  }
  const [view, setView] = useState<View>(() => resolve(first, mode))
  const topic = view.topic
  // A section's test open inside the page (`&test=1`): it takes the place of the theory and the tasks, the rail stays. The ref is what
  // the address-making code reads (those functions live in effects that run once).
  const [testing, setTestingState] = useState<InlineTest | null>(() => (book.kind === 'exam' ? inlineTestFromHash(location.hash) : null))
  const testNow = useRef<InlineTest | null>(testing)
  const setTest = (t: InlineTest | null) => {
    testNow.current = t
    setTestingState(t)
  }
  // the Practice menu's Continue row: this book, and the section the learner is in
  // The section touched last, kept before the line below overwrites it with null on All topics; the big Continue button reads it.
  const touchedLast = useRef<string | null | undefined>(undefined)
  if (touchedLast.current === undefined) {
    const last = readLastPractice()
    touchedLast.current = last && last.kind === book.kind ? last.at : null
  }
  if (topic) touchedLast.current = topic
  useEffect(() => writeLastPractice(book.kind, topic), [book.kind, topic])
  const topicIds = walkOf(topic)
  const stepping = mode === 'step' && topicIds.length > 0
  const stepIndex = view.done ? topicIds.length : Math.max(0, topicIds.indexOf(view.task ?? ''))
  const [tablesOpen, setTablesOpen] = useState(false)
  // All topics: the percentage beside each section in the list (not kept between visits)
  const [coverageOn, setCoverageOn] = useState(false)
  const hasCoverage = SECTIONS.some((s) => s.coverage)
  // Once, on the first visit to the exam page: what the Tables button gives. In the header's own row, so it covers nothing.
  const [tablesHint, setTablesHint] = useState(() => book.kind === 'exam' && !hintSeen('exam-tables'))
  useEffect(() => {
    if (tablesHint) markHintSeen('exam-tables')
  }, [tablesHint])
  // after Start over the cells are made again, from the cleared progress
  const [epoch, setEpoch] = useState(0)
  const tablesBlock = useMemo(() => SECTIONS.flatMap((s) => s.blocks).find((b): b is PracticeTables => b.kind === 'tables'), [SECTIONS])
  const sectionWith = (id: string) => SECTIONS.find((s) => tasksOf(s).some((t) => t.id === id))?.id ?? null
  const shown = useMemo(() => SECTIONS.filter((s) => !progress.hideKnown || !progress.known.includes(s.id) || s.id === topic), [SECTIONS, progress.hideKnown, progress.known, topic])

  // Python takes a few seconds to start: have it ready before the first Run.
  useEffect(() => {
    if (book.kind === 'python') startPython()
  }, [book.kind])

  /** Shows one topic, or all (null), as a new history entry, so Back returns to what was shown before. */
  const addressOf = (v: View, m: PracticeMode) => {
    const t = testNow.current
    const base = hashWithoutTest(location.hash)
    // a test has its own address: the section's last part and `test=1`, whatever was on screen under it
    if (t) return `${hashWithView(base, { topic: v.topic ?? lastPartOf(t.section), task: null }, book.kind)}&test=1&seed=${t.seed}${t.retry ? '&retry=1' : ''}`
    const ids = idsOf(v.topic)
    if (m === 'step' && ids.length) return hashWithStep(base, v.topic!, v.done ? ids.length : Math.max(0, ids.indexOf(v.task ?? '')) + 1, book.kind)
    return hashWithView(base, v, book.kind)
  }
  const go = (to: { topic: string | null; task?: string; anchor?: string; done?: boolean }) => {
    if (testNow.current) setTest(null) // a section, a task or a link from the rail leaves the test (its answers are kept for a way back)
    const next = resolve({ topic: to.topic, task: to.task ?? null, anchor: to.anchor, done: to.done, moved: true }, mode)
    const url = location.pathname + location.search + addressOf(next, mode)
    // the same topic again (a double click, Prev and Next) adds nothing to the history
    if (to.topic === topic) history.replaceState(null, '', url)
    else history.pushState(null, '', url)
    setView(next)
  }
  /** To another topic by the list or the arrows. Never held back: the tip in the section's header only says how much to solve. */
  const goTopic = (id: string | null) => go({ topic: id })
  /** The phone's section list has the section tests too (`test:<section>`): picking one opens it. */
  const pickTopic = (value: string) => (value.startsWith('test:') ? openSectionTest(value.slice(5)) : goTopic(value || null))
  const testOption = (sectionId: string, n: number) =>
    book.kind === 'exam' && testSectionOf(sectionId) === sectionId ? <option value={`test:${sectionId}`}>{n} Test this section</option> : null
  const switchMode = (m: PracticeMode) => {
    if (testNow.current) setTest(null)
    saveMode(book.kind, m)
    setMode(m)
    // One by one has nothing to show on All topics or on a topic without tasks (the first chapters are reading): go to the first section
    // that has tasks not yet solved, rather than leaving a button that seems to do nothing.
    // On All topics the switch only sets how a section opens: the big Continue button is what goes there.
    if (m === 'step' && topic !== null && !idsOf(topic).length) {
      const solvedNow = useProgress.getState().solved
      const target = SECTION_TASKS.find((s) => !s.bonus && s.taskIds.some((id) => !solvedNow.includes(id))) ?? SECTION_TASKS.find((s) => s.taskIds.length)
      if (target) {
        const next = resolve({ topic: target.id, task: null, moved: true }, m)
        history.pushState(null, '', location.pathname + location.search + addressOf(next, m))
        setView(next)
        return
      }
    }
    setView((v) => resolve({ ...v, anchor: undefined, done: false, moved: true }, m))
  }
  // All topics: one big button to where the learner left off
  const continueGo = useMemo(() => {
    const t = continueTarget(SECTION_TASKS.map((s) => ({ ...s, taskIds: walkOf(s.id) })), progress.solved, touchedLast.current)
    if (!t) return null
    const home = SECTIONS.find((x) => x.id === t.sectionId)
    const n = home ? sectionLabel(home) : ''
    const label = t.kind === 'review' ? 'All solved, review' : t.kind === 'start' ? `Start: section ${n}` : `Continue: section ${n}, task ${idsOf(t.sectionId).indexOf(t.taskId) + 1}`
    return { ...t, label }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SECTION_TASKS, SECTIONS, progress.solved, topic])
  const toStep = (i: number) => go(i >= topicIds.length ? { topic, done: true } : { topic, task: topicIds[Math.max(0, i)] })
  const toTask = (id: string) => {
    const home = sectionWith(id)
    if (home && (stepping || (topic && home !== topic))) go({ topic: home, task: id })
    else document.getElementById(`task-${id}`)?.scrollIntoView()
  }
  /** "Where was it" and hint links: the note may be in a topic that is not shown. */
  const jump = (intro: TermIntro) => {
    if (stepping || (topic && intro.sectionId !== topic)) go({ topic: intro.sectionId, anchor: intro.anchor })
    else jumpTo(intro)
  }

  // The address says what is shown: an id the page does not have is dropped, a task's link gains its topic.
  useEffect(() => {
    if (practiceFromHash(location.hash)?.kind !== book.kind) return
    history.replaceState(null, '', location.pathname + location.search + addressOf(view, mode))
    if (stepping && view.task) leftAt.set(`${book.kind}:${view.topic}`, view.task)
  }, [view, mode])

  // `&deeper=<step>` opens the part at that "Go deeper" step (the test's "What to review" links). (`&test=1` is the section's test inside the page: `follow` below.)
  useEffect(() => {
    if (book.kind !== 'exam') return
    const act = () => {
      const step = deeperFromHash(location.hash)
      if (!step || practiceFromHash(location.hash)?.kind !== 'exam') return
      const part = practiceView(location.hash, SECTION_TASKS, book.whole).topic
      const at = part ? deepTheoryOf(part)?.steps.findIndex((x) => x.id === step) ?? -1 : -1
      if (part && at >= 0) {
        useDeeper.getState().request(part, at)
        // the address says where the step is now: `follow` below reads it next, and a step that moved must not send it back
        history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/&deeper=[^&]*/, '').replace(/([#&](?:at|section)=)[^&]*/, `$1${part}`))
      }
    }
    act()
    window.addEventListener('hashchange', act)
    return () => window.removeEventListener('hashchange', act)
  }, [])

  // Back, Forward, or a second link opened in the same tab.
  useEffect(() => {
    const follow = () => {
      if (practiceFromHash(location.hash)?.kind !== book.kind || dbmsShortFromHash(location.hash)) return
      const asked = practiceView(location.hash, SECTION_TASKS, book.whole)
      const m = asked.step ? 'step' : modeNow.current
      const next = resolve({ ...asked, moved: true }, m)
      setTest(book.kind === 'exam' ? inlineTestFromHash(location.hash) : null)
      setMode(m)
      // an old link to the task on screen changes nothing to see, but the address still takes this view's form
      history.replaceState(null, '', location.pathname + location.search + addressOf(next, m))
      setView((v) => (v.topic === next.topic && v.task === next.task ? v : next))
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  // Go to the linked task or note; without one, a new view starts at its top. Editors above the target are made as they
  // come near and change the page's height, so it is brought back a few times, until the learner scrolls, taps or types.
  useEffect(() => {
    // one task per screen starts at its top; only a note asked for is scrolled to
    const target = stepping ? view.anchor : view.task ? `task-${view.task}` : view.anchor
    if (!target) {
      if (view.moved && main.current) main.current.scrollTop = 0
      return
    }
    const bring = () => (document.getElementById(target) ?? document.getElementById(`section-${view.topic}`))?.scrollIntoView()
    let touched = false
    const touch = () => (touched = true)
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    for (const e of events) window.addEventListener(e, touch, { passive: true })
    const timers = [0, 150, 500, 1200].map((ms) => setTimeout(() => void (touched || bring()), ms))
    return () => {
      timers.forEach(clearTimeout)
      for (const e of events) window.removeEventListener(e, touch)
    }
  }, [view])

  // Back from the canvas ("Back to ... practice", or the browser's Back): the scroll position is put back. Editors above come near and change
  // the page's height, so it is set a few times, until the learner scrolls, taps or types.
  useEffect(() => {
    const r = useLab.getState().practiceReturn
    if (!r || r.kind !== book.kind) return
    clearPracticeReturn()
    let touched = false
    const touch = () => (touched = true)
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    for (const e of events) window.addEventListener(e, touch, { passive: true })
    const timers = [0, 100, 300, 700, 1300, 2200].map((ms) => setTimeout(() => void (touched || !main.current || (main.current.scrollTop = r.scroll)), ms))
    return () => {
      timers.forEach(clearTimeout)
      for (const e of events) window.removeEventListener(e, touch)
    }
  }, [])

  const statusOf = (s: PracticeSection) => {
    const ids = tasksOf(s).map((t) => t.id)
    return { known: progress.known.includes(s.id), done: ids.filter((t) => progress.solved.includes(t)).length, total: ids.length }
  }
  // The list: a section cut into parts (7.1, 7.2 …) is one row that folds and unfolds them; the part being read is always shown.
  const railGroups = useMemo(
    () =>
      SECTIONS.reduce<{ parent: { id: string; n: number; title: string } | null; items: PracticeSection[] }[]>((all, s) => {
        const last = all[all.length - 1]
        if (s.parent && last?.parent?.id === s.parent) last.items.push(s)
        else all.push({ parent: s.parent ? { id: s.parent, n: s.n, title: s.parentTitle ?? s.title } : null, items: [s] })
        return all
      }, []),
    [SECTIONS],
  )
  const [openParents, setOpenParents] = useState<string[]>(() => {
    const p = SECTIONS.find((s) => s.id === view.topic)?.parent
    return p ? [p] : []
  })
  const topicParent = SECTIONS.find((s) => s.id === topic)?.parent
  useEffect(() => {
    if (topicParent) setOpenParents((o) => (o.includes(topicParent) ? o : [...o, topicParent]))
  }, [topicParent])
  const toggleParent = (id: string, parts: PracticeSection[]) => {
    if (openParents.includes(id)) return setOpenParents(openParents.filter((x) => x !== id))
    setOpenParents([...openParents, id])
    // unfolding from outside goes to the first part with something left to solve
    if (!parts.some((x) => x.id === topic)) {
      const left = parts.find((x) => tasksOf(x).some((t) => !progress.solved.includes(t.id))) ?? parts[0]
      goTopic(left.id)
    }
  }

  // The menu is one for the whole page; a block says where and with what it opens.
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; items: MenuItem[] } | null>(null)
  const openMenu = (at: { x: number; y: number }, items: MenuItem[]) => setMenu({ at, items })
  const sectionItems = (s: PracticeSection, known: boolean): MenuItem[] => [
    ['Show only this topic', () => goTopic(s.id)],
    ...(tasksOf(s).length ? ([[known ? 'Back to not known' : 'Mark as known', () => useProgress.setState((p) => ({ known: toggled(p.known, s.id) }))]] as MenuItem[]) : []),
  ]
  const sectionMenu = (s: PracticeSection, known: boolean) => ({
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      openMenu({ x: e.clientX, y: e.clientY }, sectionItems(s, known))
    },
  })

  const total = counts.solved + counts.known + counts.left
  const inTopic = SECTION_TASKS.find((s) => s.id === topic)
  const inTopicSection = SECTIONS.find((s) => s.id === topic)
  // the course ends before the bonus block: no arrow or end card leads into it, the list does
  const around = topic ? topicNeighbours(shown.filter((s) => !s.bonus || s.id === topic).map((s) => s.id), topic) : null
  const prevTopic = SECTIONS.find((s) => s.id === around?.prev)
  const nextTopic = SECTIONS.find((s) => s.id === around?.next)

  // Alt+← and Alt+→ walk the tasks, from the editor too (plain arrows are the editor's). Taken before the browser's Back.
  const walk = useRef<(by: number) => void>(() => {})
  walk.current = (by) => {
    if (by < 0) return void (stepIndex > 0 && toStep(stepIndex - 1))
    if (topicIds.length === 1) return void (nextTopic && goTopic(nextTopic.id))
    if (stepIndex < topicIds.length) toStep(stepIndex + 1)
  }
  useEffect(() => {
    if (!stepping || testing) return // a test has its own Alt+arrows (its questions)
    const key = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      if (document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) walk.current(e.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [stepping, testing])

  /** Back from the test to the tasks: the entry the test pushed is undone by Back, so the history stays what it was; an address opened directly goes to the section. */
  const leaveTest = () => {
    if (history.state?.labTest) history.back()
    else go({ topic: view.topic ?? (testNow.current ? lastPartOf(testNow.current.section) : null) })
  }
  useEffect(() => {
    if (testing && main.current) main.current.scrollTop = 0
  }, [testing?.section, testing?.seed, testing?.retry]) // eslint-disable-line react-hooks/exhaustive-deps

  const stepView: StepView = {
    index: stepIndex,
    back: () => walk.current(-1),
    forward: () => walk.current(1),
    nextSection: nextTopic ? { title: nextTopic.title, go: () => goTopic(nextTopic.id) } : null,
    reveal: view.anchor ? view : null,
    to: toStep,
    onUnsolved: () => go({ topic, task: startTask(topicIds, useProgress.getState().solved) ?? undefined }),
    onAll: () => go({ topic: null }),
  }

  return (
    <MenuContext.Provider value={openMenu}>
    <JumpContext.Provider value={jump}>
    <div className="absolute inset-0 z-30 flex min-w-0" style={{ background: 'var(--bg)' }} data-testid="sql-practice">
      {/* 320: the Tables panel (md:w-80), when it is open beside the text */}
      {/* one by one has two columns of its own: the list starts narrower */}
      <PracticeNav reserved={tablesOpen && tablesBlock && !stepping ? 320 : 0} fallback={stepping ? 200 : undefined}>
        {book.kind === 'exam' && (
          <button type="button" className="btn w-full justify-start text-left shrink-0 mb-1" data-testid="rail-theory" onClick={openTheory}>
            <BookOpen size={14} className="shrink-0" />
            <span className="leading-tight">
              Theory in short<small className="block font-normal" style={{ fontSize: 11 }}>{DBMS_SHORT_CHAPTERS} chapters, {DBMS_SHORT_MINUTES} min</small>
            </span>
          </button>
        )}
        {book.kind === 'exam' && (
          // a way to the mock exam without going back to the Practice menu; on top, so it is never under the list
          <button
            type="button"
            className="btn btn-primary w-full justify-start text-left shrink-0 mb-1"
            data-testid="rail-mock"
            onClick={openMockExam}
          >
            <GraduationCap size={14} className="shrink-0" />
            <span className="leading-tight">
              Mock exam<small className="block font-normal" style={{ fontSize: 11 }}>10, 20 or 30 questions</small>
            </span>
          </button>
        )}
        <ul className="m-0 p-0 list-none flex-1">
          <li>
            <button
              className="w-full text-left flex items-baseline gap-1.5 px-2 py-1.5 rounded-md"
              style={topic === null ? { background: 'var(--accent-soft)', fontWeight: 600 } : undefined}
              aria-current={topic === null ? 'true' : undefined}
              onClick={() => go({ topic: null })}
              data-testid="all-topics"
            >
              <span className="w-5 shrink-0" />
              <span className="flex-1 min-w-0 break-words">All topics</span>
              <span className="shrink-0 tabular-nums" style={{ color: 'var(--muted)', fontSize: 12 }}>
                {counts.solved}/{total}
              </span>
            </button>
          </li>
          {railGroups.map((g) => {
            const row = (s: PracticeSection, part: boolean) => {
              const st = statusOf(s)
              return (
                <li key={s.id}>
                  {part && s.part && (
                    <div className="px-2 pt-3 pb-1 font-semibold" style={{ color: 'var(--muted)', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {s.part}
                    </div>
                  )}
                  <button
                    {...sectionMenu(s, st.known)}
                    className="w-full text-left flex items-baseline gap-1.5 px-2 py-1.5 rounded-md"
                    style={{ ...(s.id === topic ? { background: 'var(--accent-soft)', fontWeight: 600 } : { color: st.known ? 'var(--muted)' : undefined }), ...(s.parent ? { paddingLeft: 22 } : {}) }}
                    aria-current={s.id === topic ? 'true' : undefined}
                    onClick={() => goTopic(s.id)}
                    data-testid={s.parent ? 'rail-sub' : undefined}
                  >
                    <span className={`${s.parent ? 'w-7' : 'w-5'} shrink-0 tabular-nums`} style={{ color: 'var(--muted)' }}>
                      {sectionLabel(s)}
                    </span>
                    <span className="flex-1 min-w-0 break-words">{s.title}</span>
                    {coverageOn && !topic && s.coverage && !s.parent && (
                      <span className="shrink-0 ps-rail-pct" data-testid="rail-coverage" title="Share of this section's course topics that have a task">
                        {s.coverage.percent}%
                      </span>
                    )}
                    {st.total > 0 && (
                      <span className="shrink-0 tabular-nums" style={{ color: 'var(--muted)', fontSize: 12 }}>
                        {st.done === st.total ? <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} aria-label="All solved" /> : st.known ? 'known' : `${st.done}/${st.total}`}
                      </span>
                    )}
                  </button>
                </li>
              )
            }
            // "Test this section": the end-of-section test, a row under the section (or under its parts)
            const testRow = (sectionId: string) =>
              book.kind === 'exam' && testSectionOf(sectionId) === sectionId ? (
                <button type="button" className="w-full text-left flex items-baseline gap-1.5 px-2 py-1.5 rounded-md" style={{ paddingLeft: 22, color: 'var(--accent)', ...(testing?.section === sectionId ? { background: 'var(--accent-soft)', fontWeight: 600 } : {}) }} aria-current={testing?.section === sectionId ? 'true' : undefined} onClick={() => (testing?.section === sectionId ? undefined : openSectionTest(sectionId))} data-testid="rail-test" data-section={sectionId}>
                  <span className="w-7 shrink-0"><ClipboardCheck size={13} aria-hidden="true" /></span>
                  <span className="flex-1 min-w-0 break-words">Test this section</span>
                </button>
              ) : null
            if (!g.parent) return <Fragment key={g.items[0].id}>{row(g.items[0], true)}{testRow(g.items[0].id) && <li>{testRow(g.items[0].id)}</li>}</Fragment>
            // a section cut into parts: its row folds and unfolds them; its count is the parts' together
            const first = g.items[0]
            const sts = g.items.map(statusOf)
            const total = sts.reduce((n, x) => n + x.total, 0)
            const done = sts.reduce((n, x) => n + x.done, 0)
            const here = g.items.some((x) => x.id === topic)
            const open = openParents.includes(g.parent.id)
            const known = sts.every((x) => x.known)
            return (
              <li key={g.parent.id}>
                {first.part && (
                  <div className="px-2 pt-3 pb-1 font-semibold" style={{ color: 'var(--muted)', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {first.part}
                  </div>
                )}
                <button
                  className="w-full text-left flex items-baseline gap-1.5 px-2 py-1.5 rounded-md"
                  style={here && !open ? { background: 'var(--accent-soft)', fontWeight: 600 } : { fontWeight: here ? 600 : undefined, color: known ? 'var(--muted)' : undefined }}
                  aria-expanded={open}
                  onClick={() => toggleParent(g.parent!.id, g.items)}
                  data-testid="rail-parent"
                  data-parent={g.parent.id}
                >
                  <span className="w-5 shrink-0 tabular-nums inline-flex items-center" style={{ color: 'var(--muted)' }}>
                    {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                  </span>
                  <span className="shrink-0 tabular-nums" style={{ color: 'var(--muted)' }}>
                    {g.parent.n}
                  </span>
                  <span className="flex-1 min-w-0 break-words">{g.parent.title}</span>
                  {coverageOn && !topic && first.coverage && (
                    <span className="shrink-0 ps-rail-pct" data-testid="rail-coverage" title="Share of this section's course topics that have a task">
                      {first.coverage.percent}%
                    </span>
                  )}
                  {total > 0 && (
                    <span className="shrink-0 tabular-nums" style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {done === total ? <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} aria-label="All solved" /> : known ? 'known' : `${done}/${total}`}
                    </span>
                  )}
                </button>
                {open && <ul className="m-0 p-0 list-none">{g.items.map((x) => row(x, false))}{testRow(g.parent.id) && <li>{testRow(g.parent.id)}</li>}</ul>}
              </li>
            )
          })}
        </ul>
        <label className="flex items-center gap-2 px-2 py-2" style={{ fontSize: 12 }}>
          <input type="checkbox" checked={progress.hideKnown} onChange={(e) => useProgress.setState({ hideKnown: e.target.checked })} /> Hide known sections
        </label>
        <RecallSearch id="rail" up />
      </PracticeNav>
      <div ref={main} data-practice-scroll className={`work-centre relative flex-1 min-w-0 overflow-y-auto${stepping ? ' flex flex-col' : ''}`}>
        <header ref={head} className="practice-head sticky top-0 z-20 px-4 py-2 flex items-center gap-2 flex-wrap" style={{ background: 'var(--panel)', borderBottom: '1px solid var(--line)' }}>
          {inTopic ? (
            // a section: the same row in both views (the switch, the section, how much of it is solved), so the header never jumps
            <div className="flex items-center gap-x-3 gap-y-1 flex-wrap min-w-0" data-testid="section-head">
              <ViewSwitch mode={mode} onMode={switchMode} idle={!topicIds.length} />
              <span className="font-semibold min-w-0 break-words">
                <span style={{ color: 'var(--muted)' }}>{inTopicSection ? sectionLabel(inTopicSection) : ''}</span> {inTopicSection?.title}
              </span>
              {testing && <span className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', fontSize: 12.5 }} data-testid="head-test-tag">Test</span>}
              <span style={{ color: 'var(--muted)', fontSize: 12.5 }} data-testid="practice-counter" title={`All topics ${counts.solved} / ${total} solved · ${counts.known} known · ${counts.left} left`}>
                {inTopic.taskIds.length ? `${solvedIn(inTopic.taskIds, progress.solved)} / ${inTopic.taskIds.length} solved` : 'no tasks'}
              </span>
            </div>
          ) : (
            // All topics: the same row (the switch says how a section opens, the book, how much is solved), so the header is as tall as in a section
            <div className="flex items-center gap-x-3 gap-y-1 flex-wrap min-w-0" data-testid="section-head">
              <ViewSwitch mode={mode} onMode={switchMode} overview />
              <span style={{ color: 'var(--muted)', fontSize: 12.5 }} data-testid="practice-counter" title={`All topics ${counts.solved} / ${total} solved · ${counts.known} known · ${counts.left} left`}>
                {counts.solved} / {total} solved · {counts.known} known
              </span>
            </div>
          )}
          {/* one group: when the title leaves no room, the buttons move under it together */}
          <div className="relative flex items-center gap-2 flex-wrap ml-auto">
          {!topic && hasCoverage && (
            <CoverageOverview
              on={coverageOn}
              onToggle={() => setCoverageOn(!coverageOn)}
              lessons={book.kind === 'exam' ? COURSE_COVERAGE : null}
              sections={SECTIONS.flatMap((s) => (s.coverage && (s.sub ?? 1) === 1 ? [{ n: s.n, title: s.parentTitle ?? s.title, percent: s.coverage.percent }] : []))}
              rule={COVERAGE_RULE}
              docUrl={COVERAGE_DOC_URL}
            />
          )}
          {book.kind === 'exam' && (
            <button type="button" className="btn btn-primary" onClick={openMockExam} title="Mock exam: 10, 20 or 30 questions" data-testid="head-mock">
              <GraduationCap size={14} /> Mock exam
            </button>
          )}
          {book.kind === 'exam' && (
            <button type="button" className="btn" onClick={() => openVerifyKeys('dbms')} title="Check the answer key yourself, outside Lab" data-testid="head-verify">
              <ShieldCheck size={14} /> Verify the answer key
            </button>
          )}
          {book.kind === 'exam' && <RestoreButton header />}
          <StartOver
            sections={SECTION_TASKS}
            titles={SECTIONS}
            topic={topic}
            scroller={main}
            useProgress={useProgress}
            restore={book.kind === 'exam' ? restoreExam : undefined}
            onDone={() => setEpoch((n) => n + 1)}
          />
          {tablesBlock && (
            <button
              className="btn"
              style={tablesHint ? { boxShadow: '0 0 0 2px var(--accent)' } : undefined}
              aria-expanded={tablesOpen}
              onClick={() => {
                setTablesHint(false)
                setTablesOpen(!tablesOpen)
              }}
              title="Tables and their columns, without leaving your place"
              aria-label="Tables"
            >
              <Table2 size={14} /> <span className="hd-label">Tables</span>
            </button>
          )}
          {next && !stepping && (
            <button className="btn btn-primary" onClick={() => toTask(next)} aria-label="Continue" title="Continue with the next task">
              <span className="hd-label">Continue</span> <ArrowRight size={14} />
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => openPracticeBook(null)} aria-label="Close the practice" title="Back to the workbench">
            <X size={16} />
          </button>
          </div>
          {tablesHint && tablesBlock && !topic && (
            <div className="basis-full flex justify-end" role="note" data-testid="tables-hint">
              <span className="flex items-center gap-1.5 rounded-md pl-2.5 pr-1 py-0.5" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid var(--accent)', fontSize: 12.5 }}>
                <span>
                  <b>Tables ↑</b> stay open while you solve
                </span>
                <button className="p-1 shrink-0" onClick={() => setTablesHint(false)} aria-label="Close this hint">
                  <X size={13} />
                </button>
              </span>
            </div>
          )}
        </header>
        {/* one task per screen keeps to the task: the strip and the switch stay on the longer views */}
        {book.kind === 'exam' && !stepping && !testing && <CourseScriptStrip />}
        {(book.kind === 'sql' || book.kind === 'exam') && !stepping && !testing && <SqlSwitch current={book.kind} />}
        <div className="md:hidden px-4 pt-3">
          <select className="field w-full" aria-label="Go to section" value={testing ? `test:${testing.section}` : (topic ?? '')} onChange={(e) => (e.target.value === 'mock' ? openMockExam() : e.target.value === 'theory' ? openTheory() : pickTopic(e.target.value))}>
            <option value="">All topics</option>
            {book.kind === 'exam' && <option value="theory">Theory in short: {DBMS_SHORT_MINUTES} min</option>}
            {book.kind === 'exam' && <option value="mock">Mock exam: 10, 20 or 30 questions</option>}
            {railGroups.map((g) =>
              g.parent ? (
                <optgroup key={g.parent.id} label={`${g.parent.n} ${g.parent.title}`}>
                  {g.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {sectionLabel(s)} {s.title}
                    </option>
                  ))}
                  {testOption(g.parent.id, g.parent.n)}
                </optgroup>
              ) : (
                g.items.map((s) => (
                  <Fragment key={s.id}>
                    <option value={s.id}>
                      {sectionLabel(s)} {s.title}
                    </option>
                    {testOption(s.id, s.n)}
                  </Fragment>
                ))
              ),
            )}
          </select>
          {!stepping && <RecallSearch id="narrow" />}
        </div>
        {testing && (
          // the section's test in place of the theory and the tasks (those stay mounted under it, with what was run in them)
          <div className="max-w-5xl mx-auto px-4 py-4 w-full" data-testid="inline-test" data-section={testing.section}>
            <Suspense fallback={<p style={{ color: 'var(--muted)' }} data-testid="mock-loading">Loading the test…</p>}>
              <MockExam
                route={{ course: 'dbms', exam: sectionTestExamId(testing.section), seed: testing.seed, bank: null, retry: testing.retry }}
                embed={{ onLeave: leaveTest, hashOf: (r) => inlineTestHash(testing.section, r.seed, r.retry) }}
              />
            </Suspense>
          </div>
        )}
        <div className={stepping ? 'ps-fill max-w-7xl mx-auto px-3 py-2' : 'max-w-5xl mx-auto px-4 py-4 space-y-8'} style={testing ? { display: 'none' } : undefined}>
          {!topic && book.kind === 'exam' && (
            <a className="ps-theory" href={dbmsShortHash()} data-testid="top-theory">
              <BookOpen size={22} className="shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-0">
                <b className="block">Theory in short: the whole course in about {DBMS_SHORT_MINUTES} minutes</b>
                <span className="block" style={{ fontSize: 13 }}>{DBMS_SHORT_CHAPTERS} chapters with diagrams and tasks. Read this first, then look at the exam format.</span>
              </span>
              <ArrowRight size={18} className="shrink-0" aria-hidden="true" />
            </a>
          )}
          {!topic && continueGo && (
            <button type="button" className="btn btn-primary ps-continue" onClick={() => go({ topic: continueGo.sectionId, task: continueGo.taskId })} data-testid="continue-big">
              <span>{continueGo.label}</span> <ArrowRight size={18} className="shrink-0" />
            </button>
          )}
          {/* the two SQL books name themselves in the cards above; the title is not in the header, so that it stays one row like a section's */}
          {!topic && book.kind !== 'sql' && book.kind !== 'exam' && <h1 className="m-0 text-lg font-semibold">{book.title}</h1>}
          {!topic && book.subtitle && (
            <p className={`m-0 ${READABLE}`} style={{ fontSize: 14, marginBottom: 6 }} data-testid="practice-subtitle">
              {book.subtitle}
            </p>
          )}
          {!topic && book.kind === 'exam' && (
            <p className={`m-0 ${READABLE}`} style={{ fontSize: 13, marginTop: -4 }}>
              <a href="#sqlserver=check" onClick={(e) => { e.preventDefault(); openSqlServerCheck() }} style={{ color: 'var(--accent)' }} className="underline" data-testid="sqlserver-link">
                Checked against SQL Server 2025
              </a>
              <span style={{ color: 'var(--muted)' }}>: 410 scripts compared with a real server</span>
            </p>
          )}
          {!topic && (
            <p className={`m-0 ${READABLE}`} style={{ color: 'var(--muted)' }}>
              {book.intro}
            </p>
          )}
          {!topic && (book.kind === 'sql' || book.kind === 'exam') && (
            <div className={READABLE}>
              <TsqlSupportPanel where={book.kind === 'sql'} />
            </div>
          )}
          {sectionsDone.reached && practiceReturnUrl(book.kind) && (
            <div className="rounded-lg px-4 py-3 flex flex-wrap items-center gap-3" style={{ background: 'var(--panel)', border: '1px solid var(--accent)' }} data-testid="practice-count">
              <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
              <span className="flex-1 min-w-0">
                You've done {Math.round(sectionsDone.share * 100)}% of the {book.kind === 'sql' ? 'SQL' : 'Python'} practice without hints: count it in Quaera.
              </span>
              <a className="btn btn-primary" href={practiceReturnUrl(book.kind)!} target="_blank" rel="noopener" onClick={(e) => followQuaeraLink(e, practiceReturnUrl(book.kind)!)}>
                Count it in Quaera <ExternalLink size={14} />
              </a>
            </div>
          )}
          {shown.map((s) => (
            // The other topics are hidden, not removed: what was run in them is still there on the way back.
            <div key={`${s.id}-${epoch}`} className={stepping ? 'ps-section' : 'space-y-4'} hidden={topic !== null && s.id !== topic}>
              {s.part && !stepping && <div className="pt-2 text-xl font-semibold">{s.part}</div>}
              <SectionView
                section={s}
                onNext={toTask}
                chosen={topic === s.id ? view : null}
                step={stepping && topic === s.id ? stepView : undefined}
                onStart={topic === null ? () => go({ topic: s.id }) : undefined}
                tables={stepping && topic === s.id && tablesBlock ? { block: tablesBlock, open: tablesOpen, toggle: () => setTablesOpen(!tablesOpen) } : undefined}
              />
            </div>
          ))}
          {topic && !stepping && (
            <nav aria-label="Other topics" className="flex flex-wrap items-center gap-2 pt-3" style={{ borderTop: '1px solid var(--line)' }} data-testid="topic-pager">
              {prevTopic && (
                <button className="btn max-w-full" onClick={() => goTopic(prevTopic.id)} data-testid="prev-topic">
                  <ArrowLeft size={14} className="shrink-0" /> <span className="truncate">Previous: {prevTopic.title}</span>
                </button>
              )}
              <button className="btn btn-ghost" onClick={() => go({ topic: null })}>
                All topics
              </button>
              {nextTopic && (
                <button className="btn btn-primary max-w-full ml-auto" onClick={() => goTopic(nextTopic.id)} data-testid="next-topic">
                  <span className="truncate">Next: {nextTopic.title}</span> <ArrowRight size={14} className="shrink-0" />
                </button>
              )}
            </nav>
          )}
          {book.outro && !nextTopic && (!stepping || view.done) && (
            <p className={`m-0 ${READABLE}`} style={{ color: 'var(--muted)' }}>
              {book.outro}
            </p>
          )}
        </div>
      </div>
      {tablesOpen && tablesBlock && !stepping && (
        <aside aria-label="Tables and columns" className="side-right absolute inset-y-0 right-0 z-30 w-full max-w-sm md:static md:w-80 md:shrink-0 flex flex-col" style={{ background: 'var(--panel)', borderLeft: '1px solid var(--line)' }}>
          <div className="flex items-center gap-2 px-3 py-2" style={{ borderBottom: '1px solid var(--line)' }}>
            <span className="font-semibold flex-1">Tables and columns</span>
            <button className="btn btn-ghost" onClick={() => setTablesOpen(false)} aria-label="Close the tables">
              <X size={16} />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2">
            <TablesBlock block={tablesBlock} />
          </div>
        </aside>
      )}
      {menu && <Menu items={menu.items} at={menu.at} close={() => setMenu(null)} />}
    </div>
    </JumpContext.Provider>
    </MenuContext.Provider>
  )
}
