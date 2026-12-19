// The tests of the Data Mining course page: the chapter test, the topic test and "Test several chapters" (`#course=dm&test=…`).
// One question per screen, no answers shown until Finish; then the score, "What to review" (the topic cards) and every question
// with its right answer and why. Which questions and how they are scored: src/core/dmTest.ts.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { MIX_DEFAULT, MIX_SIZES, buildTest, gradableIn, type DmTest } from '../core/dmTest'
import { isRight, scorePaper, showPoints, type ExamBank } from '../core/examBank'
import { reviewTopics } from '../core/mockReview'
import { plainTitle } from '../core/dmCourse'
import { CARD_TOPIC, DM_CARDS } from '../data/dmCards'
import { LETTER, QuestionStem, Rich, type CourseChapter } from './DmParts'
import { readBests, readRun, recordBest, writeRun, type DmRun } from './dmTestStore'

const newSeed = () => 1 + Math.floor(Math.random() * 999999)

function Picker({ bank, chapters, route }: { bank: ExamBank; chapters: CourseChapter[]; route: CourseRoute }) {
  const [parts, setParts] = useState<string[]>(() => route.parts?.filter((p) => chapters.some((c) => c.id === p)) ?? [])
  const [n, setN] = useState<number>(() => ((MIX_SIZES as readonly number[]).includes(route.n ?? 0) ? route.n! : MIX_DEFAULT))
  const counts = useMemo(() => new Map(chapters.map((c) => [c.id, gradableIn(bank, c.topics.map((t) => t.topic.id), true).length])), [bank, chapters])
  const have = parts.reduce((sum, p) => sum + (counts.get(p) ?? 0), 0)
  const start = (e: React.MouseEvent) => {
    if (e.detail > 1 || !parts.length) return
    location.hash = courseHash({ course: 'dm', test: 'mix', parts: chapters.map((c) => c.id).filter((c) => parts.includes(c)), n, seed: newSeed() })
  }
  return (
    <div data-testid="dm-picker">
      <h1 className="mk-h1">Test several chapters</h1>
      <p className="mk-muted">Pick-one questions from the chapters you tick, scored as the mock exam: a right answer is worth 0.667, a wrong one takes off a quarter of that (0.167), a blank one costs nothing.</p>
      <div className="mk-row">
        <button type="button" className="mk-btn" onClick={() => setParts(chapters.map((c) => c.id))}>Select all</button>
        <button type="button" className="mk-btn" onClick={() => setParts([])}>Clear</button>
      </div>
      <ul className="dc-pick">
        {chapters.map((c, i) => (
          <li key={c.id}>
            <label className="dc-topic">
              <span className="dc-ttitle">
                <input type="checkbox" checked={parts.includes(c.id)} disabled={!counts.get(c.id)} onChange={(e) => setParts(e.target.checked ? [...parts, c.id] : parts.filter((p) => p !== c.id))} data-testid="dm-pick-chapter" data-chapter={c.id} /> {i + 1}. {c.name}
              </span>
              <span className="mk-muted">{counts.get(c.id) ? `${counts.get(c.id)} questions` : 'questions coming'}</span>
            </label>
          </li>
        ))}
      </ul>
      <fieldset className="dc-sizes">
        <legend className="mk-muted">Number of questions</legend>
        {MIX_SIZES.map((s) => (
          <label key={s}><input type="radio" name="dm-n" checked={n === s} onChange={() => setN(s)} /> {s}</label>
        ))}
      </fieldset>
      {parts.length > 0 && have < n && <p className="mk-note">Those chapters hold {have} pick-one questions, so the test has {have}.</p>}
      <button type="button" className="mk-btn primary" disabled={!parts.length} onClick={start} data-testid="dm-pick-start">Start the test <ArrowRight size={15} /></button>
      {!parts.length && <span className="mk-muted dc-pickhint"> Tick at least one chapter.</span>}
    </div>
  )
}

