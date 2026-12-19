// The chapters and topics of the Data Mining course on the left of its page, as the sections of the DBMS exam page: a chapter folds
// its topics out, each with a progress mark, then "Test this chapter". Under 768 px a select takes the list's place.
import { useEffect, useState, type CSSProperties } from 'react'
import { CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, GraduationCap, ListChecks } from 'lucide-react'
import { useProjectProgress } from './dmProjectStore'
import { courseHash } from '../core/courseLink'
import { chapterHasTest } from '../core/dmTest'
import { isRight, type DmProgress } from '../core/dmProgress'
import { mockHash } from '../core/mockLink'
import type { ExamBank } from '../core/examBank'
import { PracticeNav } from './PracticeNav'
import type { CourseChapter } from './DmParts'

export interface DmNavProps {
  bank: ExamBank
  chapters: CourseChapter[]
  progress: DmProgress
  /** the topic on screen, or null */
  topic: string | null
  /** the test on screen: a chapter id, a topic id, `mix` or `pick`, or null */
  test: string | null
  /** the Whole project stage on screen, or null */
  project?: string | null
  /** the Whole project's home (`#project=dm`): no stage yet, the chapter is open in the rail */
  projectHome?: boolean
  /** the six stages of the Whole project chapter with their task ids; null while the files load */
  projectStages?: ProjectStageNav[] | null
}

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
const doneOf = (ids: string[], p: DmProgress) => ids.filter((id) => isRight(p[id])).length
const Done = () => <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} aria-label="All answered" />

