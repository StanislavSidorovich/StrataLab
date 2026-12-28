// The chapters and topics of the Data Mining course on the left of its page, as the sections of the DBMS exam page: a chapter folds
// its topics out, each with a progress mark, then "Test this chapter". Under 768 px a select takes the list's place.
import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, GraduationCap, ListChecks } from 'lucide-react'
import { useProjectProgress } from './dmProjectStore'
import { courseHash } from '../core/courseLink'
import { chapterHasTest } from '../core/dmTest'
import { isRight, type DmProgress } from '../core/dmProgress'
import { mockHash } from '../core/mockLink'
import { GENERATORS } from '../core/dmGen'
import type { ExamBank } from '../core/examBank'
import { PracticeNav } from './PracticeNav'
import { SHORT_MINUTES } from './dmShortTotal'
import type { CourseChapter } from './DmParts'

export interface DmNavProps {
  bank: ExamBank
  chapters: CourseChapter[]
  progress: DmProgress
  /** the topic on screen, or null */
  topic: string | null
  /** the chapter whose overview is on screen, or null */
  chapter?: string | null
  /** the test on screen: a chapter id, a topic id, `mix` or `pick`, or null */
  test: string | null
  /** the Whole project stage on screen, or null */
  project?: string | null
  /** the Whole project's home (`#project=dm`): no stage yet, the chapter is open in the rail */
  projectHome?: boolean
  /** the six stages of the Whole project chapter with their task ids; null while the files load */
  projectStages?: ProjectStageNav[] | null
  /**
   * What the rail shows the structure of: `study` (chapters and topics), `project` (the Whole project's overview and stages) or
   * `calc` (the calculation generators). The page decides it from the address (`railMode` in `DmCourse.tsx`).
   */
  mode?: RailMode
  /** the generator on screen (`all`: the list), in `calc` mode */
  gen?: string | null
}

export type RailMode = 'study' | 'project' | 'calc'

export interface ProjectStageNav {
  id: string
  n: number
  title: string
  ids: string[]
}

/** a stage's address; no id: the project's home, `#project=dm` */
const projectHash = (id: string) => (id ? courseHash({ course: 'dm', project: id }) : courseHash({ course: 'dm', projectHome: true }))

const go = (hash: string) => {
  location.hash = hash
}
const topicHash = (id: string) => courseHash({ course: 'dm', topic: id })
const testHash = (test: string) => courseHash({ course: 'dm', test })
const chapterHash = (chapter: string) => courseHash({ course: 'dm', chapter })
const doneOf = (ids: string[], p: DmProgress) => ids.filter((id) => isRight(p[id])).length
const Done = () => <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} aria-label="All answered" />

const calcHash = (gen: string) => courseHash({ course: 'dm', gen })
const topicsHash = () => courseHash({ course: 'dm' })
const theoryHash = () => courseHash({ course: 'dm', theory: '1' })

/** The first row of the project and calculation modes: back to the chapters and topics. */
function BackRow() {
  return (
    <li>
      <button type="button" className="dc-rail-row" onClick={() => go(topicsHash())} data-testid="dm-rail-back">
        <span className="dc-rail-n"><ArrowLeft size={13} aria-hidden="true" /></span>
        <span className="dc-rail-t">Topics</span>
      </button>
    </li>
  )
}

