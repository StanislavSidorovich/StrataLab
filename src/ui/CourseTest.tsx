// The short tests of a theory course (BPM, Data Governance): the list of tests by topic (`&tests=1`), one test
// (`&test=<chapter or topic id>`) and "My mistakes" (`&mistakes=1`). One question per screen: Check, why, Next; at the end the
// score, the mistakes and "Repeat my mistakes" until all are right. Rules: src/core/courseTest.ts.
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, RotateCcw, X } from 'lucide-react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import {
  drawTest,
  hasAnswer,
  isDue,
  itemOf,
  missedIn,
  mistakeTopics,
  newRun,
  nextChapterPage,
  scoreOf,
  shareOf,
  shuffle,
  tally,
  testOf,
  TEST_SIZE,
  type CourseRun,
  type TestChapter,
  type TheoryCourse,
} from '../core/courseTest'
import { mistakeIds } from '../core/dmMistakes'
import type { DmProgress } from '../core/dmProgress'
import { mulberry32, showPoints, type Answer, type BankCase, type BankQuestion, type ExamBank } from '../core/examBank'
import { reviewLinks } from '../core/mockReview'
import { courseMarks, dropRun, readRun, writeRun } from './courseTestStore'
import { CaseBox, L, McqReview, MultiReview, OptionText, QTable, Rich } from './QuestionReview'
import { QuestionFigure } from './QuestionFigure'
import './courseTest.css'

export interface TestProps {
  course: TheoryCourse
  bank: ExamBank
  chapters: TestChapter[]
}

const newSeed = () => 1 + Math.floor(Math.random() * 999999)
const questions = (n: number) => `${n} question${n === 1 ? '' : 's'}`
const MISTAKES = 'mistakes'

export const testHash = (course: TheoryCourse, id: string) => (id === MISTAKES ? courseHash({ course, mistakes: true }) : courseHash({ course, test: id }))

/** A link to a test starts a new one when the last was finished; an unfinished one goes on. */
const startOver = (course: TheoryCourse, id: string, bank: ExamBank) => () => {
  if (readRun(course, id, bank)?.done) dropRun(course, id)
}

/** How many questions the test will ask: the unfinished one's place, else the draw's size. */
function sizeNote(course: TheoryCourse, id: string, bank: ExamBank, pool: number): string {
  const run = readRun(course, id, bank)
  return run && !run.done ? `Continue: question ${run.index + 1} of ${run.ids.length}` : questions(Math.min(pool, TEST_SIZE))
}

/** At the end of a chapter of the theory. */
export function ChapterTestCard({ course, bank, chapter }: TestProps & { chapter: TestChapter }) {
  const marks = courseMarks[course].useMarks()
  const ids = chapter.topics.flatMap((t) => t.ids)
  if (!ids.length) return null
  const due = ids.filter((id) => isDue(marks, id)).length
  return (
    <div className="mk-card ct-card" data-testid="chapter-test-card">
      <div>
        <b>Chapter {chapter.num}: check yourself</b>
        <span className="mk-muted">{!due ? `You have got all ${questions(ids.length)} right` : due === ids.length ? `${questions(ids.length)} on this chapter` : `${due} of ${questions(ids.length)} still to get right`}</span>
      </div>
      <a className="mk-btn primary" href={testHash(course, chapter.id)} onClick={startOver(course, chapter.id, bank)} data-testid="chapter-test">
        Test this chapter: {sizeNote(course, chapter.id, bank, ids.length)} <ArrowRight size={14} aria-hidden="true" />
      </a>
    </div>
  )
}

function resultWords(ids: readonly string[], marks: DmProgress): string {
  const t = tally(ids, marks)
  if (t.fresh === t.total) return 'not tried'
  return `${t.right} of ${t.total} right${t.wrong ? `, ${t.wrong} to repeat` : ''}`
}

