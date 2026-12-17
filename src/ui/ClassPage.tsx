// Class mode on the exam prep page (`#practice=exam&class=1`, reached by lab.quaera.app/class): the lesson's tasks only, one per
// screen, the easiest first, the theory folded behind "Need the theory?", and after the last task the section's test and class
// quiz. The task cells are the practice page's own, so answers and progress are the same. Rules in src/core/classLesson.ts.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { BookOpen, ClipboardCheck, Table2, X } from 'lucide-react'
import { Block, BookContext, ExampleBlock, MenuContext, NoteBlock, OneByOne, RestoreButton, TablesBlock, type BookEngine } from './PracticeBook'
import { FinishCard, SplitHandle, StepHeader, useStepSplit, type StepNav } from './PracticeSteps'
import { IndexContext, JumpContext, jumpTo } from './PracticeRecall'
import { GoDeeper } from './GoDeeper'
import { useDeeper } from './deeperState'
import { SectionTestCard } from './SectionTestCard'
import { WhyCard } from './WhyCard'
import { whyKey } from '../core/whyIntro'
import { setClassOrigin } from './classOrigin'
import { Menu, type MenuItem } from './Menu'
import { openPracticeBook, useLab } from './store'
import { classHash, classHomework, classSteps, classTaskFromHash, classTheory } from '../core/classLesson'
import { newTermsOf } from '../core/terms'
import { exampleAnchor, noteAnchor, type TermIntro } from '../core/practiceIndex'
import { testSectionOf } from '../core/sectionTest'
import { startTask } from '../core/practiceSteps'
import { CLASS_LEVELS, CLASS_PARTS } from '../data/examPrep/classLesson'
import { deepTheoryOf } from '../data/deepTheory'
import { sectionLabel, taskNumber, tasksOf, type PracticeExampleCell, type PracticeSection, type PracticeTables, type PracticeTaskCell } from '../data/practiceBook'
import './practiceSteps.css'
import './classPage.css'

