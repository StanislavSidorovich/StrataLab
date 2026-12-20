// The Data Mining course page. `#course=dm` is All topics: the parts, how many questions of each are answered correctly, one big
// Start / Continue. `#course=dm&topic=<id>[&q=<n>]` is One by one, as on the DBMS practice page (the same header, split, chips and
// finish card from PracticeSteps.tsx): the topic's study card on the left, its questions one per screen on the right, each with Check,
// then the right answer and every option's why. No timer, no score; progress per question is kept in this browser
// (src/core/dmProgress.ts). Rules for the parts: src/core/dmCourse.ts.
// As on the DBMS exam page the chapters and topics are a list on the left (src/ui/DmNav.tsx, a select on a phone); a topic's
// calculations are tasks in its right column; chapter, topic and several-chapter tests are `&test=…` (src/ui/DmTest.tsx).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { continueTarget, solvedIn } from '../core/practiceSteps'
import { writeLastPractice } from '../core/practiceLast'
import { isRight, startIndex } from '../core/dmProgress'
import type { PracticeTaskCell } from '../data/practiceBook'
import { ExampleButton, FinishCard, LevelTag, SplitHandle, StepHeader, useStepSplit, type StepNav } from './PracticeSteps'
import { readLast, recordDm, useDmProgress, writeLast } from './dmProgressStore'
import { optionOrder, type BankQuestion, type ExamBank } from '../core/examBank'
import { courseFromHash, courseHash, type CourseRoute } from '../core/courseLink'
import { checkMap, courseParts, topicQuestions } from '../core/dmCourse'
import { mockHash } from '../core/mockLink'
import { chapterHasTest, partOfTopic, topicHasTest } from '../core/dmTest'
import { DmRail, DmSelect, type RailMode } from './DmNav'
import { PracticeNav } from './PracticeNav'
import { DmTestView } from './DmTest'
import { QuestionStem, Rich, LETTER as L, type CourseChapter } from './DmParts'
import { loadPublicBank } from '../data/examBanks'
import { CARD_TOPIC, DM_CARDS, type DmCard } from '../data/dmCards'
import { generatorsForTopic, GENERATORS } from '../core/dmGen'
import { GeneratorList, GeneratorTask } from './DmGenerators'
import { DmCodeView, useDmCode } from './DmCode'
import { ProjectCard, ProjectHead, ProjectHome } from './DmProject'
import { useDmProject } from './dmProjectStore'
import { PROJECT_STAGES, stageOf, stageTaskIds } from '../core/dmProject'
import { chapterOfSection } from '../core/dmCode'

type CoursePart = CourseChapter
const LEVEL_NOTE: Record<DmCard['level'], string> = { 'Exam+': 'Most exam points', Core: 'Core idea', Basic: 'Background' }

