// The Data Mining course page. `#course=dm` is All topics: the parts, how many questions of each are answered correctly, one big
// Start / Continue. `#course=dm&topic=<id>[&q=<n>]` is One by one, as on the DBMS practice page (the same header, split, chips and
// finish card from PracticeSteps.tsx): the topic's study card on the left, its questions one per screen on the right, each with Check,
// then the right answer and every option's why. No timer, no score; progress per question is kept in this browser
// (src/core/dmProgress.ts). Rules for the parts: src/core/dmCourse.ts.
// As on the DBMS exam page the chapters and topics are a list on the left (src/ui/DmNav.tsx, a select on a phone); a topic's
// calculations are tasks in its right column; chapter, topic and several-chapter tests are `&test=…` (src/ui/DmTest.tsx).
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, Target, X } from 'lucide-react'
import { continueTarget, solvedIn } from '../core/practiceSteps'
import { writeLastPractice } from '../core/practiceLast'
import { isRight, startIndex } from '../core/dmProgress'
import type { PracticeExampleCell, PracticeTaskCell } from '../data/practiceBook'
import { ExampleButton, FinishCard, LevelTag, SplitHandle, StepHeader, useStepSplit, type StepNav } from './PracticeSteps'
import { readLast, recordDm, useDmProgress, writeLast } from './dmProgressStore'
import { optionOrder, type BankQuestion, type ExamBank } from '../core/examBank'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { checkMap, courseParts, topicQuestions } from '../core/dmCourse'
import { mockHash } from '../core/mockLink'
import { chapterHasTest, partOfTopic, topicHasTest } from '../core/dmTest'
import { DmRail, DmSelect, type RailMode } from './DmNav'
import { SHORT_MINUTES } from './dmShortTotal'
import { PracticeNav } from './PracticeNav'
import { DmTestView } from './DmTest'
import { DmOverview } from './DmOverview'
import { DmCoverageButton } from './DmCoverage'
import { QuestionStem, Rich, LETTER as L, type CourseChapter } from './DmParts'
import { loadPublicBank } from '../data/examBanks'
import { Figure } from './QuestionFigure'
import { CARD_TOPIC, DM_CARDS, type DmCard } from '../data/dmCards'
import { generatorById, generatorsForTopic, GENERATORS } from '../core/dmGen'
import { codeTasksOfTopic, cardTheory, firstCodeTopic, planTopic, projectStageOfTopic, topicOfCodeTask, yourTurnTask, type CardTheory, type TopicStep } from '../core/dmTopicSteps'
import { splitComments } from '../core/annotated'
import { KIND_NAMES } from '../core/dmClass'
import { Prose } from './Prose'
import { ExampleBlock } from './PracticeBook'
import { tasksOf } from '../data/practiceBook'
import { useTheoryOnly, setTheoryOnly } from './dmTheoryOnlyStore'
import { GeneratorList, GeneratorTask } from './DmGenerators'
import { CodeCardScope, DmCodeView, useCodeProgress, useDmCode } from './DmCode'
import { ProjectCard, ProjectHead, ProjectHome } from './DmProject'
import { openVerifyKeys } from './VerifyKeys'
import { useDmProject, useProjectProgress } from './dmProjectStore'
import { PROJECT_STAGES, projectTasksOfTopic, stageOf, stageTaskIds, type TopicProjectTask } from '../core/dmProject'
import { chapterOfSection, type DmCodeBook } from '../core/dmCode'
import { DmMistakes } from './DmMistakes'
import { DmSprint } from './DmSprint'
import { MISTAKES_HASH, mistakeIds } from '../core/dmMistakes'

type CoursePart = CourseChapter
// its texts and figures come only when the address asks for them
const DmTheory = lazy(() => import('./DmTheory'))
const NO_SECTIONS: DmCodeBook['sections'] = []
const LEVEL_NOTE: Record<DmCard['level'], string> = { 'Exam+': 'Most exam points', Core: 'Core idea', Basic: 'Background' }

export const closeCourse = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** A Code-tab example on the card: runnable, each line's `# comment` as a note beside it (under it where the column is narrow). */
function CardExample({ example }: { example: PracticeExampleCell }) {
  const block = useMemo(() => (example.notes ? example : { ...example, ...splitComments(example.code) }), [example])
  return (
    <>
      <ExampleBlock key={block.id} block={{ ...block, sees: undefined }} />
      {example.sees && <p className="dc-sees"><b>You will see: </b><Prose text={example.sees} /></p>}
    </>
  )
}

/**
 * "In Python": the topic's example; with a Code task on screen, what that task needs from the Code chapter instead (its note
 * and example), so the card never says the same thing twice.
 */
function CodeTheory({ items }: { items: CardTheory[] }) {
  const table = items.some((i) => i.kind === 'example' && /\bcustomers\b/.test(i.block.code))
  return (
    <section data-testid="card-code">
      <h3 className="mk-h3">In Python</h3>
      {table && <p className="mk-muted dc-table"><code>customers</code> is the table of the code tasks: yearly spend of wholesale customers on six kinds of goods.</p>}
      {items.map((i) =>
        i.kind === 'example' ? (
          i.folded ? (
            <details key={i.key} className="dc-deeper" data-testid="card-more-example">
              <summary>Another example: {i.block.title}</summary>
              <CardExample example={i.block} />
            </details>
          ) : (
            <CardExample key={i.key} example={i.block} />
          )
        ) : (
          <div key={i.key} className="dc-codenote" data-testid="card-note">
            <p><Prose text={i.block.text} /></p>
            {i.block.trap && <p className="mk-warn dc-trap"><Prose text={i.block.trap} /></p>}
          </div>
        ),
      )}
    </section>
  )
}

