// The Code tab of the Data Mining course page (`#course=dm&topic=<id>&code=<chapter>&t=<n>`): the chapter's Python
// tasks on the practice page's own one-task-per-screen view (SectionView), with their own progress. Not on the exam.
// The files are src/data/dmCode/*.json (read by src/core/dmCode.ts); a chapter without tasks has no tab.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { python } from '@codemirror/lang-python'
import { BookContext, MenuContext, SectionView, progressStore, type BookEngine } from './PracticeBook'
import { IndexContext, JumpContext, jumpTo } from './PracticeRecall'
import { Menu, type MenuItem } from './Menu'
import { resultRows } from '../db/export'
import { addTab, restartPython, runDmPython, runProjectPython } from './store'
import { useProjectCode, useProjectProgress } from './dmProjectStore'
import { DM_CODE_LABEL, DM_COLUMNS, DM_TABLE, readCodeBook, type DmCodeBook } from '../core/dmCode'
import { PROJECT_FILES, tablesRead } from '../core/dmProject'
import { buildIndex, exampleAnchor, noteAnchor, type TermIntro } from '../core/practiceIndex'
import { startTask, stepsOf } from '../core/practiceSteps'
import { tasksOf, sectionTasks, type PracticeExampleCell, type PracticeSection } from '../data/practiceBook'
import './practiceSteps.css'

const FILES = import.meta.glob<{ default: unknown }>('../data/dmCode/*.json')

/** The chapters that have code tasks, null while the files load. `order`: the course's chapter ids. */
export function useDmCode(order: readonly string[]): DmCodeBook | null {
  const [book, setBook] = useState<DmCodeBook | null>(null)
  const key = order.join(',')
  useEffect(() => {
    if (!key) return
    let live = true
    const wanted = Object.entries(FILES)
      .sort(([a], [b]) => a.localeCompare(b))
    void Promise.all(wanted.map(async ([path, load]) => ({ name: path.split('/').pop()!, chapters: (await load()).default }))).then(
      (files) => {
        if (!live) return
        const read = readCodeBook(files, key.split(','))
        if (read.errors.length) console.warn(read.errors.join('\n'))
        setBook(read)
      },
      () => live && setBook({ sections: [], errors: [] }),
    )
    return () => {
      live = false
    }
  }, [key])
  return book
}

export const useCodeProgress = progressStore('stratalab.dm-code.v1')

/** The cell as a Python tab of the workbench has to write it: there the table is not a variable yet. */
function asPythonTab(code: string): string {
  const names = tablesRead(code)
  const read = names.length ? ['from pyodide.http import open_url', ...names.map((n) => `${n} = pd.read_csv(open_url("${new URL(PROJECT_FILES[n], document.baseURI).href}"))`)] : []
  return ['import numpy as np', 'import pandas as pd', ...read, '', code].join('\n')
}

function engineFor(sections: PracticeSection[], project: boolean): BookEngine {
  const run = project ? runProjectPython : runDmPython
  return {
    kind: 'python',
    title: project ? 'Data Mining: the whole project' : 'Data Mining in Python',
    cardName: 'theory card',
    sections,
    tasks: sectionTasks(sections),
    useProgress: project ? useProjectProgress : useCodeProgress,
    index: buildIndex('python', sections),
    language: () => python(),
    comment: '#',
    writeHint: 'Write your code here. The last line is your answer.',
    empty: 'There is no code to run yet.',
    intro: null,
    run: async (code) => {
      const r = await run(code)
      const error = r.result.outputs.some((o) => o.output_type === 'error')
      return { table: r.answer, more: false, notes: [], outputs: r.result.outputs, frames: Object.fromEntries(r.frames.map((f) => [f.at, f.table])), failed: error }
    },
    rows: async (code) => {
      const r = await run(code)
      const failed = r.result.outputs.find((o) => o.output_type === 'error')
      if (failed && failed.output_type === 'error') throw new Error(`${failed.ename}: ${failed.evalue}`)
      if (!r.answer) throw new Error('The cell gave no answer.')
      return resultRows(r.answer)
    },
    stop: () => restartPython(),
    openInLab: (code, title) => void addTab(asPythonTab(code), title, 'python'),
    openTitle: 'Open this code in a Python tab of the workbench',
    tableRef: (t) => t.name,
    peek: (t) => `${t.name}.head(100)`,
    columnRef: (t, c) => `${t.name}["${c}"]`,
    warmUp: false,
    noSkip: true,
    ...(project ? { onSolved: (id: string, code: string) => useProjectCode.getState().remember(id, code) } : {}),
  }
}