export const closeCourse = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function Card({ card, bare = false }: { card: DmCard; bare?: boolean }) {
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
      <h3 className="mk-h3">Formula or rule</h3>
      <pre className="dc-formula">{card.formula.join('\n')}</pre>

      <h3 className="mk-h3">Worked example</h3>
      <p className="dc-ex"><Rich text={intro} /></p>
      {rest.length > 0 && (
        <ul className="dc-steps">
          {rest.map((l, i) => (isStep(l) ? <li key={i} className="dc-step"><Rich text={l} /></li> : <li key={i} className="dc-note"><Rich text={l} /></li>))}
        </ul>
      )}
      <h3 className="mk-h3">Exam trap</h3>
      <p className="mk-warn dc-trap" data-testid="course-trap"><Rich text={card.trap} /></p>
      {card.remember.length > 0 && (
        <>
          <h3 className="mk-h3">Remember</h3>
          <ul className="dc-remember">{card.remember.map((r, i) => <li key={i}><Rich text={r} /></li>)}</ul>
        </>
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

/** Questions | Calculation… | Code: what the right column of a topic shows. `on`: 'questions', a generator id or 'code'. */
function TaskTabs({ gens, hasCode, on, pick }: { gens: ReturnType<typeof generatorsForTopic>; hasCode: boolean; on: string; pick: (id: string) => void }) {
  if (!gens.length && !hasCode) return null
  return (
    <div role="group" aria-label="Tasks of this topic" className="ps-switch dc-tabs">
      <button type="button" aria-pressed={on === 'questions'} onClick={() => pick('questions')} data-testid="tab-questions">Questions</button>
      {gens.map((g) => (
        <button key={g.id} type="button" aria-pressed={on === g.id} onClick={() => pick(g.id)} data-testid="tab-calc" data-calc={g.id} title={g.title}>
          Calculation{gens.length > 1 ? `: ${g.title.replace(/^Imputation: /, '')}` : ''}
        </button>
      ))}
      {hasCode && (
        <button type="button" aria-pressed={on === 'code'} onClick={() => pick('code')} data-testid="tab-code" title="Hands-on in Python: not asked on the exam">
          Code
        </button>
      )}
    </div>
  )
}

/** One topic, one by one: the card on the left, the questions on the right. Remounted (key) for each topic and each `&q=` in the address. */
function TopicSteps({ bank, cur, qs, prev, next, route, hasCode }: { bank: ExamBank; cur: FlatTopic; qs: BankQuestion[]; prev: FlatTopic | null; next: FlatTopic | null; route: CourseRoute; hasCode: boolean }) {
  const progress = useDmProgress()
  const [split, setSplit] = useStepSplit()
  const grid = useRef<HTMLDivElement>(null)
  const taskBox = useRef<HTMLDivElement>(null)
  const ids = useMemo(() => qs.map((q) => q.id), [qs])
  const total = qs.length
  const [index, setIndex] = useState(() => {
    if (!total) return 0
    if (route.q) return Math.min(route.q, total) - 1
    return startIndex(ids, progress) ?? 0
  })
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [exampleOpen, setExampleOpen] = useState(false)
  const gens = generatorsForTopic(cur.topic.id)
  // the calculation on screen instead of the questions; the address (`&gen=`) sets it, the tabs change it without a new history entry
  const genOf = (id: string | null | undefined) => (gens.some((g) => g.id === id) ? id! : null)
  const [calc, setCalc] = useState<string | null>(() => genOf(route.gen))
  // only a change of the address moves the tab: a re-render of the app around the page must not undo a press
  useEffect(() => {
    const follow = () => {
      const r = courseFromHash(location.hash)
      if (r?.topic === cur.topic.id) setCalc(genOf(r.gen))
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [cur.topic.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const toCalc = (id: string | null) => {
    setCalc(id)
    history.replaceState(null, '', courseHash({ course: 'dm', topic: cur.topic.id, gen: id, q: id || index >= total ? null : index + 1 }))
    taskBox.current?.scrollTo({ top: 0 })
  }
  const tabs = (gens.length > 0 || hasCode) && (
    <TaskTabs
      gens={gens}
      hasCode={hasCode}
      on={calc ?? 'questions'}
      pick={(id) => (id === 'code' ? (location.hash = courseHash({ course: 'dm', topic: cur.topic.id, code: cur.part.id })) : toCalc(id === 'questions' ? null : id))}
    />
  )
  const chapter = partOfTopic(bank, cur.topic.id)!
  const lastOfChapter = !next || next.part.id !== cur.part.id

  useEffect(() => {
    writeLastPractice('dm', cur.topic.id)
    writeLast({ topic: cur.topic.id, title: cur.title, ids })
  }, [cur, ids])
  // the address follows the question (replaced, not pushed: Back leaves the topic)
  const to = (i: number) => {
    const at = Math.max(0, Math.min(i, total))
    setIndex(at)
    history.replaceState(null, '', courseHash({ course: 'dm', topic: cur.topic.id, q: at < total ? at + 1 : null }))
    taskBox.current?.scrollTo({ top: 0 })
  }
  const goTopic = (t: FlatTopic) => {
    location.hash = courseHash({ course: 'dm', topic: t.topic.id })
  }
  const nextSection = next ? { title: next.title, go: () => goTopic(next) } : null
  const nav: StepNav = {
    index,
    back: () => to(index - 1),
    forward: () => to(index + 1),
    to,
    nextSection,
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (calc || !e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
      e.preventDefault()
      if (e.key === 'ArrowLeft' && index > 0) to(index - 1)
      if (e.key === 'ArrowRight' && index < total) to(index + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const cells = qs.map(cellOf)
  const solved = ids.map((id) => isRight(progress[id]))
  const q = qs[index]
  return (
    <div className="ps-fill" data-testid="dm-steps">
      <section className="ps-section" data-section={cur.topic.id}>
        <div ref={grid} className="ps-grid" style={{ '--ps-split': split } as CSSProperties}>
          <SplitHandle grid={grid} split={split} onSplit={setSplit} />
          {calc ? (
            <div className="ps-head" data-testid="step-header">
              <div className="ps-row">
                <h2 className="m-0 text-base font-semibold" data-testid="step-title">{cur.title}</h2>
                {tabs}
              </div>
            </div>
          ) : total > 0 ? (
            <StepHeader title={cur.title} index={index} tasks={cells} solved={solved} onTask={to} nav={nav}>{tabs}</StepHeader>
          ) : (
            <div className="ps-head" data-testid="step-header">
              <div className="ps-row">
                <h2 className="m-0 text-base font-semibold" data-testid="step-title">{cur.title}</h2>
                <div className="ps-nav">
                  {prev && <button type="button" className="btn" onClick={() => goTopic(prev)} data-testid="step-prev"><ArrowLeft size={14} /> Prev topic</button>}
                  {next && <button type="button" className="btn btn-primary" onClick={() => goTopic(next)} data-testid="step-next">Next topic <ArrowRight size={14} /></button>}
                </div>
              </div>
            </div>
          )}
          <ExampleButton open={exampleOpen} onToggle={() => setExampleOpen(!exampleOpen)} />
          <div className="ps-card" data-open={exampleOpen || undefined} data-testid="topic-card">
            <h3 className="ps-card-title">{cur.title}</h3>
            {cur.card ? <Card card={cur.card} bare /> : <p className="mk-note">This topic has no study card yet; the questions still work.</p>}
            {gens.length > 0 && (
              <div className="dc-practice" data-testid="gen-practice">
                <h3 className="mk-h3">Practice the calculation</h3>
                <ul className="dc-remember">
                  {gens.map((g) => <li key={g.id}><a href={courseHash({ course: 'dm', topic: cur.topic.id, gen: g.id })} data-gen-link={g.id}>{g.title}</a> <span className="mk-muted">new numbers each time</span></li>)}
                </ul>
              </div>
            )}
          </div>
          {calc && (
            <div className="ps-task" ref={taskBox}>
              <GeneratorTask key={`${calc}:${route.gen === calc ? (route.seed ?? '') : ''}`} id={calc} seed={route.gen === calc ? route.seed : null} topic={cur.topic.id} topicTitle={(id) => id} />
            </div>
          )}
          {!calc && total === 0 && (
            <div className="ps-task" ref={taskBox}>
              <p className="mk-card dc-soon" data-testid="course-noquestions">Questions coming. Read the card, then go on to the next topic or try the <a href={mockHash({ course: 'dm' })}>mock exam</a>.</p>
            </div>
          )}
          {!calc && total > 0 && index < total && q && (
            <div className="ps-task" ref={taskBox}>
              <QuestionView
                key={q.id}
                q={q}
                n={index + 1}
                total={total}
                st={answers[q.id] ?? BLANK}
                onChange={(a) => setAnswers((m) => ({ ...m, [q.id]: a }))}
                onCheck={(right) => recordDm(q.id, right)}
              />
            </div>
          )}
          {!calc && total > 0 && index >= total && (
            <div className="ps-task dc-finish">
              <FinishCard
                unit="topic"
                solved={solvedIn(ids, ids.filter((id) => isRight(progress[id])))}
                total={total}
                nextSection={nextSection}
                onUnsolved={() => to(Math.max(0, solved.findIndex((x) => !x)))}
                onAll={() => (location.hash = courseHash({ course: 'dm' }))}
              />
              <div className="dc-tests" data-testid="finish-tests">
                {topicHasTest(bank, cur.topic.id) && <a className="btn" href={courseHash({ course: 'dm', test: cur.topic.id })} data-testid="topic-test">Test this topic</a>}
                {chapterHasTest(bank, chapter) && <a className={`btn${lastOfChapter ? ' btn-primary' : ''}`} href={courseHash({ course: 'dm', test: chapter })} data-testid="chapter-test">Test this chapter</a>}
              </div>
            </div>
          )}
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
          <h2 className="mk-h2">{p.name} <span className="mk-muted">{p.topics.length} topic{p.topics.length === 1 ? '' : 's'}</span></h2>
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
  }, [route.topic, route.test])

  const parts = useMemo(() => (bank ? courseParts(bank, DM_CARDS, CARD_TOPIC).map((p) => ({ ...p, topics: p.topics.map((t) => ({ ...t, ids: topicQuestions(bank, t.topic.id).map((q) => q.id) })) })) : []), [bank])
  const flat = useMemo(() => parts.flatMap((p) => p.topics.map((t) => ({ ...t, part: p }))), [parts])
  const at = route.topic ? flat.findIndex((t) => t.topic.id === route.topic) : -1
  const cur = at >= 0 ? flat[at] : null
  const qs = useMemo(() => (bank && cur ? topicQuestions(bank, cur.topic.id) : []), [bank, cur])
  const unmapped = useMemo(() => (bank ? checkMap(bank, DM_CARDS, CARD_TOPIC).badCards.length : 0), [bank])
  const test = route.test ?? null
  const chapterIds = useMemo(() => (bank ? [...new Set(bank.topics.flatMap((t) => t.part ?? []))] : []), [bank])
  const codeBook = useDmCode(chapterIds)
  const codeChapters = useMemo(() => new Set(codeBook?.sections.map((s) => chapterOfSection(s.id))), [codeBook])
  // the Code tab: a chapter that has tasks; its topic is the one in the address, else the chapter's first
  const code = route.code && !test && codeChapters.has(route.code) ? route.code : null
  const codeSection = code ? codeBook!.sections.find((s) => chapterOfSection(s.id) === code)! : null
  const codeTopic = code ? (cur?.part.id === code ? cur : flat.find((t) => t.part.id === code)!) : null
  const projectBook = useDmProject()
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
  const overview = bank !== undefined && bank !== null && !cur && !test && !route.gen && !route.code && !route.project && !route.projectHome
  useEffect(() => {
    if (!overview) return
    writeLastPractice('dm', null)
    writeLast({ topic: null, title: '', ids: [] })
  }, [overview])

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

  const stepping = (!!cur || !!code || !!projectStage) && !test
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
        {(cur || test || route.gen || code || route.project || route.projectHome) && <a className="mk-link" href={courseHash({ course: 'dm' })} data-testid="course-all-topics">All topics</a>}
        <button type="button" className="mk-btn mk-close" onClick={closeCourse} aria-label="Close the course page" title="Close"><X size={16} /></button>
      </header>
      <div className="dc-body">
      {bank === undefined && <PracticeNav reserved={0} fallback={232}>{null}</PracticeNav>}
      {bank && <DmRail bank={bank} chapters={parts} progress={progress} topic={test || projectStage ? null : (codeTopic?.topic.id ?? cur?.topic.id ?? null)} test={test} project={projectStage?.id ?? null} projectHome={projectHome} projectStages={projectStages} mode={railMode} gen={genPage ? route.gen : null} />}
      <div className="dc-main" ref={main}>
      {bank === undefined && <div className="dc-select"><select className="field w-full" aria-label="Go to topic" disabled /></div>}
      {bank && <DmSelect bank={bank} chapters={parts} topic={test || projectStage ? null : (codeTopic?.topic.id ?? cur?.topic.id ?? null)} test={test} project={projectStage?.id ?? null} projectHome={projectHome} projectStages={projectStages} mode={railMode} gen={genPage ? route.gen : null} />}
      <div className="mk-wrap">
        {route.gen && !(route.topic && route.gen !== 'all' && (bank === undefined || cur)) ? (
          route.gen === 'all' ? <GeneratorList topicTitle={topicTitle} /> : <GeneratorTask key={`${route.gen}:${route.seed ?? ''}`} id={route.gen} seed={route.seed} topicTitle={topicTitle} />
        ) : bank === undefined ? (
          <p className="mk-muted">Loading the course…</p>
        ) : bank === null ? (
          <p className="mk-warn">The Data Mining questions could not be loaded. Reload the page, or try again with a network.</p>
        ) : test ? (
          <DmTestView bank={bank} chapters={parts} route={route} />
        ) : projectStage && !projectBook ? (
          <p className="mk-muted">Loading the project…</p>
        ) : projectStage && projectSection ? (
          <DmCodeView
            key={projectStage.id}
            sections={projectBook!.sections}
            section={projectSection}
            t={route.t ?? null}
            tabs={null}
            project={<ProjectHead sections={projectBook!.sections} stage={projectStage} />}
            address={(t) => courseHash({ course: 'dm', project: projectStage.id, t })}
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
        ) : codeSection && codeTopic ? (
          <DmCodeView
            key={code}
            sections={codeBook!.sections}
            section={codeSection}
            t={route.t ?? null}
            tabs={
              <TaskTabs
                gens={generatorsForTopic(codeTopic.topic.id)}
                hasCode
                on="code"
                pick={(id) => id !== 'code' && (location.hash = courseHash({ course: 'dm', topic: codeTopic.topic.id, gen: id === 'questions' ? null : id }))}
              />
            }
            address={(t) => courseHash({ course: 'dm', topic: codeTopic.topic.id, code, t })}
            nextChapter={(() => {
              const nextCode = codeBook!.sections[codeBook!.sections.indexOf(codeSection) + 1]
              return nextCode ? { title: nextCode.title, go: () => (location.hash = courseHash({ course: 'dm', code: chapterOfSection(nextCode.id) })) } : null
            })()}
            onAll={() => (location.hash = courseHash({ course: 'dm' }))}
          />
        ) : cur ? (
          <TopicSteps key={`${cur.topic.id}:${route.q ?? ''}`} bank={bank} cur={cur} qs={qs} prev={at > 0 ? flat[at - 1] : null} next={at < flat.length - 1 ? flat[at + 1] : null} route={route} hasCode={codeChapters.has(cur.part.id)} />
        ) : (
          <>
            <h1 className="mk-h1">Data Mining</h1>
            <p className="mk-muted">Study cards and self-check questions, topic by topic. Open a topic: its card on the left (idea, formula, worked example, the usual exam trap), its questions one per screen on the right, with no timer and no score. Each chapter ends with a short test; for a timed paper use the <a href={mockHash({ course: 'dm' })}>mock exam</a>.</p>
            <p className="mk-muted" data-testid="course-source">The questions are written from the course slides and lectures, in the format the lecturer described. <a href="/for-teachers/#verify-dm" target="_blank" rel="noopener" data-testid="course-verify">How the answers were checked</a>: every calculation re-computed in a Colab notebook you can run yourself.</p>
            <p className="mk-muted"><b>Exam+</b> topics carry the most exam points, <b>Core</b> are the ideas they build on, <b>Basic</b> is background.</p>
            {route.project && <p className="mk-warn" data-testid="course-unknown">There is no project stage “{route.project}”. Pick one below.</p>}
            {route.topic && <p className="mk-warn" data-testid="course-unknown">There is no topic “{route.topic}” in this course. Pick one below, or press the big button.</p>}
            {unmapped > 0 && <p className="mk-warn">{unmapped} study card{unmapped === 1 ? '' : 's'} could not be matched to a topic.</p>}
            {go && (
              <a className="btn btn-primary ps-continue" href={go.href} data-testid="continue-big" data-kind={go.kind}>
                <span>{go.label}</span> <ArrowRight size={18} className="shrink-0" />
              </a>
            )}
            <div className="mk-row dc-actionsrow">
              <a className="mk-btn primary" href={mockHash({ course: 'dm' })} data-testid="list-mock"><span className="leading-tight">Mock exam<small className="block font-normal" style={{ fontSize: 11 }}>10, 20 or 30 questions</small></span></a>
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
      </div>
    </div>
  )
}