/** `&tests=1`: every chapter and topic with its number of questions and the learner's result. */
export function TestList({ course, bank, chapters }: TestProps) {
  const marks = courseMarks[course].useMarks()
  const wrong = mistakeIds(marks, mistakeTopics(bank)).length
  return (
    <div data-testid="test-list">
      <h1 className="mk-h1">Tests</h1>
      <p className="mk-muted">Up to {TEST_SIZE} questions a test, the ones you have not got right come first. You see why after each answer.</p>
      <div className="mk-card ct-card">
        <div>
          <b>My mistakes</b>
          <span className="mk-muted" data-testid="mistakes-count">{wrong ? `${questions(wrong)} to get right` : 'Nothing to repeat'}</span>
        </div>
        {wrong > 0 && (
          <a className="mk-btn primary" href={testHash(course, MISTAKES)} onClick={startOver(course, MISTAKES, bank)} data-testid="tests-mistakes">
            Repeat my mistakes <ArrowRight size={14} aria-hidden="true" />
          </a>
        )}
      </div>
      {chapters.map((c) => {
        const ids = c.topics.flatMap((t) => t.ids)
        return (
          <section key={c.id} className="ct-chapter" data-testid="tests-chapter" data-chapter={c.id}>
            <h2 className="mk-h2">{c.num}. {c.title}</h2>
            {ids.length > 0 && (
              <a className="mk-btn ct-whole" href={testHash(course, c.id)} onClick={startOver(course, c.id, bank)} data-testid="tests-chapter-test">
                Test this chapter: {sizeNote(course, c.id, bank, ids.length)}
              </a>
            )}
            <ul className="dc-topics">
              {c.topics.map((t) => (
                <li key={t.id}>
                  {t.ids.length ? (
                    <a className="dc-topic" href={testHash(course, t.id)} onClick={startOver(course, t.id, bank)} data-testid="tests-topic" data-topic={t.id}>
                      <span className="dc-ttitle">{t.title}</span>
                      <span className="mk-muted">{questions(t.ids.length)} · {resultWords(t.ids, marks)}</span>
                    </a>
                  ) : (
                    <span className="dc-topic ct-none" data-testid="tests-topic" data-topic={t.id}>
                      <span className="dc-ttitle">{t.title}</span>
                      <span className="mk-muted">no questions yet</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const topicOf = (bank: ExamBank, q: BankQuestion) => bank.topics.find((t) => t.id === q.topic)
const rightAnswers = (q: BankQuestion) => (q.kind === 'tf' ? [{ text: q.answer ? 'True' : 'False', why: q.why }] : (q.options ?? []).filter((o) => o.right))

function Results({ course, bank, chapters, run, chapter, title, onRepeat, onNew }: TestProps & { run: CourseRun; chapter: TestChapter | null; title: string; onRepeat: (ids: string[]) => void; onNew: (() => void) | null }) {
  const missed = missedIn(bank, run)
  const next = chapter ? nextChapterPage(chapters, chapter.id) : null
  const n = run.ids.length
  return (
    <div data-testid="test-result">
      <h1 className="mk-h1">{title}</h1>
      <div className="mk-card">
        <p className="dc-score" data-testid="test-score">{showPoints(scoreOf(bank, run))} / {n}</p>
        <p className="mk-muted" data-testid="test-summary">{missed.length ? `${n - missed.length} fully right, ${missed.length} to repeat.` : 'Every answer is right.'}</p>
        <div className="mk-row">
          {missed.length > 0 && (
            <button type="button" className="mk-btn primary" onClick={(e) => e.detail <= 1 && onRepeat(missed)} data-testid="test-repeat">
              <RotateCcw size={14} aria-hidden="true" /> Repeat my mistakes ({missed.length})
            </button>
          )}
          {next && <a className={`mk-btn${missed.length ? '' : ' primary'}`} href={courseHash({ course, theory: next.page })} data-testid="test-next-chapter">Next chapter <ArrowRight size={14} aria-hidden="true" /></a>}
          {onNew && <button type="button" className="mk-btn" onClick={(e) => e.detail <= 1 && onNew()} data-testid="test-new">New test</button>}
          <a className="mk-btn" href={courseHash({ course, tests: true })} data-testid="test-all">All tests</a>
        </div>
      </div>
      {missed.length > 0 && (
        <>
          <h2 className="mk-h2">Your mistakes</h2>
          <ol className="dc-answered" data-testid="test-mistakes-list">
            {missed.map((id) => {
              const q = bank.questions.find((x) => x.id === id)!
              const link = reviewLinks(course, q.topic, topicOf(bank, q)?.part)[0]
              const about = q.case ? bank.cases?.find((c) => c.id === q.case) : undefined
              return (
                <li key={id} className="mk-card dc-q" data-state="wrong">
                  <p className="mk-muted dc-qn">{topicOf(bank, q)?.title}</p>
                  {about && (
                    <details className="mk-rcase">
                      <summary>{about.title}: the text and table of the case</summary>
                      {about.text.map((t, k) => <p key={k}><Rich text={t} /></p>)}
                      {about.table && <QTable q={{ table: about.table }} />}
                    </details>
                  )}
                  <p className="mk-stem"><Rich text={q.stem} /></p>
                  {rightAnswers(q).map((o) => (
                    <div key={o.text} className="ct-answer">
                      <p className="dc-ex"><Check size={14} aria-label="Right answer" /><b><Rich text={o.text} /></b></p>
                      {o.why && <p className="mk-owhy"><Rich text={o.why} /></p>}
                    </div>
                  ))}
                  {link && <p><a href={link.href} data-testid="test-study">{link.label}</a></p>}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

function Question({ bank, run, q, onPick, caseOf, caseOpen, onCase }: { bank: ExamBank; run: CourseRun; q: BankQuestion; onPick: (a: Answer | undefined) => void; caseOf: BankCase | undefined; caseOpen: boolean; onCase: () => void }) {
  const item = itemOf(q, run.seed)
  const picked = run.answers[q.id]
  const checked = !!run.checked[q.id]
  const ticked = Array.isArray(picked) ? picked : []
  const share = shareOf(q, item, picked)
  const tick = (pos: number) => {
    const list = ticked.includes(pos) ? ticked.filter((i) => i !== pos) : [...ticked, pos].sort()
    onPick(list.length ? list : undefined)
  }
  return (
    <div className="mk-qwrap">
      {caseOf && <CaseBox c={caseOf} open={caseOpen} onToggle={onCase} />}
      <article className="mk-card mk-q" data-testid="test-question" data-q={q.id}>
        <div className="mk-qhead">
          <span className="mk-tag">{topicOf(bank, q)?.title}</span>
          {q.kind === 'multi' && <span className="mk-tag">Select all that apply</span>}
        </div>
        <p className="mk-stem" data-testid="test-stem"><Rich text={q.stem} /></p>
        <QTable q={q} />
        {q.code && <pre className="mk-code">{q.code}</pre>}
        <QuestionFigure q={q} />
        {checked ? (
          <>
            <p className={`dc-verdict ${share === 1 ? 'right' : 'wrong'}`} role="status" data-testid="test-verdict">
              {share === 1 ? <><Check size={16} aria-hidden="true" /> Right.</> : <><X size={16} aria-hidden="true" /> {share > 0 ? `Partly right: ${Math.round(share * 100)}% of the point.` : 'Not right.'}</>}
            </p>
            {q.kind === 'multi' && <MultiReview q={q} item={item} answer={ticked} />}
            {q.kind === 'mcq' && <McqReview q={q} order={item.order} answer={typeof picked === 'number' ? picked : undefined} skipped={false} />}
            {q.kind === 'tf' && <p className="mk-ans">Your answer: <b>{picked ? 'True' : 'False'}</b> · Right answer: <b>{q.answer ? 'True' : 'False'}</b></p>}
            {q.why && <p className="mk-why"><b>Why:</b> <Rich text={q.why} /></p>}
          </>
        ) : q.kind === 'tf' ? (
          <div role="radiogroup" aria-label="Answers" className="mk-opts mk-tf">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={picked === v} className="mk-opt" data-picked={picked === v || undefined} onClick={() => onPick(v)}>{v ? 'True' : 'False'}</button>
            ))}
          </div>
        ) : (
          <>
            {q.kind === 'multi' && <p className="mk-muted mk-multirule">Two or three options are right. Your share is right chosen minus wrong chosen, over the number of right ones, never below 0.</p>}
            <div role={q.kind === 'multi' ? 'group' : 'radiogroup'} aria-label="Answers" className="mk-opts">
              {item.order.map((oi, pos) => {
                const on = q.kind === 'multi' ? ticked.includes(pos) : picked === pos
                return (
                  <button key={oi} type="button" role={q.kind === 'multi' ? 'checkbox' : 'radio'} aria-checked={on} className={`mk-opt${q.kind === 'multi' ? ' mk-multi' : ''}`} data-picked={on || undefined} onClick={() => (q.kind === 'multi' ? tick(pos) : onPick(pos))}>
                    <span className="mk-letter">{L(pos)}</span>
                    <OptionText o={q.options![oi]} />
                  </button>
                )
              })}
            </div>
          </>
        )}
      </article>
    </div>
  )
}

/** One test from its address. The parent keys it by the test, so another address is another component. */
export function TestRun({ course, bank, chapters, route }: TestProps & { route: CourseRoute }) {
  const id = route.mistakes ? MISTAKES : route.test!
  const spec = id === MISTAKES ? null : testOf(bank, chapters, id)
  const draw = (): CourseRun | null => {
    const marks = courseMarks[course].read()
    const seed = newSeed()
    const ids = id === MISTAKES ? mistakeIds(marks, mistakeTopics(bank)) : spec ? drawTest(spec.pool, marks, seed) : []
    return ids.length ? newRun(ids, seed) : null
  }
  const [run, setRun] = useState<CourseRun | null>(() => {
    const r = readRun(course, id, bank) ?? draw()
    if (r) writeRun(course, id, r)
    return r
  })
  const [caseOpen, setCaseOpen] = useState(true)
  const root = useRef<HTMLDivElement>(null)
  const at = run ? `${run.seed}:${run.index}:${run.done}` : ''
  // a block, not an expression: a browser may return a promise from scrollTo, which React would take for a clean-up
  useEffect(() => {
    root.current?.closest('.dc-main')?.scrollTo({ top: 0 })
  }, [at])
  const save = (next: CourseRun) => {
    writeRun(course, id, next)
    setRun(next)
  }
  const title = spec?.title ?? 'My mistakes'
  const allTests = courseHash({ course, tests: true })

  if (id !== MISTAKES && !spec)
    return (
      <p className="mk-warn" data-testid="test-none">
        There is no test “{id}” in this course. <a href={allTests}>All tests</a>
      </p>
    )
  if (!run)
    return (
      <div ref={root}>
        <h1 className="mk-h1">{title}</h1>
        <div className="mk-card" data-testid="test-empty">
          <p>{id === MISTAKES ? 'Nothing to repeat. Questions you get wrong, in a test or in the mock exam, are collected here until you answer them correctly.' : 'There are no questions here yet.'}</p>
          <div className="mk-row"><a className="mk-btn primary" href={allTests}>All tests</a></div>
        </div>
      </div>
    )

  if (run.done)
    return (
      <div ref={root}>
        <Results
          course={course}
          bank={bank}
          chapters={chapters}
          run={run}
          chapter={spec?.chapter ?? null}
          title={title}
          // a new seed, so the options are not where they were
          onRepeat={(ids) => {
            const seed = newSeed()
            save(newRun(shuffle(ids, mulberry32(seed)), seed))
          }}
          onNew={id === MISTAKES ? null : () => {
            const r = draw()
            if (r) save(r)
          }}
        />
      </div>
    )

  const q = bank.questions.find((x) => x.id === run.ids[run.index])!
  const n = run.ids.length
  const checked = !!run.checked[q.id]
  const last = run.index === n - 1
  // the second click of a double click does nothing: it must not check and move on in one go
  const check = (e: React.MouseEvent) => {
    if (e.detail > 1 || checked || !hasAnswer(run.answers[q.id])) return
    courseMarks[course].record(q.id, shareOf(q, itemOf(q, run.seed), run.answers[q.id]) === 1)
    save({ ...run, checked: { ...run.checked, [q.id]: true } })
  }
  const next = (e: React.MouseEvent) => {
    if (e.detail > 1) return
    save(last ? { ...run, done: true } : { ...run, index: run.index + 1 })
  }
  const about = q.case ? bank.cases?.find((c) => c.id === q.case) : undefined
  return (
    <div ref={root} className="mk-attempt ct-run" data-testid="test-run" data-case={about ? '' : undefined}>
      <h1 className="mk-h1">{title}</h1>
      <div className="ct-progress">
        <span className="mk-muted" data-testid="test-count">Question {run.index + 1} of {n}</span>
        <span className="mk-bartrack" aria-hidden="true"><i style={{ width: `${(100 * (run.index + (checked ? 1 : 0))) / n}%` }} /></span>
      </div>
      <Question
        bank={bank}
        run={run}
        q={q}
        caseOf={about}
        caseOpen={caseOpen}
        onCase={() => setCaseOpen(!caseOpen)}
        onPick={(a) => {
          const answers = { ...run.answers }
          if (a === undefined) delete answers[q.id]
          else answers[q.id] = a
          save({ ...run, answers })
        }}
      />
      <div className="ct-bar">
        <a className="mk-btn" href={allTests} data-testid="test-leave">All tests</a>
        {checked ? (
          <button type="button" className="mk-btn primary" onClick={next} data-testid="test-next">{last ? 'See the result' : 'Next'} <ArrowRight size={15} aria-hidden="true" /></button>
        ) : (
          <button type="button" className="mk-btn primary" disabled={!hasAnswer(run.answers[q.id])} onClick={check} data-testid="test-check">Check</button>
        )}
      </div>
    </div>
  )
}