export function ClassPage({ base }: { base: BookEngine }) {
  const steps = useMemo(() => classSteps(CLASS_PARTS, base.sections, CLASS_LEVELS), [base])
  const home = useMemo(() => classHomework(CLASS_PARTS, base.sections, CLASS_LEVELS), [base])
  const parts = useMemo(() => base.sections.filter((s) => CLASS_PARTS.includes(s.id)), [base])
  const tasks = useMemo(() => steps.map((s) => s.section.blocks[s.task] as PracticeTaskCell), [steps])
  const ids = tasks.map((t) => t.id)
  const count = steps.length
  const engine = useMemo<BookEngine>(() => ({ ...base, tasks: base.tasks.filter((s) => CLASS_PARTS.includes(s.id)), noSkip: true }), [base])
  const useProgress = base.useProgress
  const solvedIds = useProgress((p) => p.solved)
  const solved = tasks.map((t) => solvedIds.includes(t.id))
  const done = solved.filter(Boolean).length

  // `&t=` in the address, else the first task not solved; `count` is the card after the last task
  const clamp = (n: number) => Math.min(Math.max(n, 0), count)
  const [index, setIndex] = useState(() => {
    const asked = classTaskFromHash(location.hash)
    return clamp(asked !== null ? asked - 1 : ids.indexOf(startTask(ids, useProgress.getState().solved) ?? ''))
  })
  const [theory, setTheory] = useState(false)
  const [tablesOpen, setTablesOpen] = useState(false)
  const main = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLElement>(null)
  const [split, setSplit] = useStepSplit()

  const to = (i: number) => {
    setIndex(clamp(i))
    if (main.current) main.current.scrollTop = 0
  }
  useEffect(() => {
    history.replaceState(null, '', location.pathname + location.search + classHash(index + 1))
    setClassOrigin(classHash(index + 1))
  }, [index])
  // Back, Forward, or a class link followed in the same tab
  useEffect(() => {
    const follow = () => {
      const t = useLab.getState().examClass ? classTaskFromHash(location.hash) : null
      if (t !== null) setIndex(Math.min(Math.max(t - 1, 0), count))
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [count])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      if (document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) setIndex((i) => Math.min(Math.max(i + (e.key === 'ArrowLeft' ? -1 : 1), 0), count))
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [count])

  const current = steps[index]
  // "Read why" on a task opens the folded theory
  const deepFocus = useDeeper((s) => s.focus)
  useEffect(() => {
    if (deepFocus && CLASS_PARTS.includes(deepFocus.sectionId)) setTheory(true)
  }, [deepFocus])

  /** A term's "where was it": in this class's theory, or else on the practice page. */
  const jump = (intro: TermIntro) => {
    const anchorOf = (s: PracticeSection, i: number) => (s.blocks[i].kind === 'note' ? noteAnchor(s.id, i) : exampleAnchor((s.blocks[i] as PracticeExampleCell).id))
    const at = steps.findIndex((s) => s.section.id === intro.sectionId && s.theory.some((i) => anchorOf(s.section, i) === intro.anchor))
    if (at < 0) return void (location.hash = `#practice=exam&at=${intro.sectionId}`)
    setIndex(at)
    setTheory(true)
    setTimeout(() => jumpTo(intro), 100)
  }

  const [menu, setMenu] = useState<{ at: { x: number; y: number }; items: MenuItem[] } | null>(null)
  const openMenu = (at: { x: number; y: number }, items: MenuItem[]) => setMenu({ at, items })
  const nav: StepNav = { index, back: () => to(index - 1), forward: () => to(index + 1), to, nextSection: null }
  const tablesBlock = useMemo(() => base.sections.flatMap((s) => s.blocks).find((b): b is PracticeTables => b.kind === 'tables'), [base])
  const testSection = [...CLASS_PARTS].reverse().map(testSectionOf).find(Boolean)

  const deep = current && deepTheoryOf(current.section.id)
  const taskLabel = (id: string) => {
    const home = base.sections.find((s) => tasksOf(s).some((t) => t.id === id))
    const task = home && tasksOf(home).find((t) => t.id === id)
    return home && task ? `${taskNumber(home, task)} ${task.title}` : null
  }
  /** "Read why" and Go deeper's own task links: a task of the class is a step here, another one is on the practice page. */
  const toTask = (id: string) => {
    const at = ids.indexOf(id)
    if (at >= 0) to(at)
    else location.hash = `#practice=exam&task=${id}`
  }

  const card = classTheory(steps, index)
  const inCard = (s: PracticeSection, i: number) => card.some((c) => c.section === s && c.index === i)
  const theoryBlocks = card.map(({ section: s, index: i }) => {
    const b = s.blocks[i]
    const prev = s.blocks[i - 1]
    const after = s.blocks[i + 1]
    // the example of a "New:" note sits inside its callout
    if (b.kind === 'example' && prev?.kind === 'note' && prev.topic && inCard(s, i - 1)) return null
    if (b.kind === 'note' && b.topic && after?.kind === 'example' && inCard(s, i + 1))
      return (
        <NoteBlock key={`${s.id}-${i}`} block={b} afterWork={false} anchor={noteAnchor(s.id, i)}>
          <ExampleBlock block={after} marks={newTermsOf(b.text).map((t) => t.needle)} />
        </NoteBlock>
      )
    return <Block key={`${s.id}-${i}`} section={s} block={b} index={i} afterWork={false} onNext={toTask} />
  })

  /** Opening the card shows the short theory; "Go deeper" is a second click, whatever the practice page left open. */
  const openTheory = () => {
    for (const id of CLASS_PARTS) useDeeper.getState().setOpen(id, false)
    setTheory(true)
  }

  return (
    <BookContext.Provider value={engine}>
    <IndexContext.Provider value={engine.index}>
    <MenuContext.Provider value={openMenu}>
    <JumpContext.Provider value={jump}>
    <div className="absolute inset-0 z-30 flex min-w-0" style={{ background: 'var(--bg)' }} data-testid="class-practice">
      <div ref={main} data-practice-scroll className="work-centre relative flex-1 min-w-0 overflow-y-auto flex flex-col">
        <header className="practice-head sticky top-0 z-20 px-4 py-2 flex items-center gap-2 flex-wrap" style={{ background: 'var(--panel)', borderBottom: '1px solid var(--line)' }}>
          <div className="min-w-0">
            <h1 className="m-0 text-base font-semibold">Class practice</h1>
            <div style={{ color: 'var(--muted)', fontSize: 12.5 }} data-testid="class-parts">
              {parts.map((s) => `${sectionLabel(s)} ${s.title}`).join(' · ')}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            {testSection && (
              <button type="button" className="btn" onClick={() => to(count)} data-testid="class-to-test" title="Go to the section test and the class quiz">
                <ClipboardCheck size={14} /> Test
              </button>
            )}
            <RestoreButton header />
            {tablesBlock && (
              <button type="button" className="btn" aria-expanded={tablesOpen} onClick={() => setTablesOpen(!tablesOpen)} aria-label="Tables" title="Tables and their columns">
                <Table2 size={14} /> <span className="hd-label">Tables</span>
              </button>
            )}
            <button type="button" className="btn btn-ghost max-sm:hidden" onClick={() => openPracticeBook('exam')} data-testid="class-all" title="Every section of the practice">
              All topics
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => openPracticeBook(null)} aria-label="Close the practice" title="Back to the workbench">
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="ps-fill max-w-7xl mx-auto px-3 py-2">
          <div className="ps-section">
            {current?.section.why && <WhyCard key={whyKey(current.section)} why={current.section.why} storeKey={whyKey(current.section)} defaultFolded foldedShows="problem" />}
            <section ref={grid} className="ps-grid" data-theory={theory && current ? 'on' : 'off'} style={{ '--ps-split': split } as CSSProperties}>
              {theory && current && <SplitHandle grid={grid} split={split} onSplit={setSplit} />}
              <StepHeader title={index >= count && testSection ? 'Class test' : 'Class tasks'} noCount={index >= count && !!testSection} index={index} tasks={tasks} solved={solved} onTask={to} nav={nav} />
              {current &&
                (theory ? (
                  <div className="ps-card" data-open data-testid="class-theory">
                    <button type="button" className="btn class-theory-btn" aria-expanded onClick={() => setTheory(false)} data-testid="theory-toggle">
                      <BookOpen size={15} /> Hide the theory
                    </button>
                    <h3 className="ps-card-title">{current.section.title}</h3>
                    {theoryBlocks}
                    {deep && <GoDeeper key={current.section.id} folded section={deep} taskLabel={taskLabel} onTask={toTask} example={(ex) => <ExampleBlock block={ex} />} />}
                  </div>
                ) : (
                  <div className="class-theory-off">
                    <button type="button" className="btn btn-primary class-theory-open" aria-expanded={false} onClick={openTheory} data-testid="theory-toggle">
                      <BookOpen size={18} /> Need the theory?
                    </button>
                  </div>
                ))}
              {/* hidden, not removed: a result or an answer is still there after Prev and Next */}
              {steps.map((s, i) => (
                <div key={tasks[i].id} className="ps-task" hidden={i !== index}>
                  <OneByOne.Provider value>
                    <Block section={s.section} block={tasks[i]} index={s.task} afterWork={false} onNext={() => to(i + 1)} />
                  </OneByOne.Provider>
                </div>
              ))}
              {index >= count && (
                <div className="ps-finish space-y-3">
                  {testSection && <SectionTestCard sectionId={testSection} forClass />}
                  <FinishCard unit="class practice" solved={done} total={count} nextSection={null} onUnsolved={() => to(Math.max(0, solved.indexOf(false)))} onAll={() => openPracticeBook('exam')} />
                  {home.parts.length > 0 && (
                    <p className="class-home" data-testid="class-home">
                      Harder tasks{home.examOnly ? ' (Exam+)' : ''} for home:{' '}
                      {home.parts.map(({ section: s, count: n }, i) => (
                        <span key={s.id}>
                          {i > 0 && ' · '}
                          <a href={`#practice=exam&at=${s.id}`}>{sectionLabel(s)} {s.title.split(':')[0]} ({n})</a>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      {tablesOpen && tablesBlock && (
        <aside aria-label="Tables and columns" className="side-right absolute inset-y-0 right-0 z-30 w-full max-w-sm md:static md:w-80 md:shrink-0 flex flex-col" style={{ background: 'var(--panel)', borderLeft: '1px solid var(--line)' }}>
          <div className="flex items-center gap-2 px-3 py-2" style={{ borderBottom: '1px solid var(--line)' }}>
            <span className="font-semibold flex-1">Tables and columns</span>
            <button type="button" className="btn btn-ghost" onClick={() => setTablesOpen(false)} aria-label="Close the tables">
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
    </IndexContext.Provider>
    </BookContext.Provider>
  )
}