function Results({ test, bank, run, onAgain, anotherHref, backHref, backLabel }: { test: DmTest; bank: ExamBank; run: DmRun; onAgain: () => void; anotherHref: string; backHref: string; backLabel: string }) {
  const result = useMemo(() => scorePaper(bank, test.paper, run.answers, {}, test.penalty), [bank, test, run])
  useEffect(() => {
    recordBest(test.bestKey, result.total, result.max)
  }, [test, result])
  const byId = useMemo(() => new Map(bank.questions.map((q) => [q.id, q] as const)), [bank])
  const review = reviewTopics(result.items)
  const count = (state: string) => result.items.filter((r) => r.state === state).length
  const title = (id: string) => plainTitle(bank.topics.find((t) => t.id === id)?.title ?? id)
  return (
    <div data-testid="dm-result">
      <div className="mk-card">
        <p className="dc-score" data-testid="dm-score">{showPoints(result.total)} / {showPoints(result.max)}</p>
        <p className="mk-muted">{count('right')} right, {count('wrong')} wrong, {count('blank')} blank{test.penalty ? ` · each wrong answer took off ${showPoints(test.points * test.penalty)}` : ''}</p>
        <div className="mk-row">
          <button type="button" className="mk-btn" onClick={onAgain} data-testid="dm-again">Same questions again</button>
          <a className="mk-btn" href={anotherHref} data-testid="dm-another">Another set</a>
          <a className="mk-btn primary" href={backHref}>{backLabel}</a>
        </div>
      </div>
      <h2 className="mk-h2">What to review</h2>
      {review.length === 0 ? (
        <p data-testid="dm-review-none">Nothing: every answer is right.</p>
      ) : (
        <ul className="dc-topics" data-testid="dm-review">
          {review.map((t) => (
            <li key={t.topic}>
              <a className="dc-topic" href={courseHash({ course: 'dm', topic: t.topic })} data-review={t.topic}>
                <span className="dc-ttitle">{title(t.topic)}</span>
                <span className="mk-muted">{t.missed} missed · study card</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mk-h2">Your answers</h2>
      <ol className="dc-answered">
        {test.paper.items.map((it) => {
          const q = byId.get(it.id)
          if (!q) return null
          const a = run.answers[it.id]
          const ok = a !== undefined && isRight(q, it, a)
          const shown = (pos: number) => q.options?.[it.order[pos]]?.text ?? ''
          const right = q.kind === 'tf' ? (q.answer ? 'True' : 'False') : shown(it.order.findIndex((oi) => q.options![oi].right))
          const mine = a === undefined ? null : q.kind === 'tf' ? (a ? 'True' : 'False') : shown(a as number)
          const why = q.why ?? q.options?.find((o) => o.right)?.why
          return (
            <li key={it.id} className="mk-card dc-q" data-state={ok ? 'right' : 'wrong'}>
              <QuestionStem q={q} />
              <p className={`dc-verdict ${ok ? 'right' : 'wrong'}`}>{ok ? <><Check size={14} /> Right.</> : <><X size={14} /> {mine === null ? 'Not answered.' : 'Not quite.'}</>}</p>
              {mine !== null && !ok && <p className="dc-ex">You answered: <Rich text={mine} /></p>}
              <p className="dc-ex">Right answer: <Rich text={right} /></p>
              {why && <p className="mk-why"><b>Why: </b><Rich text={why} /></p>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Run({ test, bank, route }: { test: DmTest; bank: ExamBank; route: CourseRoute }) {
  const [run, setRun] = useState<DmRun>(() => readRun(test.key))
  const top = useRef<HTMLDivElement>(null)
  const save = (next: DmRun) => {
    writeRun(test.key, next)
    setRun(next)
  }
  const best = readBests()[test.bestKey]
  const n = test.paper.items.length
  const index = Math.min(run.index, n - 1)
  const it = test.paper.items[index]
  const q = bank.questions.find((x) => x.id === it.id)!
  const picked = run.answers[it.id]
  const blank = test.paper.items.filter((x) => run.answers[x.id] === undefined).length
  const to = (i: number) => {
    save({ ...run, index: Math.max(0, Math.min(i, n - 1)) })
    top.current?.scrollIntoView({ block: 'nearest' })
  }
  const pick = (v: number | boolean) => {
    const answers = { ...run.answers }
    // pressing the chosen option again takes the answer back (blank costs nothing)
    if (answers[it.id] === v) delete answers[it.id]
    else answers[it.id] = v
    save({ ...run, answers })
  }
  const another = test.another ?? courseHash({ course: 'dm', test: route.test, parts: route.parts, n: route.n, seed: test.paper.seed + 1 })
  const back = test.back ?? (test.topic
    ? { href: courseHash({ course: 'dm', topic: test.topic }), label: 'Back to the topic' }
    : test.kind === 'mix'
      ? { href: courseHash({ course: 'dm', test: 'pick', parts: test.parts, n: route.n }), label: 'Choose chapters again' }
      : { href: courseHash({ course: 'dm' }), label: 'All topics' })
  return (
    <div data-testid="dm-test" data-kind={test.kind} data-key={test.key} ref={top}>
      <h1 className="mk-h1">{test.title}</h1>
      <p className="mk-muted">
        {test.penalty ? `Right +${showPoints(test.points)}, wrong −${showPoints(test.points * test.penalty)}, blank 0.` : 'One point each, no penalty.'} No answers until you finish.
        {best ? ` Best so far: ${showPoints(best.score)} / ${showPoints(best.max)}.` : ''}
      </p>
      {test.note && <p className="mk-note" role="status" data-testid="dm-test-note">{test.note}</p>}
      {run.done ? (
        <Results test={test} bank={bank} run={run} onAgain={() => save({ answers: {}, index: 0, done: false })} anotherHref={another} backHref={back.href} backLabel={back.label} />
      ) : (
        <>
          <div role="group" aria-label="Questions of the test" className="ps-chips">
            {test.paper.items.map((x, i) => (
              <button key={x.id} type="button" className="ps-chip" data-solved={run.answers[x.id] !== undefined || undefined} aria-current={i === index ? 'step' : undefined} aria-label={`Question ${i + 1}${run.answers[x.id] !== undefined ? ', answered' : ''}`} onClick={() => to(i)}>{i + 1}</button>
            ))}
          </div>
          <div className="mk-card dc-q" data-testid="dm-test-question" data-q={q.id}>
            <p className="mk-muted dc-qn">Question {index + 1} of {n}{q.calc ? ' · calculation' : ''}</p>
            <QuestionStem q={q} />
            {q.kind === 'tf' ? (
              <div className="mk-opts mk-tf" role="group" aria-label="True or false">
                {[true, false].map((v) => (
                  <button key={String(v)} type="button" className="mk-opt" aria-pressed={picked === v} data-testid="dm-test-option" onClick={() => pick(v)}>{v ? 'True' : 'False'}</button>
                ))}
              </div>
            ) : (
              <div className="mk-opts" role="group" aria-label="Options">
                {it.order.map((oi, pos) => (
                  <button key={pos} type="button" className="mk-opt" aria-pressed={picked === pos} data-testid="dm-test-option" onClick={() => pick(pos)}>
                    <span className="mk-letter">{LETTER(pos)}</span>
                    <span className="mk-opttext"><Rich text={q.options![oi].text} /></span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mk-row dc-testnav">
            <button type="button" className="mk-btn" disabled={index === 0} onClick={() => to(index - 1)} data-testid="dm-test-prev"><ArrowLeft size={14} /> Prev</button>
            <button type="button" className="mk-btn" disabled={index >= n - 1} onClick={() => to(index + 1)} data-testid="dm-test-next">Next <ArrowRight size={14} /></button>
            <button type="button" className={`mk-btn${blank === 0 || index >= n - 1 ? ' primary' : ''}`} onClick={() => save({ ...run, done: true })} data-testid="dm-test-finish">
              Finish{blank ? ` · ${blank} unanswered` : ''}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function DmTestView({ bank, chapters, route, given }: { bank: ExamBank; chapters: CourseChapter[]; route: CourseRoute; /** a test the page built itself (the class test) */ given?: DmTest }) {
  const test = useMemo(
    () => given ?? (route.test && route.test !== 'pick' ? buildTest(bank, { test: route.test, parts: route.parts, n: route.n, seed: route.seed }, DM_CARDS, CARD_TOPIC) : null),
    [bank, given, route.test, route.parts?.join(), route.n, route.seed], // eslint-disable-line react-hooks/exhaustive-deps
  )
  if (route.test === 'pick' || (route.test === 'mix' && !test)) return <Picker bank={bank} chapters={chapters} route={route} />
  if (!test)
    return (
      <p className="mk-warn" data-testid="dm-test-none">
        There is no test “{route.test}”: the chapter or topic does not exist, or has too few questions (questions coming). <a href={courseHash({ course: 'dm' })}>All topics</a>
      </p>
    )
  return <Run key={test.key} test={test} bank={bank} route={route} />
}