/** The last chapter of the rail: the Whole project and its six stages. */
function ProjectRail({ n, stages, project, home, lit }: { n: number; stages: ProjectStageNav[]; project: string | null; home: boolean; lit: CSSProperties }) {
  const [open, setOpen] = useState(project !== null || home)
  useEffect(() => {
    if (project || home) setOpen(true)
  }, [project, home])
  const solved = useProjectProgress((p) => p.solved)
  const ids = stages.flatMap((s) => s.ids)
  const done = ids.filter((id) => solved.includes(id)).length
  return (
    <li className="dc-rail-proj" data-testid="dm-rail-project-block">
      <p className="dc-rail-note">One dataset, six stages, end to end</p>
      <button type="button" className="dc-rail-row" style={project || home ? (open ? { fontWeight: 600 } : lit) : undefined} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="dm-rail-project">
        <span className="dc-rail-n">{open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}</span>
        <span className="dc-rail-t">{n}. Whole project</span>
        <span className="dc-rail-c">{ids.length > 0 && done === ids.length ? <Done /> : `${done}/${ids.length}`}</span>
      </button>
      {open && (
        <ul className="dc-rail">
          <li>
            <button type="button" className="dc-rail-row dc-rail-sub" style={home ? lit : undefined} aria-current={home ? 'true' : undefined} onClick={() => go(projectHash(''))} data-testid="dm-rail-project-home">
              <span className="dc-rail-n" />
              <span className="dc-rail-t">Overview of the project</span>
            </button>
          </li>
          {stages.map((s) => {
            const d = s.ids.filter((id) => solved.includes(id)).length
            const on = s.id === project
            return (
              <li key={s.id}>
                <button type="button" className="dc-rail-row dc-rail-sub" style={on ? lit : undefined} aria-current={on ? 'true' : undefined} onClick={() => go(projectHash(s.id))} data-testid="dm-rail-stage" data-stage={s.id}>
                  <span className="dc-rail-n">{n}.{s.n}</span>
                  <span className="dc-rail-t">{s.title}</span>
                  <span className="dc-rail-c">{s.ids.length > 0 && d === s.ids.length ? <Done /> : s.ids.length ? `${d}/${s.ids.length}` : ''}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

export function DmRail({ bank, chapters, progress, topic, test, project = null, projectHome = false, projectStages = null }: DmNavProps) {
  const here = chapters.find((c) => c.id === test || c.topics.some((t) => t.topic.id === topic || t.topic.id === test))?.id ?? null
  const [open, setOpen] = useState<string[]>(() => (here ? [here] : []))
  useEffect(() => {
    if (here) setOpen((o) => (o.includes(here) ? o : [...o, here]))
  }, [here])
  const all = chapters.flatMap((c) => c.topics.flatMap((t) => t.ids))
  const lit = { background: 'var(--accent-soft)', fontWeight: 600 }
  return (
    <PracticeNav reserved={0} fallback={232}>
      <ul className="dc-rail" data-testid="dm-rail">
        <li>
          <button type="button" className="dc-rail-row" style={!topic && !test && !project && !projectHome ? lit : undefined} aria-current={!topic && !test && !project && !projectHome ? 'true' : undefined} onClick={() => go(courseHash({ course: 'dm' }))} data-testid="dm-rail-all">
            <span className="dc-rail-n" />
            <span className="dc-rail-t">All topics</span>
            <span className="dc-rail-c">{doneOf(all, progress)}/{all.length}</span>
          </button>
        </li>
        {chapters.map((c, ci) => {
          const ids = c.topics.flatMap((t) => t.ids)
          const done = doneOf(ids, progress)
          const isOpen = open.includes(c.id)
          return (
            <li key={c.id}>
              <button type="button" className="dc-rail-row" style={here === c.id ? (isOpen ? { fontWeight: 600 } : lit) : undefined} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== c.id) : [...open, c.id])} data-testid="dm-rail-chapter" data-chapter={c.id}>
                <span className="dc-rail-n">{isOpen ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}</span>
                <span className="dc-rail-t">{ci + 1}. {c.name}</span>
                <span className="dc-rail-c">{ids.length > 0 && done === ids.length ? <Done /> : `${done}/${ids.length}`}</span>
              </button>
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
        {projectStages && projectStages.length > 0 && <ProjectRail n={chapters.length + 1} stages={projectStages} project={project} home={projectHome} lit={lit} />}
      </ul>
      <div className="dc-rail-foot">
        <button type="button" className="btn w-full justify-start" onClick={() => go(testHash('pick'))} data-testid="dm-rail-mix"><ListChecks size={14} /> Test several chapters</button>
        <button type="button" className="btn btn-primary w-full justify-start" onClick={() => go(mockHash({ course: 'dm' }))} data-testid="dm-rail-mock"><GraduationCap size={14} className="shrink-0" /> <span className="leading-tight text-left">Mock exam<small className="block font-normal" style={{ fontSize: 11 }}>10, 20 or 30 questions</small></span></button>
      </div>
    </PracticeNav>
  )
}

export function DmSelect({ bank, chapters, topic, test, project = null, projectHome = false, projectStages = null }: Omit<DmNavProps, 'progress'>) {
  const value = project ? `project:${project}` : projectHome ? 'project:' : topic ?? (test === 'pick' || test === 'mix' ? 'test:pick' : test ? (chapters.some((c) => c.id === test) ? `test:${test}` : test) : '')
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
          else if (v.startsWith('project:')) go(projectHash(v.slice(8)))
          else if (v.startsWith('test:')) go(testHash(v.slice(5)))
          else go(v ? topicHash(v) : courseHash({ course: 'dm' }))
        }}
      >
        <option value="">All topics</option>
        {chapters.map((c, ci) => (
          <optgroup key={c.id} label={`${ci + 1}. ${c.name}`}>
            {c.topics.map((t, ti) => (
              <option key={t.topic.id} value={t.topic.id}>{ci + 1}.{ti + 1} {t.title}</option>
            ))}
            {chapterHasTest(bank, c.id) && <option value={`test:${c.id}`}>Test chapter {ci + 1}</option>}
          </optgroup>
        ))}
        {projectStages && projectStages.length > 0 && (
          <optgroup label={`${chapters.length + 1}. Whole project`}>
            <option value="project:">{chapters.length + 1}. Overview of the project</option>
            {projectStages.map((s) => (
              <option key={s.id} value={`project:${s.id}`}>{chapters.length + 1}.{s.n} {s.title}</option>
            ))}
          </optgroup>
        )}
        <option value="test:pick">Test several chapters</option>
        <option value="mock">Mock exam</option>
      </select>
    </div>
  )
}
