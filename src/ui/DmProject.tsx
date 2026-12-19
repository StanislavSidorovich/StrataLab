// The Whole project chapter of the Data Mining course page: what sits above a stage's tasks (the question, the six stages, the
// state strip "what we have → what we get", the ready table to start from, the notebook button) and the card on All topics.
// The stage itself (worked example with notes, tasks one at a time) is the Code tab's view (src/ui/DmCode.tsx), as is its run.
import { Download, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { courseHash } from '../core/courseLink'
import { PROJECT_LABEL, PROJECT_QUESTION, PROJECT_STAGES, notebookFileName, projectNotebookCells, stageTaskIds, tableInfo, type ProjectStage } from '../core/dmProject'
import { toNotebook } from '../core/ipynb'
import { tasksOf, type PracticeSection } from '../data/practiceBook'
import { download } from '../db/export'
import { Prose } from './Prose'
import { solvedCode, useProjectProgress } from './dmProjectStore'

const BASE = import.meta.env.BASE_URL

/** The notebook of the whole path with the learner's own solved code, as a download. */
export function downloadProject(sections: readonly PracticeSection[]) {
  const json = toNotebook({ cells: projectNotebookCells(sections, solvedCode()), runs: [], datasets: [], setup: false })
  download(json, notebookFileName, 'application/x-ipynb+json')
}

export function NotebookButton({ sections, primary = false }: { sections: readonly PracticeSection[]; primary?: boolean }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={`btn${primary ? ' btn-primary' : ''}`}
      disabled={busy || sections.length === 0}
      onClick={() => {
        setBusy(true)
        try {
          downloadProject(sections)
        } finally {
          setBusy(false)
        }
      }}
      data-testid="project-download"
      title="One notebook of the whole path: the worked examples, then your own solved tasks. Runs in Colab or Jupyter."
    >
      {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} Download my project (.ipynb)
    </button>
  )
}

/** The six stages as a row of links, the one on screen marked, each with how many of its tasks are solved. */
export function StageRow({ sections, stage }: { sections: readonly PracticeSection[]; stage: string | null }) {
  const solved = useProjectProgress((p) => p.solved)
  return (
    <ol className="dc-stages" aria-label="The six stages of the project" data-testid="project-stages">
      {PROJECT_STAGES.map((s) => {
        const ids = stageTaskIds(sections, s.id)
        const done = ids.filter((id) => solved.includes(id)).length
        const on = s.id === stage
        return (
          <li key={s.id}>
            <a className="dc-stage" href={courseHash({ course: 'dm', project: s.id })} aria-current={on ? 'step' : undefined} data-stage={s.id} data-complete={(ids.length > 0 && done === ids.length) || undefined}>
              <span className="dc-stage-n">{s.n}</span>
              <span>{s.title}</span>
              {ids.length > 0 && <span className="mk-muted dc-stage-c">{done}/{ids.length}</span>}
            </a>
          </li>
        )
      })}
    </ol>
  )
}

/** "students_clean, 649 rows × 33 columns": a ready table as the page states it. */
const sizeOf = (name: string) => {
  const t = tableInfo(name)
  return t ? `${t.rows} rows × ${t.cols} columns` : ''
}

export function ProjectHead({ sections, stage }: { sections: readonly PracticeSection[]; stage: ProjectStage }) {
  return (
    <div className="dc-project" data-testid="project-head" data-stage={stage.id}>
      <span className="dc-codelabel" data-testid="project-label">{PROJECT_LABEL}</span>
      <p className="dc-question" data-testid="project-question">
        <b>Question for the whole project:</b> {PROJECT_QUESTION}
      </p>
      <p className="dc-strip" data-testid="project-strip">
        <span className="mk-muted">Stage {stage.n}. What we have</span> <span className="dc-chip"><Prose text={stage.from} /></span> <span aria-hidden="true">→</span> <span className="mk-muted">what we get</span> <span className="dc-chip"><Prose text={stage.to} /></span>
      </p>
      <p className="dc-start" data-testid="project-start">
        <b>Start from here (ready table):</b>{' '}
        {stage.start.map((n, i) => {
          const t = tableInfo(n)!
          return (
            <span key={n}>
              {i > 0 && ' and '}
              <code className="mono prose-code">{n}</code>, {sizeOf(n)} (<a href={`${BASE}${t.path}`} download data-testid="project-start-file">CSV</a>)
            </span>
          )
        })}
        . Every task here begins with {stage.start.length > 1 ? 'them' : 'it'} ready: no need to do the earlier stages.
      </p>
      <p className="dc-codelabel dc-phone" data-testid="dm-code-phone">Typing code is easier on a laptop.</p>
      <div className="dc-projbar">
        <NotebookButton sections={sections} />
        <details className="dc-columns dc-fixed" data-testid="project-fixed">
          <summary>About running the code</summary>
          <p>Every random step uses <code className="mono prose-code">random_state=42</code>, so your numbers match the ones on the page. The first run with scikit-learn loads the library (a few seconds); after that cells run at once. Offline, only what was loaded before works.</p>
        </details>
      </div>
    </div>
  )
}