/** Project mode: the overview and the six stages, each with its counter. */
function ProjectItems({ stages, project, home, lit }: { stages: ProjectStageNav[] | null; project: string | null; home: boolean; lit: CSSProperties }) {
  const solved = useProjectProgress((p) => p.solved)
  const n = 7
  return (
    <>
      <BackRow />
      <li>
        <button type="button" className="dc-rail-row" style={home ? lit : undefined} aria-current={home ? 'true' : undefined} onClick={() => go(projectHash(''))} data-testid="dm-rail-project-home">
          <span className="dc-rail-n" />
          <span className="dc-rail-t">Overview of the project</span>
        </button>
      </li>
      {stages === null && <li><p className="dc-rail-row dc-rail-sub mk-muted">Loading the stages…</p></li>}
      {(stages ?? []).map((s) => {
        const d = s.ids.filter((id) => solved.includes(id)).length
        const on = s.id === project
        return (
          <li key={s.id}>
            <button type="button" className="dc-rail-row" style={on ? lit : undefined} aria-current={on ? 'true' : undefined} onClick={() => go(projectHash(s.id))} data-testid="dm-rail-stage" data-stage={s.id}>
              <span className="dc-rail-n">{n - 1}.{s.n}</span>
              <span className="dc-rail-t">{s.title}</span>
              <span className="dc-rail-c">{s.ids.length > 0 && d === s.ids.length ? <Done /> : s.ids.length ? `${d}/${s.ids.length}` : ''}</span>
            </button>
          </li>
        )
      })}
    </>
  )
}

/** Calculation mode: the generators, the one on screen lit. */
function CalcItems({ gen, lit }: { gen: string | null; lit: CSSProperties }) {
  return (
    <>
      <BackRow />
      <li>
        <button type="button" className="dc-rail-row" style={gen === 'all' ? lit : undefined} aria-current={gen === 'all' ? 'true' : undefined} onClick={() => go(calcHash('all'))} data-testid="dm-rail-calc-all">
          <span className="dc-rail-n" />
          <span className="dc-rail-t">All calculations</span>
        </button>
      </li>
      {GENERATORS.map((g) => (
        <li key={g.id}>
          <button type="button" className="dc-rail-row" style={gen === g.id ? lit : undefined} aria-current={gen === g.id ? 'true' : undefined} onClick={() => go(calcHash(g.id))} data-testid="dm-rail-gen" data-gen={g.id}>
            <span className="dc-rail-n" />
            <span className="dc-rail-t">{g.title}</span>
          </button>
        </li>
      ))}
    </>
  )
}

/** Study mode, below the chapters: two plain ways into the other sections. The project row also says what that section is. */
function OtherSections() {
  return (
    <li className="dc-rail-proj" data-testid="dm-rail-others">
      <button type="button" className="dc-rail-row" onClick={() => go(calcHash('all'))} data-testid="dm-rail-calc">
        <span className="dc-rail-n" />
        <span className="dc-rail-t">Calculation practice</span>
        <span className="dc-rail-c"><ArrowRight size={13} aria-hidden="true" /></span>
      </button>
      <p className="dc-rail-note" data-testid="dm-rail-calc-note">Compute by hand: scaling, support and confidence, SOM update, Lie Factor, imputation</p>
      <button type="button" className="dc-rail-row" onClick={() => go(projectHash(''))} data-testid="dm-rail-project">
        <span className="dc-rail-n" />
        <span className="dc-rail-t">Whole project</span>
        <span className="dc-rail-c"><ArrowRight size={13} aria-hidden="true" /></span>
      </button>
      <p className="dc-rail-note" data-testid="dm-rail-project-note">One dataset, six stages, end to end</p>
    </li>
  )
}