interface Props {
  sections: PracticeSection[]
  section: PracticeSection
  /** `&t=` of the address, 1-based; null: the first task not solved */
  t: number | null
  /** the Questions / Calculation / Code switch of the page */
  tabs: ReactNode
  address: (t: number) => string
  nextChapter: { title: string; go: () => void } | null
  onAll: () => void
  /** the Whole project chapter: its own progress and run, and this above the tasks in place of the Code tab's labels */
  project?: ReactNode
  /** the class page (src/ui/DmClass.tsx): this in place of the Code tab's labels, and the end card's unit and what follows it */
  label?: ReactNode
  finish?: { unit: string; after: ReactNode }
  /** the topic page (src/ui/DmCourse.tsx): this step header in place of the chapter's own, Next goes to `onForward`,; `active` false leaves the address alone */
  header?: (head: ReactNode) => ReactNode
  onForward?: () => void
  active?: boolean
  /** the topic page: no card of its own, the header and the task go into the page's grid */
  hosted?: boolean
}

/** Runnable Code-tab examples outside the tasks view: the topic page's study card. */
export function CodeCardScope({ sections, children }: { sections: PracticeSection[]; children: ReactNode }) {
  const engine = useMemo(() => engineFor(sections, false), [sections])
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; items: MenuItem[] } | null>(null)
  return (
    <BookContext.Provider value={engine}>
      <IndexContext.Provider value={NO_TERMS}>
        <MenuContext.Provider value={(at, items) => setMenu({ at, items })}>
          {children}
          {menu && <Menu items={menu.items} at={menu.at} close={() => setMenu(null)} />}
        </MenuContext.Provider>
      </IndexContext.Provider>
    </BookContext.Provider>
  )
}

const NO_TERMS = buildIndex('python', [])

export function DmCodeView({ sections, section, t, tabs, address, nextChapter, onAll, project, label, finish, header, onForward, active = true, hosted }: Props) {
  const isProject = project !== undefined
  const useProgress = isProject ? useProjectProgress : useCodeProgress
  const engine = useMemo(() => engineFor(sections, isProject), [sections, isProject])
  const steps = useMemo(() => stepsOf(section.blocks), [section])
  const ids = useMemo(() => tasksOf(section).map((x) => x.id), [section])
  const count = steps.length
  const clamp = (n: number) => Math.min(Math.max(n, 0), count)
  const [index, setIndex] = useState(() => clamp(t !== null ? t - 1 : ids.indexOf(startTask(ids, useProgress.getState().solved) ?? '')))
  const box = useRef<HTMLDivElement>(null)
  const to = (i: number) => {
    setIndex(clamp(i))
    box.current?.querySelectorAll('.ps-task, .ps-card').forEach((e) => e.scrollTo({ top: 0 }))
  }
  // the address follows the task (replaced, not pushed: Back leaves the tab)
  useEffect(() => {
    if (active) history.replaceState(null, '', address(Math.min(index + 1, count)))
  }, [index, active]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (t !== null) setIndex(clamp(t - 1))
  }, [t]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!active || header !== undefined) return
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) setIndex((i) => clamp(i + (e.key === 'ArrowLeft' ? -1 : 1)))
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [count, active, header !== undefined]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A term's "where was it": the task whose theory has the note. */
  const jump = (intro: TermIntro) => {
    const anchorOf = (i: number) => (section.blocks[i].kind === 'note' ? noteAnchor(section.id, i) : exampleAnchor((section.blocks[i] as PracticeExampleCell).id))
    const at = steps.findIndex((s) => intro.sectionId === section.id && s.theory.some((i) => anchorOf(i) === intro.anchor))
    if (at < 0) return
    setIndex(at)
    setTimeout(() => jumpTo(intro), 100)
  }
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; items: MenuItem[] } | null>(null)
  const head = (
    <>
      {tabs}
      {isProject ? (
        project
      ) : label !== undefined ? (
        label
      ) : (
        <>
          <span className="dc-codelabel" data-testid="dm-code-label">{DM_CODE_LABEL}</span>
          <span className="dc-codelabel dc-phone" data-testid="dm-code-phone">Typing code is easier on a laptop.</span>
        </>
      )}
      <details className="dc-columns">
        <summary>
          Table <code>{DM_TABLE}</code>: one row per customer (UCI Wholesale customers: yearly spend on six kinds of goods)
        </summary>
        <p>{DM_COLUMNS.join(', ')}</p>
      </details>
    </>
  )
  return (
    <BookContext.Provider value={engine}>
      <IndexContext.Provider value={engine.index}>
        <MenuContext.Provider value={(at, items) => setMenu({ at, items })}>
          <JumpContext.Provider value={jump}>
            <div className={hosted ? 'dc-host' : 'ps-fill'} data-testid="dm-code" ref={box}>
              <SectionView
                section={section}
                chosen={section}
                onNext={(id) => ids.includes(id) && to(ids.indexOf(id))}
                head={head}
                finish={finish}
                header={header?.(head)}
                hosted={hosted}
                step={{ index, back: () => to(index - 1), forward: onForward ?? (() => to(index + 1)), to, nextSection: nextChapter, reveal: null, onUnsolved: () => to(Math.max(0, ids.findIndex((id) => !useProgress.getState().solved.includes(id)))), onAll }}
              />
            </div>
            {menu && <Menu items={menu.items} at={menu.at} close={() => setMenu(null)} />}
          </JumpContext.Provider>
        </MenuContext.Provider>
      </IndexContext.Provider>
    </BookContext.Provider>
  )
}