/** The card on All topics. */
export function ProjectCard({ sections }: { sections: readonly PracticeSection[] }) {
  const solved = useProjectProgress((p) => p.solved)
  const ids = sections.flatMap((s) => tasksOf(s).map((t) => t.id))
  const done = ids.filter((id) => solved.includes(id)).length
  const next = PROJECT_STAGES.find((s) => stageTaskIds(sections, s.id).some((id) => !solved.includes(id))) ?? PROJECT_STAGES[0]
  return (
    <section className="mk-card dc-projcard" data-testid="project-card">
      <h2 className="mk-h2">Whole project <span className="mk-muted">6 stages, {ids.length} tasks</span></h2>
      <p>{PROJECT_QUESTION} One path over one table, from the raw file to an answer: explore, clean, scale, cluster, compare, profile. Every stage starts from a ready table, so you can begin anywhere, and at the end you download the whole path as a notebook.</p>
      <StageRow sections={sections} stage={null} />
      <div className="dc-actions">
        <a className="btn btn-primary" href={courseHash({ course: 'dm', project: next.id })} data-testid="project-start-button">{done > 0 ? `Continue: stage ${next.n}, ${next.title}` : 'Start: stage 1, Explore'}</a>
        <NotebookButton sections={sections} />
        <span className="mk-muted">{done} of {ids.length} tasks solved</span>
      </div>
    </section>
  )
}

/** The project's own page (`#project=dm`): the question, the whole path in one line, the six stages with what goes in and out of each. */
export function ProjectHome({ sections }: { sections: readonly PracticeSection[] }) {
  const solved = useProjectProgress((p) => p.solved)
  const ids = sections.flatMap((s) => tasksOf(s).map((t) => t.id))
  const done = ids.filter((id) => solved.includes(id)).length
  const next = PROJECT_STAGES.find((s) => stageTaskIds(sections, s.id).some((id) => !solved.includes(id))) ?? PROJECT_STAGES[0]
  const first = PROJECT_STAGES[0]
  const last = PROJECT_STAGES[PROJECT_STAGES.length - 1]
  return (
    <div className="dc-prohome" data-testid="project-home">
      <span className="dc-codelabel" data-testid="project-label">{PROJECT_LABEL}</span>
      <h1 className="mk-h1">Whole project</h1>
      <p className="dc-question" data-testid="project-question" style={{ fontSize: 15 }}>
        <b>Question for the whole project:</b> {PROJECT_QUESTION}
      </p>
      <p className="dc-strip" data-testid="project-strip" style={{ fontSize: 13.5 }}>
        <span className="mk-muted">What we have</span> <span className="dc-chip"><Prose text={first.from} /></span> <span aria-hidden="true">→</span> <span className="mk-muted">what we get</span> <span className="dc-chip"><Prose text={last.to} /></span>
      </p>
      <p>One dataset, six stages, end to end: from the raw file to an answer. Every stage starts from a ready table, so you can begin at any of them. Each stage has a worked example and short tasks, one at a time; at the end you download the whole path as a notebook. The theory chapters are one click away, in the course list.</p>
      <ol className="dc-stagelist" aria-label="The six stages of the project" data-testid="project-stage-list">
        {PROJECT_STAGES.map((s) => {
          const sids = stageTaskIds(sections, s.id)
          const d = sids.filter((id) => solved.includes(id)).length
          return (
            <li key={s.id}>
              <a href={courseHash({ course: 'dm', project: s.id })} data-stage={s.id} data-complete={(sids.length > 0 && d === sids.length) || undefined}>
                <span className="dc-stage-n">{s.n}</span>
                <span className="dc-stage-t">{s.title}</span>
                <span className="mk-muted dc-stage-c">{sids.length > 0 ? `${d}/${sids.length} tasks` : ''}</span>
                <span className="dc-stage-io"><Prose text={s.from} /> → <Prose text={s.to} /></span>
              </a>
            </li>
          )
        })}
      </ol>
      <div className="dc-actions">
        <a className="btn btn-primary" href={courseHash({ course: 'dm', project: next.id })} data-testid="project-start-button">{done > 0 ? `Continue: stage ${next.n}, ${next.title}` : 'Start: stage 1, Explore'}</a>
        <NotebookButton sections={sections} />
        <span className="mk-muted">{done} of {ids.length} tasks solved</span>
      </div>
    </div>
  )
}