export function DmRail({ bank, chapters, progress, topic, test, project = null, projectHome = false, projectStages = null, mode = 'study', gen = null, chapter = null }: DmNavProps) {
  const here = chapters.find((c) => c.id === test || c.id === chapter || c.topics.some((t) => t.topic.id === topic || t.topic.id === test))?.id ?? null
  const [open, setOpen] = useState<string[]>(() => (here ? [here] : []))
  useEffect(() => {
    if (here) setOpen((o) => (o.includes(here) ? o : [...o, here]))
  }, [here])
  const all = chapters.flatMap((c) => c.topics.flatMap((t) => t.ids))
  const lit = { background: 'var(--accent-soft)', fontWeight: 600 }
  return (
    <PracticeNav reserved={0} fallback={232}>
      <ul className="dc-rail" data-testid="dm-rail" data-mode={mode}>
        {mode === 'project' && <ProjectItems stages={projectStages} project={project} home={projectHome} lit={lit} />}
        {mode === 'calc' && <CalcItems gen={gen} lit={lit} />}
        {mode === 'study' && <li>
          <button type="button" className="dc-rail-row" style={!topic && !test && !chapter ? lit : undefined} aria-current={!topic && !test && !chapter ? 'true' : undefined} onClick={() => go(courseHash({ course: 'dm' }))} data-testid="dm-rail-all">
            <span className="dc-rail-n" />
            <span className="dc-rail-t">All topics</span>
            <span className="dc-rail-c">{doneOf(all, progress)}/{all.length}</span>
          </button>
        </li>}
        {mode === 'study' && chapters.map((c, ci) => {
          const ids = c.topics.flatMap((t) => t.ids)
          const done = doneOf(ids, progress)
          const isOpen = open.includes(c.id)
          return (
            <li key={c.id}>
              <div className="dc-rail-chap">
                <button type="button" className="dc-rail-fold" aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} the topics of ${c.name}`} onClick={() => setOpen(isOpen ? open.filter((x) => x !== c.id) : [...open, c.id])} data-testid="dm-rail-fold" data-chapter={c.id}>
                  {isOpen ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="dc-rail-row"
                  style={chapter === c.id ? lit : here === c.id ? (isOpen ? { fontWeight: 600 } : lit) : undefined}
                  aria-current={chapter === c.id ? 'true' : undefined}
                  title={`Overview of ${c.name}`}
                  onClick={() => {
                    if (!isOpen) setOpen([...open, c.id])
                    go(chapterHash(c.id))
                  }}
                  data-testid="dm-rail-chapter"
                  data-chapter={c.id}
                >
                  <span className="dc-rail-t">{ci + 1}. {c.name}</span>
                  <span className="dc-rail-c">{ids.length > 0 && done === ids.length ? <Done /> : `${done}/${ids.length}`}</span>
                </button>
              </div>
              {isOpen && (
                <ul className="dc-rail">
                  {c.topics.map((t, ti) => {
                    const n = doneOf(t.ids, progress)
                    const on = t.topic.id === topic || t.topic.id === test
                    return (
                      <li key={t.topic.id}>
                        <button type="button" className="dc-rail-row dc-rail-sub" style={on ? lit : undefined} aria-current={on ? 'true' : undefined} onClick={() => go(topicHash(t.topic.id))} data-testid="dm-rail-topic" data-topic-id={t.topic.id}>
                          <span className="dc-rail-n">{ci + 1}.{ti + 1}</span>
                          <span className="dc-rail-t">{t.title}</span>
                          <span className="dc-rail-c">{t.ids.length > 0 && n === t.ids.length ? <Done /> : t.ids.length ? `${n}/${t.ids.length}` : ''}</span>
                        </button>
                      </li>
                    )
                  })}
                  <li>
                    {chapterHasTest(bank, c.id) ? (
                      <button type="button" className="dc-rail-row dc-rail-sub dc-rail-test" style={test === c.id ? lit : undefined} aria-current={test === c.id ? 'true' : undefined} onClick={() => go(testHash(c.id))} data-testid="dm-rail-test" data-chapter={c.id}>
                        <span className="dc-rail-n"><ClipboardCheck size={13} aria-hidden="true" /></span>
                        <span className="dc-rail-t">Test this chapter</span>
                      </button>
                    ) : (
                      <p className="dc-rail-row dc-rail-sub mk-muted" data-testid="dm-rail-soon">Chapter test: questions coming</p>
                    )}
                  </li>
                </ul>
              )}
            </li>
          )
        })}
        {mode === 'study' && <OtherSections />}
      </ul>
      <div className="dc-rail-foot">
        <button type="button" className="btn w-full justify-start" onClick={() => go(theoryHash())} data-testid="dm-rail-theory"><BookOpen size={14} className="shrink-0" /> <span className="leading-tight text-left">Theory in short<small className="block font-normal" style={{ fontSize: 11 }}>Nine chapters, {SHORT_MINUTES} min</small></span></button>
        <button type="button" className="btn w-full justify-start" onClick={() => go(testHash('pick'))} data-testid="dm-rail-mix"><ListChecks size={14} /> Test several chapters</button>
        <button type="button" className="btn btn-primary w-full justify-start" onClick={() => go(mockHash({ course: 'dm' }))} data-testid="dm-rail-mock"><GraduationCap size={14} className="shrink-0" /> <span className="leading-tight text-left">Mock exam<small className="block font-normal" style={{ fontSize: 11 }}>10, 20 or 30 questions</small></span></button>
      </div>
    </PracticeNav>
  )
}

export function DmSelect({ bank, chapters, topic, test, project = null, projectHome = false, projectStages = null, mode = 'study', gen = null, chapter = null }: Omit<DmNavProps, 'progress'>) {
  const value = mode === 'calc' ? `gen:${gen ?? 'all'}` : project ? `project:${project}` : projectHome ? 'project:' : chapter ? `chapter:${chapter}` : topic ?? (test === 'pick' || test === 'mix' ? 'test:pick' : test ? (chapters.some((c) => c.id === test) ? `test:${test}` : test) : '')
  return (
    <div className="dc-select">
      <select
        className="field w-full"
        aria-label="Go to topic"
        data-testid="dm-select"
        value={value}
        onChange={(e) => {
          const v = e.target.value
          if (v === 'mock') go(mockHash({ course: 'dm' }))
          else if (v === 'theory') go(theoryHash())
          else if (v === 'switch:topics') go(topicsHash())
          else if (v === 'switch:project') go(projectHash(''))
          else if (v === 'switch:calc') go(calcHash('all'))
          else if (v.startsWith('gen:')) go(calcHash(v.slice(4)))
          else if (v.startsWith('project:')) go(projectHash(v.slice(8)))
          else if (v.startsWith('test:')) go(testHash(v.slice(5)))
          else if (v.startsWith('chapter:')) go(chapterHash(v.slice(8)))
          else go(v ? topicHash(v) : courseHash({ course: 'dm' }))
        }}
      >
        {mode === 'study' && (
          <>
        <option value="">All topics</option>
        {chapters.map((c, ci) => (
          <optgroup key={c.id} label={`${ci + 1}. ${c.name}`}>
            <option value={`chapter:${c.id}`}>{ci + 1}. Overview of the chapter</option>
            {c.topics.map((t, ti) => (
              <option key={t.topic.id} value={t.topic.id}>{ci + 1}.{ti + 1} {t.title}</option>
            ))}
            {chapterHasTest(bank, c.id) && <option value={`test:${c.id}`}>Test chapter {ci + 1}</option>}
          </optgroup>
        ))}
            <option value="switch:calc">Calculation practice →</option>
            <option value="switch:project">Whole project →</option>
          </>
        )}
        {mode === 'project' && (
          <>
            <option value="switch:topics">← Topics</option>
            <option value="project:">Overview of the project</option>
            {(projectStages ?? []).map((s) => (
              <option key={s.id} value={`project:${s.id}`}>{chapters.length + 1}.{s.n} {s.title}</option>
            ))}
            <option value="switch:calc">Calculation practice →</option>
          </>
        )}
        {mode === 'calc' && (
          <>
            <option value="switch:topics">← Topics</option>
            <option value="gen:all">All calculations</option>
            {GENERATORS.map((g) => <option key={g.id} value={`gen:${g.id}`}>{g.title}</option>)}
            <option value="switch:project">Whole project →</option>
          </>
        )}
        <option value="theory">Theory in short</option>
        <option value="test:pick">Test several chapters</option>
        <option value="mock">Mock exam</option>
      </select>
    </div>
  )
}