function Card({ card, bare = false, code = [], yourTurn = null }: { card: DmCard; bare?: boolean; code?: CardTheory[]; yourTurn?: { href: string; open: (e: React.MouseEvent) => void } | null }) {
  // the example: its first line sets it up, lines that start "1." are steps
  const [intro, ...rest] = card.example
  const isStep = (l: string) => /^\d+\.\s/.test(l)
  return (
    <article className={bare ? 'dc-card dc-bare' : 'mk-card dc-card'} data-testid="course-card" data-card={card.id}>
      <div className="dc-cardhead">
        <span className={`mk-tag dc-level`} data-level={card.level} title={LEVEL_NOTE[card.level]}>{card.level}</span>
        <span className="mk-muted">{LEVEL_NOTE[card.level]}</span>
      </div>
      <p className="dc-lead">{card.oneLine}</p>
      {card.plain && (
        <div className="dc-plain" data-testid="card-plain">
          {card.plain.map((b, i) =>
            typeof b === 'string' ? (
              <p key={i}><Rich text={b} /></p>
            ) : (
              <div key={i} className="mk-tablewrap">
                <table className={b.rows.some((r) => r.length > 3) ? 'dc-table-plain dc-table-wide' : 'dc-table-plain'}>
                  <tbody>
                    {b.rows.map((r, j) =>
                      r.length === 1 ? (
                        <tr key={j} className="dc-group"><th colSpan={2} scope="rowgroup">{r[0]}</th></tr>
                      ) : (
                        <tr key={j}>{r.map((c, k) => <td key={k}><Rich text={c} /></td>)}</tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            ),
          )}
        </div>
      )}
      {card.figure && <Figure key={card.figure.src} src={card.figure.src} alt={card.figure.caption} caption={card.figure.caption} note={card.figure.see} testid="card-figure" />}
      {!card.fold && (
        <>
          <h3 className="mk-h3">Formula or rule</h3>
          <pre className="dc-formula">{card.formula.join('\n')}</pre>
        </>
      )}

      <h3 className="mk-h3">Worked example</h3>
      <p className="dc-ex"><Rich text={intro} /></p>
      {rest.length > 0 && (
        <ul className="dc-steps">
          {rest.map((l, i) => (isStep(l) ? <li key={i} className="dc-step"><Rich text={l} /></li> : <li key={i} className="dc-note"><Rich text={l} /></li>))}
        </ul>
      )}
      {card.fold && (
        <details className="dc-deeper" data-testid="card-fold">
          <summary>{card.fold.summary}</summary>
          <pre className="dc-formula">{card.formula.join('\n')}</pre>
          <ul className="dc-steps">
            {card.fold.steps.map((l, i) => <li key={i} className={isStep(l) ? 'dc-step' : 'dc-note'}><Rich text={l} /></li>)}
          </ul>
        </details>
      )}
      {code.length > 0 && <CodeTheory items={code} />}
      <h3 className="mk-h3">Exam trap</h3>
      <p className="mk-warn dc-trap" data-testid="course-trap"><Rich text={card.trap} /></p>
      {card.remember.length > 0 && (
        <details className="dc-deeper" data-testid="course-remember">
          <summary>Go deeper: what to remember</summary>
          <ul className="dc-remember">{card.remember.map((r, i) => <li key={i}><Rich text={r} /></li>)}</ul>
        </details>
      )}
      {yourTurn && (
        <a className="btn btn-primary dc-yourturn" href={yourTurn.href} onClick={yourTurn.open} data-testid="your-turn">
          Your turn: write it in Code <ArrowRight size={14} />
        </a>
      )}
    </article>
  )
}

interface Answer {
  picked: number | boolean | null
  checked: boolean
}
/** The step header and the level tag read a practice task cell; a question has only the id and the level of it. */
const cellOf = (q: BankQuestion) => ({ kind: 'task', id: q.id, title: '', level: q.level }) as PracticeTaskCell
const BLANK: Answer = { picked: null, checked: false }

/** One question on its own screen: pick, press Check, then see which was right and why. */
function QuestionView({ q, n, total, st, onChange, onCheck }: { q: BankQuestion; n: number; total: number; st: Answer; onChange: (a: Answer) => void; onCheck: (right: boolean) => void }) {
  const order = useMemo(() => optionOrder(q, 1), [q])
  const { picked, checked } = st
  const essay = q.kind === 'essay'
  const right = q.kind === 'tf' ? typeof picked === 'boolean' && picked === q.answer : q.kind === 'mcq' && typeof picked === 'number' ? q.options?.[order[picked]]?.right === true : false
  const opts = q.kind === 'mcq' ? order.map((oi, pos) => ({ o: q.options![oi], pos })) : []
  const done = checked
  const check = (e: React.MouseEvent) => {
    // a double click is one Check; Check on a checked question does nothing
    if (e.detail > 1 || checked) return
    onChange({ picked, checked: true })
    onCheck(essay ? true : right)
  }
  const pick = (v: number | boolean) => !checked && onChange({ picked: v, checked: false })
  return (
    <div className="mk-card dc-q" data-testid="course-question" data-q={q.id} data-state={!done ? 'open' : essay ? 'shown' : right ? 'right' : 'wrong'}>
      <p className="mk-muted dc-qn">
        Question {n} of {total}{q.calc ? ' · calculation' : ''}{' '}
        <LevelTag task={cellOf(q)} />
      </p>
      <QuestionStem q={q} />

      {q.kind === 'mcq' && !done && (
        <div className="mk-opts" role="group" aria-label="Options">
          {opts.map(({ o, pos }) => (
            <button key={pos} type="button" className="mk-opt" aria-pressed={picked === pos} data-testid="course-option" onClick={() => pick(pos)}>
              <span className="mk-letter">{L(pos)}</span>
              <span className="mk-opttext"><Rich text={o.text} /></span>
            </button>
          ))}
        </div>
      )}
      {q.kind === 'mcq' && done && (
        <ul className="mk-ropts" data-testid="course-review">
          {opts.map(({ o, pos }) => (
            <li key={pos} data-right={o.right || undefined} data-mine={picked === pos || undefined}>
              <span className="mk-letter">{L(pos)}</span>
              <div>
                <span className="mk-opttext"><Rich text={o.text} /></span>
                <div className="mk-marks">
                  {picked === pos && <span className="mk-mark">Your answer</span>}
                  {o.right && <span className="mk-mark right"><Check size={11} /> Right</span>}
                </div>
                <p className="mk-owhy"><Rich text={o.why} /></p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {q.kind === 'tf' && !done && (
        <div className="mk-opts mk-tf" role="group" aria-label="True or false">
          <button type="button" className="mk-opt" aria-pressed={picked === true} data-testid="course-option" onClick={() => pick(true)}>True</button>
          <button type="button" className="mk-opt" aria-pressed={picked === false} data-testid="course-option" onClick={() => pick(false)}>False</button>
        </div>
      )}
      {q.kind === 'tf' && done && (
        <p className="mk-ans" data-testid="course-review">You said <b>{picked ? 'True' : 'False'}</b>. The statement is <b>{q.answer ? 'true' : 'false'}</b>.</p>
      )}

      {essay && done && (
        <div className="mk-essayreview" data-testid="course-review">
          <h4>Model answer</h4>
          <p className="mk-essaytext">{q.modelAnswer}</p>
          {q.rubric && q.rubric.length > 0 && (
            <>
              <h4>A good answer covers</h4>
              <ul className="dc-remember">{q.rubric.map((r, i) => <li key={i}><Rich text={r} /></li>)}</ul>
            </>
          )}
        </div>
      )}

      <div className="task-actions dc-actions">
        {!done && (
          <button type="button" className="btn btn-primary" disabled={!essay && picked === null} onClick={check} data-testid={essay ? 'course-show' : 'course-check-btn'}>
            {essay ? 'Show the model answer' : 'Check'}
          </button>
        )}
        {done && !essay && (
          <p className={`dc-verdict ${right ? 'right' : 'wrong'}`} data-testid="course-verdict" role="status">
            {right ? <><Check size={14} /> Right.</> : <><X size={14} /> Not quite.</>}
          </p>
        )}
        {done && <button type="button" className="btn btn-ghost" onClick={() => onChange(BLANK)}>Try again</button>}
      </div>
      {done && q.why && <p className="mk-why" data-testid="course-why"><b>Why: </b><Rich text={q.why} /></p>}
    </div>
  )
}

type FlatTopic = CoursePart['topics'][number] & { part: CoursePart }

/** A question as a chip of the step header: the level and, for a pick-one, its type icon. */
const questionCell = (q: BankQuestion) => ({ kind: 'task', id: q.id, title: '', level: q.level, ...(q.kind === 'essay' ? {} : { choice: [] }) }) as unknown as PracticeTaskCell
const keyOf = (s: TopicStep) => `${s.kind}:${s.id}`

/** The Whole project's tasks that belong to the topic: each opens in its stage, and the stage page leads back here. */
function ProjectRow({ tasks, topic }: { tasks: TopicProjectTask[]; topic: string }) {
  const solved = useProjectProgress((p) => p.solved)
  return (
    <div className="ps-coderow" data-testid="project-row">
      <span className="ps-code-name">
        <Target size={13} aria-hidden="true" /> Project
      </span>
      <div className="ps-chips">
        {tasks.map((t, i) => {
          const ok = solved.includes(t.id)
          return (
            <a key={t.id} className="ps-chip" data-task={t.id} data-solved={ok || undefined} href={courseHash({ course: 'dm', project: t.stage.id, t: t.t, from: topic })} title={`Stage ${t.stage.n}, ${t.stage.title}: ${t.title}`} aria-label={`Project ${i + 1}: ${t.title}, stage ${t.stage.n}${ok ? ', solved' : ''}`}>
              {i + 1}
              <span className="ps-chip-kind">Stage {t.stage.n}</span>
              {ok && <Check size={11} strokeWidth={3} />}
            </a>
          )
        })}
      </div>
    </div>
  )
}

/** The topic page: the card on the left; on the right its questions, Code tasks and calculation, In class / At home / Test (src/core/dmTopicSteps.ts). */
function TopicSteps({ bank, cur, qs, prev, next, route, codeBook, projectBook }: { projectBook: DmCodeBook | null; bank: ExamBank; cur: FlatTopic; qs: BankQuestion[]; prev: FlatTopic | null; next: FlatTopic | null; route: CourseRoute; codeBook: DmCodeBook | null }) {
  const progress = useDmProgress()
  const codeSolved = useCodeProgress((p) => p.solved)
  const theoryOnly = useTheoryOnly()
  const [split, setSplit] = useStepSplit()
  const grid = useRef<HTMLDivElement>(null)
  const taskBox = useRef<HTMLDivElement>(null)
  const ids = useMemo(() => qs.map((q) => q.id), [qs])
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [exampleOpen, setExampleOpen] = useState(false)
  const gens = generatorsForTopic(cur.topic.id)
  const code = useMemo(() => (codeBook ? codeTasksOfTopic(codeBook.sections, cur.topic.id) : []), [codeBook, cur.topic.id])
  const taskById = useMemo(() => new Map((codeBook?.sections ?? []).flatMap((s) => tasksOf(s)).map((t) => [t.id, t])), [codeBook])
  const plan = useMemo(() => planTopic(qs.map((q) => ({ id: q.id, level: q.level })), code, gens.map((g) => g.id)), [qs, code]) // eslint-disable-line react-hooks/exhaustive-deps
  const steps = plan.steps
  const total = steps.length
  const keys = steps.map(keyOf)

  /** The step an address asks for, or null when it asks for none (or for Code tasks that have not loaded yet). */
  const fromRoute = (r: CourseRoute): string | null => {
    if (r.gen && gens.some((g) => g.id === r.gen)) return `calc:${r.gen}`
    if (r.code) {
      const hit = r.t ? code.find((c) => c.chapter === r.code && c.t === r.t) : code.find((c) => c.chapter === r.code)
      return hit ? `code:${hit.id}` : null
    }
    if (r.q && qs.length) return `question:${qs[Math.min(r.q, qs.length) - 1].id}`
    return null
  }
  // the first step in walking order (easiest first) not solved yet; all solved: the first
  const firstStep = (): string | null => {
    const open = steps.findIndex((s) => s.kind !== 'calc' && !(s.kind === 'question' ? isRight(progress[s.id]) : codeSolved.includes(s.id)))
    return total ? keys[Math.max(0, open)] : null
  }
  // the first step depends on the Code files (a Code task leads): only an address of a question or a calculation is known before them
  const waiting = !codeBook && !(route.q && qs.length) && !route.gen
  const [cursor, setCursor] = useState<string | null>(() => (waiting ? null : (fromRoute(route) ?? firstStep())))
  useEffect(() => {
    if (cursor === null && !waiting) setCursor(fromRoute(route) ?? firstStep())
  }, [waiting, codeBook]) // eslint-disable-line react-hooks/exhaustive-deps
  // only a change of the address moves the step: a re-render of the app around the page must not undo a press
  const routeKey = `${route.q}|${route.gen}|${route.seed}|${route.code}|${route.t}`
  const seen = useRef(routeKey)
  useEffect(() => {
    if (seen.current === routeKey) return
    seen.current = routeKey
    const k = fromRoute(route)
    if (k) {
      setCursor(k)
      if (!route.code) beforeTurn.current = undefined
    } else if (beforeTurn.current !== undefined && !route.code) {
      // Back from the Code tab: an address of the topic alone puts the card back with what was beside it
      setCursor(beforeTurn.current && !beforeTurn.current.startsWith('code:') ? beforeTurn.current : (steps.find((s) => s.kind !== 'code') ? keyOf(steps.find((s) => s.kind !== 'code')!) : null))
      beforeTurn.current = undefined
    }
  }, [routeKey, codeBook]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Your turn" on the card: the step before it, for Back to return to the card
  const beforeTurn = useRef<string | null | undefined>(undefined)
  const turn = yourTurnTask(code)
  const yourTurn = turn
    ? {
        href: courseHash({ course: 'dm', topic: cur.topic.id, code: turn.chapter, t: turn.t }),
        open: (e: React.MouseEvent) => {
          // a modified click opens the link in a new tab as usual
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
          // the card (and this link) is gone before the browser would follow it: the history entry is made here, so Back returns
          e.preventDefault()
          location.hash = courseHash({ course: 'dm', topic: cur.topic.id, code: turn.chapter, t: turn.t })
          beforeTurn.current = cursor
          // the way into the code: the tasks column comes back; the step moves here too, the address may not change
          setTheoryOnly(false)
          setCursor(`code:${turn.id}`)
        },
      }
    : null

  const at = cursor === 'end' ? total : Math.max(0, cursor ? keys.indexOf(cursor) : 0)
  const step = cursor !== null && at < total ? steps[at] : null
  const addressOf = (s: TopicStep | null) =>
    !s ? courseHash({ course: 'dm', topic: cur.topic.id }) : s.kind === 'question' ? courseHash({ course: 'dm', topic: cur.topic.id, q: s.q }) : s.kind === 'calc' ? courseHash({ course: 'dm', topic: cur.topic.id, gen: s.id }) : courseHash({ course: 'dm', topic: cur.topic.id, code: s.code!.chapter, t: s.code!.t })
  const to = (i: number) => {
    const n = Math.max(0, Math.min(i, total))
    setCursor(n < total ? keys[n] : 'end')
    history.replaceState(null, '', addressOf(n < total ? steps[n] : null))
    taskBox.current?.scrollTo({ top: 0 })
  }
  const goTopic = (t: FlatTopic) => {
    location.hash = courseHash({ course: 'dm', topic: t.topic.id })
  }
  const nextSection = next ? { title: next.title, go: () => goTopic(next) } : null
  const nav: StepNav = { index: at, back: () => to(at - 1), forward: () => to(at + 1), to, nextSection }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (theoryOnly || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      e.preventDefault()
      if (e.key === 'ArrowLeft' && at > 0) to(at - 1)
      if (e.key === 'ArrowRight' && at < total) to(at + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    writeLastPractice('dm', cur.topic.id)
    writeLast({ topic: cur.topic.id, title: cur.title, ids })
  }, [cur, ids])

  const chapter = partOfTopic(bank, cur.topic.id)!
  const lastOfChapter = !next || next.part.id !== cur.part.id
  const cells = steps.map((s) => (s.kind === 'question' ? questionCell(qs[s.q! - 1]) : s.kind === 'code' ? (taskById.get(s.id) ?? ({ kind: 'task', id: s.id, title: s.id }) as PracticeTaskCell) : ({ kind: 'task', id: s.id, title: generatorById(s.id)?.title ?? s.id }) as PracticeTaskCell))
  const solved = steps.map((s) => (s.kind === 'question' ? isRight(progress[s.id]) : s.kind === 'code' ? codeSolved.includes(s.id) : false))
  const stage = stageOf(projectStageOfTopic(cur.topic.id))
  const projectTasks = useMemo(() => (projectBook ? projectTasksOfTopic(projectBook.sections, cur.topic.id) : []), [projectBook, cur.topic.id])
  const makeHeader = (children?: React.ReactNode) =>
    total > 0 ? (
      <StepHeader
        title={cur.title}
        index={at}
        tasks={cells}
        solved={solved}
        numbers={steps.map((s) => s.n)}
        position={step && step.kind !== 'question' ? `${step.kind === 'code' ? 'Code' : 'Calc'} ${step.n} of ${steps.filter((s) => s.kind === step.kind).length}` : `${step?.n ?? qs.length} / ${qs.length}`}
        types
        onTask={to}
        nav={nav}
        groups={{
          inClass: plan.inClass,
          hideEmpty: true,
          codeKind: (i) => (steps[i]?.code ? KIND_NAMES[steps[i].code.kind] : undefined),
          calcTitle: (i) => (steps[i]?.kind === 'calc' ? (generatorById(steps[i].id)?.title ?? steps[i].id) : undefined),
          homeRow: projectTasks.length > 0 ? <ProjectRow tasks={projectTasks} topic={cur.topic.id} /> : undefined,
          onTest: topicHasTest(bank, cur.topic.id) ? () => (location.hash = courseHash({ course: 'dm', test: cur.topic.id })) : undefined,
          homeExtra: stage && projectTasks.length === 0 ? (
            <a className="ps-extra" href={courseHash({ course: 'dm', project: stage.id })} data-testid="group-project" title={`Where this topic is used in the Whole project: ${stage.title}`}>
              <Target size={13} aria-hidden="true" /> Project: stage {stage.n}
            </a>
          ) : undefined,
        }}
      >
        {children}
      </StepHeader>
    ) : null
  const codeOn = !theoryOnly && step?.kind === 'code'
  const header = codeOn || cursor === null ? null : makeHeader()
  const cardCode = useMemo((): CardTheory[] => {
    return codeBook ? cardTheory(codeBook.sections, cur.topic.id, codeOn && step ? step.id : null) : []
  }, [codeOn, codeBook, step?.id, cur.topic.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // a Code task the learner picks scrolls the card to its Python part; on any other step it stays where the learner left it.
  // The task a topic opens on by itself does not: the theory is read from its first line
  const cardBox = useRef<HTMLDivElement>(null)
  const openedOn = useRef<string | null>(route.code ? '' : null)
  const toCode = () => {
    const box = cardBox.current
    const at = box?.querySelector('[data-testid="card-code"]')
    if (!box || !at) return
    // the card's layout may still settle as it scrolls: correct until the heading is where it should be
    for (let i = 0; i < 6; i++) {
      const off = at.getBoundingClientRect().top - box.getBoundingClientRect().top - 8
      const before = box.scrollTop
      box.scrollTop += off
      if (Math.abs(off) < 2 || box.scrollTop === before) break
    }
  }
  // pictures and fonts that arrive late move the Python part: keep it in place for a few seconds, until the learner takes over
  useEffect(() => {
    if (!step) return // still loading: not the learner's choice
    if (openedOn.current === null) openedOn.current = keyOf(step)
    if (openedOn.current === keyOf(step)) return
    openedOn.current = ''
    const box = cardBox.current
    const article = box?.querySelector('[data-testid="course-card"]')
    if (!codeOn || !box || !article) return
    const took = ['wheel', 'pointerdown', 'touchstart', 'keydown']
    const watch = new ResizeObserver(() => toCode())
    const stop = () => watch.disconnect()
    took.forEach((e) => box.addEventListener(e, stop, { passive: true }))
    toCode()
    watch.observe(article)
    const end = setTimeout(stop, 5000)
    return () => {
      stop()
      clearTimeout(end)
      took.forEach((e) => box.removeEventListener(e, stop))
    }
  }, [codeOn, step?.id, !!codeBook]) // eslint-disable-line react-hooks/exhaustive-deps
  const cardBody = (
    <>
      <a className="mk-link dc-crumb" href={courseHash({ course: 'dm', chapter: cur.part.id })} data-testid="topic-chapter">{cur.part.name}: overview</a>
      <h3 className="ps-card-title">{cur.title}</h3>
      {cur.card ? <Card card={cur.card} bare code={cardCode} yourTurn={yourTurn} /> : <p className="mk-note">This topic has no study card yet; the questions still work.</p>}
      {gens.length > 0 && (
        <div className="dc-practice" data-testid="gen-practice">
          <h3 className="mk-h3">Practice the calculation</h3>
          <ul className="dc-remember">
            {gens.map((g) => <li key={g.id}><a href={courseHash({ course: 'dm', topic: cur.topic.id, gen: g.id })} data-gen-link={g.id}>{g.title}</a> <span className="mk-muted">new numbers each time</span></li>)}
          </ul>
        </div>
      )}
    </>
  )
  const card = <CodeCardScope sections={codeBook?.sections ?? NO_SECTIONS}>{cardBody}</CodeCardScope>
  const topicNav = (
    <div className="ps-nav">
      {prev && <button type="button" className="btn" onClick={() => goTopic(prev)} data-testid="step-prev"><ArrowLeft size={14} /> Prev topic</button>}
      {next && <button type="button" className="btn btn-primary" onClick={() => goTopic(next)} data-testid="step-next">Next topic <ArrowRight size={14} /></button>}
    </div>
  )
  const plain = (extra?: React.ReactNode) => (
    <div className="ps-head" data-testid="step-header">
      <div className="ps-row">
        <h2 className="m-0 text-base font-semibold" data-testid="step-title">{cur.title}</h2>
        {extra}
        {topicNav}
      </div>
    </div>
  )

  if (theoryOnly)
    return (
      <div className="ps-fill" data-testid="dm-steps" data-theory-only>
        <section className="ps-section" data-section={cur.topic.id}>
          <div className="ps-grid" data-theory-only>
            {plain(<button type="button" className="btn" onClick={() => setTheoryOnly(false)} data-testid="theory-only-off">Show tasks</button>)}
            <div className="ps-card" data-open data-testid="topic-card">{card}</div>
          </div>
        </section>
      </div>
    )
  const finished = cursor === 'end'
  const countable = steps.map((s, i) => ({ s, ok: solved[i] })).filter((x) => x.s.kind !== 'calc')
  return (
    <div className="ps-fill" data-testid="dm-steps">
      <section className="ps-section" data-section={cur.topic.id}>
        <div ref={grid} className="ps-grid dc-grid" style={{ '--ps-split': split } as CSSProperties}>
          <SplitHandle grid={grid} split={split} onSplit={setSplit} />
          {!codeOn && (header ?? plain())}
          <ExampleButton
            open={exampleOpen}
            noun="theory card"
            onToggle={() => {
              setExampleOpen(!exampleOpen)
              // a phone: the card opens at its Python part
              if (!exampleOpen && codeOn) setTimeout(() => cardBox.current?.querySelector('[data-testid="card-code"]')?.scrollIntoView({ block: 'start' }), 50)
            }}
          />
          <div className="ps-card" ref={cardBox} data-open={exampleOpen || undefined} data-testid="topic-card">{card}</div>
          {step?.kind === 'calc' && (
            <div className="ps-task" ref={taskBox}>
              <GeneratorTask key={`${step.id}:${route.gen === step.id ? (route.seed ?? '') : ''}`} id={step.id} seed={route.gen === step.id ? route.seed : null} topic={cur.topic.id} topicTitle={(id) => id} />
            </div>
          )}
          {total === 0 && (
            <div className="ps-task" ref={taskBox}>
              {codeBook === null ? (
                <p className="mk-muted" data-testid="course-loading">Loading the tasks…</p>
              ) : (
                <p className="mk-card dc-soon" data-testid="course-noquestions">Theory only: this topic has no tasks yet. Read the card, then go on to the next topic or try the <a href={mockHash({ course: 'dm' })}>mock exam</a>.</p>
              )}
            </div>
          )}
          {step?.kind === 'question' && (
            <div className="ps-task" ref={taskBox}>
              <QuestionView
                key={step.id}
                q={qs[step.q! - 1]}
                n={step.q!}
                total={qs.length}
                st={answers[step.id] ?? BLANK}
                onChange={(a) => setAnswers((m) => ({ ...m, [step.id]: a }))}
                onCheck={(right) => recordDm(step.id, right)}
              />
            </div>
          )}
          {cursor === null && total > 0 && <div className="ps-task"><p className="mk-muted" data-testid="course-loading">Loading the tasks…</p></div>}
          {finished && (
            <div className="ps-task dc-finish">
              <FinishCard
                unit="topic"
                solved={solvedIn(countable.map((x) => x.s.id), countable.filter((x) => x.ok).map((x) => x.s.id))}
                total={countable.length}
                nextSection={nextSection}
                onUnsolved={() => to(Math.max(0, steps.findIndex((s, i) => s.kind !== 'calc' && !solved[i])))}
                onAll={() => (location.hash = courseHash({ course: 'dm' }))}
              />
              <div className="dc-tests" data-testid="finish-tests">
                {topicHasTest(bank, cur.topic.id) && <a className="btn" href={courseHash({ course: 'dm', test: cur.topic.id })} data-testid="topic-test">Test this topic</a>}
                {chapterHasTest(bank, chapter) && <a className={`btn${lastOfChapter ? ' btn-primary' : ''}`} href={courseHash({ course: 'dm', test: chapter })} data-testid="chapter-test">Test this chapter</a>}
              </div>
            </div>
          )}
          {/* a Code task: the chapter's own view (the editor) in the same grid, under this topic's header; the card stays */}
          {codeBook && codeOn && step?.code &&
            [step.code.chapter].map((ch) => {
              const section = codeBook.sections.find((s) => chapterOfSection(s.id) === ch)
              if (!section) return null
              return (
                <DmCodeView
                  key={ch}
                  hosted
                  sections={codeBook.sections}
                  section={section}
                  t={step.code!.t}
                  tabs={null}
                  header={(head) => makeHeader(head)}
                  onForward={() => to(at + 1)}
                  address={(t) => courseHash({ course: 'dm', topic: cur.topic.id, code: ch, t })}
                  nextChapter={null}
                  onAll={() => (location.hash = courseHash({ course: 'dm' }))}
                />
              )
            })}
        </div>
      </section>
    </div>
  )
}

function PartList({ bank, parts }: { bank: ExamBank; parts: CoursePart[] }) {
  const progress = useDmProgress()
  return (
    <div data-testid="course-parts">
      {parts.map((p) => (
        <section key={p.id} className="dc-part" data-part={p.id}>
          <h2 className="mk-h2"><a href={courseHash({ course: 'dm', chapter: p.id })} data-testid="list-chapter" data-chapter={p.id}>{p.name}</a> <span className="mk-muted">{p.topics.length} topic{p.topics.length === 1 ? '' : 's'}</span></h2>
          <ul className="dc-topics">
            {p.topics.map((t) => {
              const done = t.ids.filter((id) => isRight(progress[id])).length
              return (
                <li key={t.topic.id}>
                  <a className="dc-topic" href={courseHash({ course: 'dm', topic: t.topic.id })} data-topic={t.topic.id} data-complete={(t.questions > 0 && done === t.questions) || undefined}>
                    <span className="dc-ttitle">{t.title}</span>
                    <span className="dc-tmeta">
                      {t.card && <span className="mk-tag dc-level" data-level={t.card.level}>{t.card.level}</span>}
                      <span className="mk-muted" data-testid="topic-count">{t.questions ? `${done} / ${t.questions} answered` : 'questions coming'}</span>
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
          {chapterHasTest(bank, p.id) ? (
            <a className="btn dc-ctest" href={courseHash({ course: 'dm', test: p.id })} data-testid="list-chapter-test" data-chapter={p.id}>Test this chapter</a>
          ) : (
            <p className="mk-muted">Chapter test: questions coming.</p>
          )}
        </section>
      ))}
    </div>
  )
}

export default function DmCourse({ route }: { route: CourseRoute }) {
  const [bank, setBank] = useState<ExamBank | null | undefined>(undefined)
  const main = useRef<HTMLDivElement>(null)
  const progress = useDmProgress()
  useEffect(() => {
    let live = true
    loadPublicBank('dm').then((b) => live && setBank(b), () => live && setBank(null))
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
  }, [route.topic, route.test, route.chapter])

  const parts = useMemo(() => (bank ? courseParts(bank, DM_CARDS, CARD_TOPIC).map((p) => ({ ...p, topics: p.topics.map((t) => ({ ...t, ids: topicQuestions(bank, t.topic.id).map((q) => q.id) })) })) : []), [bank])
  const flat = useMemo(() => parts.flatMap((p) => p.topics.map((t) => ({ ...t, part: p }))), [parts])
  const test = route.test ?? null
  const chapterIds = useMemo(() => (bank ? [...new Set(bank.topics.flatMap((t) => t.part ?? []))] : []), [bank])
  const codeBook = useDmCode(chapterIds)
  // an old Code tab address (`&code=<chapter>&t=<n>`) opens the topic of that task, the task on screen; with no task number
  // the address's own topic, else the chapter's first topic that has Code tasks. A chapter without tasks is ignored, as before.
  const codeTopicId = useMemo(() => {
    if (!route.code || test || !codeBook || !codeBook.sections.some((s) => chapterOfSection(s.id) === route.code)) return null
    return (route.t ? topicOfCodeTask(codeBook.sections, route.code, route.t) : null) ?? route.topic ?? firstCodeTopic(codeBook.sections, route.code)
  }, [route.code, route.t, route.topic, test, codeBook])
  const topicId = codeTopicId ?? route.topic
  const at = topicId ? flat.findIndex((t) => t.topic.id === topicId) : -1
  const cur = at >= 0 ? flat[at] : null
  // a chapter's overview: an address of its own, a topic or a test on it wins
  const chapterPage = !cur && !test && route.chapter ? (parts.find((p) => p.id === route.chapter) ?? null) : null
  const qs = useMemo(() => (bank && cur ? topicQuestions(bank, cur.topic.id) : []), [bank, cur])
  const unmapped = useMemo(() => (bank ? checkMap(bank, DM_CARDS, CARD_TOPIC).badCards.length : 0), [bank])
  const theoryOnly = useTheoryOnly()
  const projectBook = useDmProject()
  const fromTopic = route.from ? flat.find((t) => t.topic.id === route.from) : undefined
  const projectStages = useMemo(() => (projectBook && projectBook.sections.length ? PROJECT_STAGES.map((s) => ({ id: s.id, n: s.n, title: s.title, ids: stageTaskIds(projectBook.sections, s.id) })) : null), [projectBook])
  // the Whole project chapter: a stage of the address, else none
  // (on the short address `#project=dm&stage=<id>` a stage that does not exist opens stage 1; on the long one it is said, below)
  const projectHome = !!route.projectHome && !route.project && !test
  const projectStage = test ? null : route.projectHome ? (route.project ? (stageOf(route.project) ?? PROJECT_STAGES[0]) : null) : route.project ? stageOf(route.project) : null
  const projectSection = projectStage && projectBook ? (projectBook.sections.find((s) => s.id === `code-${projectStage.id}`) ?? null) : null
  // what the rail shows: the project's structure on its pages (also an unknown stage), the generators on the calculation pages
  // (not a calculation inside a topic's tab: that keeps its topic lit), else the chapters
  const genPage = !!route.gen && !(route.topic && route.gen !== 'all' && (bank === undefined || cur))
  const railMode: RailMode = test ? 'study' : route.project || route.projectHome ? 'project' : genPage ? 'calc' : 'study'
  const overview = bank !== undefined && bank !== null && !cur && !test && !chapterPage && !route.gen && !route.code && !route.project && !route.projectHome && !route.sprint && !route.theory
  useEffect(() => {
    if (!overview || route.mistakes) return
    writeLastPractice('dm', null)
    writeLast({ topic: null, title: '', ids: [] })
  }, [overview, route.mistakes])

  const mistakes = mistakeIds(progress, flat).length
  const all = flat.reduce((n, t) => n + t.ids.length, 0)
  const allDone = flat.reduce((n, t) => n + t.ids.filter((id) => isRight(progress[id])).length, 0)
  const go = useMemo(() => {
    if (!flat.length) return null
    const solvedList = Object.keys(progress).filter((k) => isRight(progress[k]))
    // the topic left last comes first while it has a question not answered correctly, even if the only answers so far were wrong
    const lastTopic = flat.find((x) => x.topic.id === readLast()?.topic)
    const lastAt = lastTopic ? startIndex(lastTopic.ids, progress) : null
    const touched = lastTopic && lastAt !== null && lastTopic.ids.some((id) => !isRight(progress[id])) && lastTopic.ids.some((id) => progress[id])
    const t = touched ? { kind: 'continue' as const, sectionId: lastTopic.topic.id, taskNumber: lastAt + 1 } : continueTarget(flat.map((x) => ({ id: x.topic.id, taskIds: x.ids })), solvedList, null)
    if (!t) return null
    const topic = flat.find((x) => x.topic.id === t.sectionId)!
    const label = t.kind === 'start' ? `Start: ${topic.title}` : t.kind === 'continue' ? `Continue: ${topic.title} · question ${t.taskNumber}` : `All answered. Review from the start: ${topic.title}`
    return { kind: t.kind, href: courseHash({ course: 'dm', topic: t.sectionId, q: t.taskNumber }), label }
  }, [flat, progress])

  const stepping = (!!cur || !!projectStage) && !test
  const topicTitle = (id: string) => bank?.topics.find((t) => t.id === id)?.title.replace(/\$/g, '') ?? id
  return (
    <div className="mk-root dc-root" data-testid="course-page" data-step={stepping || undefined}>
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeCourse() }}>Quaera Lab</a>
        <span className="mk-muted">Course</span>
        <span className="mk-courses" role="group" aria-label="Page">
          <a className="mk-course" href={courseHash({ course: 'dm' })} aria-current="page">Data Mining</a>
        </span>
        <a className="mk-btn primary" href={mockHash({ course: 'dm' })} data-testid="dm-mock">Mock exam</a>
        <button type="button" className="mk-btn" onClick={() => openVerifyKeys('dm')} data-testid="verify-open" title="Check the answer key yourself, outside Lab">Verify the answer key</button>
        {overview && bank && <DmCoverageButton bank={bank} parts={parts} code={codeBook?.sections ?? null} project={projectBook?.sections ?? null} />}
        {cur && !test && <button type="button" className="mk-btn" aria-pressed={theoryOnly} onClick={() => setTheoryOnly(!theoryOnly)} data-testid="theory-only" title="Hide the tasks column on every topic: read before a class, or on a phone">Theory only</button>}
        {(cur || test || route.chapter || route.gen || route.code || route.project || route.projectHome || route.sprint || route.theory) && <a className="mk-link" href={courseHash({ course: 'dm' })} data-testid="course-all-topics">All topics</a>}
        <button type="button" className="mk-btn mk-close" onClick={closeCourse} aria-label="Close the course page" title="Close"><X size={16} /></button>
      </header>
      <div className="dc-body">
      {route.theory ? (
        <Suspense fallback={<p className="mk-wrap mk-muted">Loading the theory…</p>}>
          <DmTheory route={route} />
        </Suspense>
      ) : (<>
      {bank === undefined && <PracticeNav reserved={0} fallback={232}>{null}</PracticeNav>}
      {bank && <DmRail bank={bank} chapters={parts} progress={progress} chapter={chapterPage?.id ?? null} topic={test || projectStage ? null : (cur?.topic.id ?? null)} test={test} project={projectStage?.id ?? null} projectHome={projectHome} projectStages={projectStages} mode={railMode} gen={genPage ? route.gen : null} />}
      <div className="dc-main" ref={main}>
      {bank === undefined && <div className="dc-select"><select className="field w-full" aria-label="Go to topic" disabled /></div>}
      {bank && <DmSelect bank={bank} chapters={parts} chapter={chapterPage?.id ?? null} topic={test || projectStage ? null : (cur?.topic.id ?? null)} test={test} project={projectStage?.id ?? null} projectHome={projectHome} projectStages={projectStages} mode={railMode} gen={genPage ? route.gen : null} />}
      <div className="mk-wrap">
        {route.gen && !(route.topic && route.gen !== 'all' && (bank === undefined || cur)) ? (
          route.gen === 'all' ? <GeneratorList topicTitle={topicTitle} /> : <GeneratorTask key={`${route.gen}:${route.seed ?? ''}`} id={route.gen} seed={route.seed} topicTitle={topicTitle} />
        ) : bank === undefined ? (
          <p className="mk-muted">Loading the course…</p>
        ) : bank === null ? (
          <p className="mk-warn">The Data Mining questions could not be loaded. Reload the page, or try again with a network.</p>
        ) : route.sprint ? (
          <DmSprint print={route.print} />
        ) : route.mistakes ? (
          <DmMistakes bank={bank} topics={flat} at={route.at} View={QuestionView} />
        ) : test ? (
          <DmTestView bank={bank} chapters={parts} route={route} />
        ) : chapterPage ? (
          <DmOverview bank={bank} chapters={parts} part={chapterPage} progress={progress} />
        ) : projectStage && !projectBook ? (
          <p className="mk-muted">Loading the project…</p>
        ) : projectStage && projectSection ? (
          <DmCodeView
            key={projectStage.id}
            sections={projectBook!.sections}
            section={projectSection}
            t={route.t ?? null}
            tabs={null}
            project={
              <>
                {fromTopic && (
                  <a className="mk-link dc-back" href={courseHash({ course: 'dm', topic: fromTopic.topic.id })} data-testid="project-back">
                    <ArrowLeft size={14} aria-hidden="true" /> Back to the topic: {fromTopic.title}
                  </a>
                )}
                <ProjectHead sections={projectBook!.sections} stage={projectStage} />
              </>
            }
            address={(t) => courseHash({ course: 'dm', project: projectStage.id, t, from: route.from })}
            nextChapter={(() => {
              const nextStage = PROJECT_STAGES[projectStage.n]
              return nextStage ? { title: `Stage ${nextStage.n}: ${nextStage.title}`, go: () => (location.hash = courseHash({ course: 'dm', project: nextStage.id })) } : null
            })()}
            onAll={() => (location.hash = courseHash({ course: 'dm' }))}
          />
        ) : projectHome && !projectBook ? (
          <p className="mk-muted">Loading the project…</p>
        ) : projectHome && projectBook && projectBook.sections.length > 0 ? (
          <ProjectHome sections={projectBook.sections} />
        ) : projectHome ? (
          <p className="mk-warn">The project could not be loaded. Reload the page, or try again with a network.</p>
        ) : route.code && !codeBook ? (
          <p className="mk-muted">Loading the tasks…</p>
        ) : cur ? (
          <TopicSteps key={cur.topic.id} bank={bank} cur={cur} qs={qs} prev={at > 0 ? flat[at - 1] : null} next={at < flat.length - 1 ? flat[at + 1] : null} route={route} codeBook={codeBook} projectBook={projectBook} />
        ) : (
          <>
            <h1 className="mk-h1">Data Mining</h1>
            <p className="mk-muted">Study cards and self-check questions, topic by topic. Open a topic: its card on the left (idea, formula, worked example, the usual exam trap), its questions one per screen on the right, with no timer and no score. Each chapter ends with a short test; for a timed paper use the <a href={mockHash({ course: 'dm' })}>mock exam</a>.</p>
            <p className="mk-muted" data-testid="course-source">The questions are written from the course slides and lectures, in the format the lecturer described. <a href="/for-teachers/#verify-dm" target="_blank" rel="noopener" data-testid="course-verify">How the answers were checked</a>: every calculation re-computed in a Colab notebook you can run yourself.</p>
            <p className="mk-muted"><b>Exam+</b> topics carry the most exam points, <b>Core</b> are the ideas they build on, <b>Basic</b> is background.</p>
            {route.project && <p className="mk-warn" data-testid="course-unknown">There is no project stage “{route.project}”. Pick one below.</p>}
            {route.chapter && <p className="mk-warn" data-testid="course-unknown">There is no chapter “{route.chapter}” in this course. Pick one below.</p>}
            {route.topic && <p className="mk-warn" data-testid="course-unknown">There is no topic “{route.topic}” in this course. Pick one below, or press the big button.</p>}
            {unmapped > 0 && <p className="mk-warn">{unmapped} study card{unmapped === 1 ? '' : 's'} could not be matched to a topic.</p>}
            {go && (
              <a className="btn btn-primary ps-continue" href={go.href} data-testid="continue-big" data-kind={go.kind}>
                <span>{go.label}</span> <ArrowRight size={18} className="shrink-0" />
              </a>
            )}
            <div className="mk-row dc-actionsrow">
              <a className="mk-btn" href={courseHash({ course: 'dm', theory: '1' })} data-testid="list-theory"><span className="leading-tight">Theory in short<small className="block font-normal" style={{ fontSize: 11 }}>Nine chapters, about {SHORT_MINUTES} minutes: read before you test yourself</small></span></a>
              <a className="mk-btn primary" href={mockHash({ course: 'dm' })} data-testid="list-mock"><span className="leading-tight">Mock exam<small className="block font-normal" style={{ fontSize: 11 }}>10, 20 or 30 questions</small></span></a>
              <a className="mk-btn" href={courseHash({ course: 'dm', sprint: true })} data-testid="list-sprint"><span className="leading-tight">Exam sprint<small className="block font-normal" style={{ fontSize: 11 }}>Review in 30, 45 or 60 minutes</small></span></a>
              <a className="mk-btn dc-mistakes" href={MISTAKES_HASH} data-testid="list-mistakes" data-empty={!mistakes || undefined}><span className="leading-tight">My mistakes ({mistakes})<small className="block font-normal" style={{ fontSize: 11 }}>{mistakes ? 'Wrong and not put right yet' : 'Questions you get wrong are collected here'}</small></span></a>
              <a className="mk-btn" href={courseHash({ course: 'dm', test: 'pick' })} data-testid="list-mix">Test several chapters</a>
            </div>
            <div className="ps-progress dc-total" data-testid="course-progress">
              <div className="ps-bar" role="progressbar" aria-label="Questions answered correctly" aria-valuemin={0} aria-valuemax={all} aria-valuenow={allDone}><div style={{ width: `${all ? (100 * allDone) / all : 0}%` }} /></div>
              <span>{allDone} of {all} questions answered correctly</span>
            </div>
            <p className="mk-muted"><a href={courseHash({ course: 'dm', gen: 'all' })} data-testid="gen-entry">Calculation practice</a>: {GENERATORS.length} generators (scaling, association rules, SOM, Lie Factor, imputation) with new numbers every time.</p>
            {projectBook && projectBook.sections.length > 0 && <ProjectCard sections={projectBook.sections} />}
            <PartList bank={bank} parts={parts} />
          </>
        )}
      </div>
      </div>
      </>)}
      </div>
    </div>
  )
}
