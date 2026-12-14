// The Data Mining course page (`#course=dm`, `#course=dm&topic=<id>`): the parts and topics of the course; a topic shows its study
// card (concept, formula as text, worked example, exam trap) and then "Check yourself": that topic's questions from the mock bank,
// with no timer and no score, the right answer and every option's why shown after you answer. Rules: src/core/dmCourse.ts.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { optionOrder, type BankQuestion, type ExamBank } from '../core/examBank'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { checkMap, courseParts, topicQuestions, type CoursePart } from '../core/dmCourse'
import { mockHash } from '../core/mockLink'
import { loadPublicBank } from '../data/examBanks'
import { CARD_TOPIC, DM_CARDS, type DmCard } from '../data/dmCards'

const L = (i: number) => 'ABCD'[i]
const LEVEL_NOTE: Record<DmCard['level'], string> = { 'Exam+': 'Most exam points', Core: 'Core idea', Basic: 'Background' }

export const closeCourse = () => {
  history.pushState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** `inline code` between backticks. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/)
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>
}

function Card({ card }: { card: DmCard }) {
  // the example: its first line sets it up, lines that start "1." are steps
  const [intro, ...rest] = card.example
  const isStep = (l: string) => /^\d+\.\s/.test(l)
  return (
    <article className="mk-card dc-card" data-testid="course-card" data-card={card.id}>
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

/** One question to answer on the spot: pick, then see which was right and why. Nothing is scored or stored. */
function Check1({ q, n }: { q: BankQuestion; n: number }) {
  const order = useMemo(() => optionOrder(q, 1), [q])
  const [picked, setPicked] = useState<number | boolean | null>(null)
  const [shown, setShown] = useState(false)
  const done = picked !== null || shown
  const right =
    q.kind === 'tf' ? typeof picked === 'boolean' && picked === q.answer : q.kind === 'mcq' && typeof picked === 'number' ? q.options?.[order[picked]]?.right === true : false
  const reset = () => {
    setPicked(null)
    setShown(false)
  }
  const opts = q.kind === 'mcq' ? order.map((oi, pos) => ({ o: q.options![oi], pos })) : []
  return (
    <li className="mk-card dc-q" data-testid="course-question" data-q={q.id} data-state={!done ? 'open' : q.kind === 'essay' ? 'shown' : right ? 'right' : 'wrong'}>
      <p className="mk-muted dc-qn">Question {n}{q.calc ? ' · calculation' : ''}</p>
      <p className="mk-stem"><Rich text={q.stem} /></p>
      {q.table && (
        <div className="mk-tablewrap">
          <table className="mk-table">
            {q.table.caption && <caption>{q.table.caption}</caption>}
            <thead><tr>{q.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{q.table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => (v === null ? <td key={j} className="mk-null">NULL</td> : <td key={j}>{String(v)}</td>))}</tr>)}</tbody>
          </table>
        </div>
      )}
      {q.code && <pre className="mk-code">{q.code}</pre>}

      {q.kind === 'mcq' && !done && (
        <div className="mk-opts" role="group" aria-label="Options">
          {opts.map(({ o, pos }) => (
            <button key={pos} type="button" className="mk-opt" data-testid="course-option" onClick={() => setPicked(pos)}>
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
          <button type="button" className="mk-opt" data-testid="course-option" onClick={() => setPicked(true)}>True</button>
          <button type="button" className="mk-opt" data-testid="course-option" onClick={() => setPicked(false)}>False</button>
        </div>
      )}
      {q.kind === 'tf' && done && (
        <p className="mk-ans" data-testid="course-review">You said <b>{picked ? 'True' : 'False'}</b>. The statement is <b>{q.answer ? 'true' : 'false'}</b>.</p>
      )}

      {q.kind === 'essay' && !shown && <button type="button" className="mk-btn" data-testid="course-show" onClick={() => setShown(true)}>Show the model answer</button>}
      {q.kind === 'essay' && shown && (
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

      {done && q.kind !== 'essay' && (
        <p className={`dc-verdict ${right ? 'right' : 'wrong'}`} data-testid="course-verdict" role="status">
          {right ? <><Check size={14} /> Right.</> : <><X size={14} /> Not quite.</>}
        </p>
      )}
      {done && q.why && <p className="mk-why" data-testid="course-why"><b>Why: </b><Rich text={q.why} /></p>}
      {done && <button type="button" className="mk-link" onClick={reset}>Try again</button>}
    </li>
  )
}

function PartList({ parts, current }: { parts: CoursePart[]; current?: string }) {
  return (
    <div data-testid="course-parts">
      {parts.map((p) => (
        <section key={p.id} className="dc-part" data-part={p.id}>
          <h2 className="mk-h2">{p.name} <span className="mk-muted">{p.topics.length} topic{p.topics.length === 1 ? '' : 's'}</span></h2>
          <ul className="dc-topics">
            {p.topics.map((t) => (
              <li key={t.topic.id}>
                <a className="dc-topic" href={courseHash({ course: 'dm', topic: t.topic.id })} aria-current={t.topic.id === current ? 'page' : undefined} data-topic={t.topic.id}>
                  <span className="dc-ttitle">{t.title}</span>
                  <span className="dc-tmeta">
                    {t.card && <span className="mk-tag dc-level" data-level={t.card.level}>{t.card.level}</span>}
                    <span className="mk-muted">{t.questions ? `${t.questions} question${t.questions === 1 ? '' : 's'}` : 'card only'}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function DmCourse({ route }: { route: CourseRoute }) {
  const [bank, setBank] = useState<ExamBank | null | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    loadPublicBank('dm').then((b) => live && setBank(b), () => live && setBank(null))
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    root.current?.scrollTo({ top: 0 })
  }, [route.topic])

  const parts = useMemo(() => (bank ? courseParts(bank, DM_CARDS, CARD_TOPIC) : []), [bank])
  const flat = useMemo(() => parts.flatMap((p) => p.topics.map((t) => ({ ...t, part: p }))), [parts])
  const at = route.topic ? flat.findIndex((t) => t.topic.id === route.topic) : -1
  const cur = at >= 0 ? flat[at] : null
  const qs = useMemo(() => (bank && cur ? topicQuestions(bank, cur.topic.id) : []), [bank, cur])
  const unmapped = useMemo(() => (bank ? checkMap(bank, DM_CARDS, CARD_TOPIC).badCards.length : 0), [bank])

  return (
    <div className="mk-root dc-root" data-testid="course-page" ref={root}>
      <header className="mk-top">
        <a className="mk-brand" href={location.pathname + location.search} onClick={(e) => { e.preventDefault(); closeCourse() }}>Quaera Lab</a>
        <span className="mk-muted">Course</span>
        <span className="mk-courses" role="group" aria-label="Page">
          <a className="mk-course" href={courseHash({ course: 'dm' })} aria-current="page">Data Mining</a>
          <a className="mk-course" href={mockHash({ course: 'dm' })}>Mock exam</a>
        </span>
        <button type="button" className="mk-btn mk-close" onClick={closeCourse} aria-label="Close the course page" title="Close"><X size={16} /></button>
      </header>
      <div className="mk-wrap">
        {bank === undefined ? (
          <p className="mk-muted">Loading the course…</p>
        ) : bank === null ? (
          <p className="mk-warn">The Data Mining questions could not be loaded. Reload the page, or try again with a network.</p>
        ) : cur ? (
          <>
            <nav className="dc-crumbs" aria-label="Where you are">
              <a href={courseHash({ course: 'dm' })}>Data Mining</a> <span aria-hidden="true">›</span> <span>{cur.part.name}</span>
            </nav>
            <h1 className="mk-h1" data-testid="course-title">{cur.title}</h1>
            {cur.card ? <Card card={cur.card} /> : <p className="mk-note">This topic has no study card yet; the questions below still work.</p>}
            <h2 className="mk-h2" data-testid="course-check">Check yourself {qs.length > 0 && <span className="mk-muted">{qs.length} question{qs.length === 1 ? '' : 's'} · no timer, no score</span>}</h2>
            {qs.length === 0 ? (
              <p className="mk-muted" data-testid="course-noquestions">No questions on this topic yet: read the card, then try the mock exam.</p>
            ) : (
              <ol className="dc-qs">{qs.map((q, i) => <Check1 key={q.id} q={q} n={i + 1} />)}</ol>
            )}
            <div className="mk-row mk-foot">
              {at > 0 ? <a className="mk-btn" href={courseHash({ course: 'dm', topic: flat[at - 1].topic.id })}><ArrowLeft size={14} /> {flat[at - 1].title}</a> : <span />}
              {at < flat.length - 1 ? <a className="mk-btn primary" href={courseHash({ course: 'dm', topic: flat[at + 1].topic.id })}>{flat[at + 1].title} <ArrowRight size={14} /></a> : <span />}
            </div>
          </>
        ) : (
          <>
            <h1 className="mk-h1">Data Mining</h1>
            <p className="mk-muted">Study cards and self-check questions, topic by topic. Open a topic: its card first (idea, formula, worked example, the usual exam trap), then its questions from the mock exam bank, with no timer and no score. For a timed paper use the <a href={mockHash({ course: 'dm' })}>mock exam</a>.</p>
            <p className="mk-muted"><b>Exam+</b> topics carry the most exam points, <b>Core</b> are the ideas they build on, <b>Basic</b> is background.</p>
            {route.topic && <p className="mk-warn" data-testid="course-unknown">There is no topic “{route.topic}” in this course. Pick one below.</p>}
            {unmapped > 0 && <p className="mk-warn">{unmapped} study card{unmapped === 1 ? '' : 's'} could not be matched to a topic.</p>}
            <PartList parts={parts} />
          </>
        )}
      </div>
    </div>
  )
}
