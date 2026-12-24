// "My mistakes" (`#course=dm&mistakes=1`): the questions of the course and of the mock exam still wrong, one per screen on the
// same question view as a topic's page. The list is fixed when the screen opens, so it does not jump under the learner: a
// question put right leaves it at the end ("Again") or on the next opening. Rules: src/core/dmMistakes.ts.
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { courseHash } from '../core/courseLink'
import { MISTAKES_HASH, mistakeIds } from '../core/dmMistakes'
import type { BankQuestion, ExamBank } from '../core/examBank'
import { readProgress, recordDm, useDmProgress } from './dmProgressStore'

export interface MistakeAnswer {
  picked: number | boolean | null
  checked: boolean
}
interface ViewProps {
  q: BankQuestion
  n: number
  total: number
  st: MistakeAnswer
  onChange: (a: MistakeAnswer) => void
  onCheck: (right: boolean) => void
}

const ALL_TOPICS = courseHash({ course: 'dm' })

export function DmMistakes({ bank, topics, at, View }: { bank: ExamBank; topics: { topic: { id: string }; title: string; ids: string[] }[]; /** the question the address names */ at?: string; View: ComponentType<ViewProps> }) {
  const progress = useDmProgress()
  const [ids, setIds] = useState(() => mistakeIds(readProgress(), topics))
  const [index, setIndex] = useState(() => Math.max(0, ids.indexOf(at ?? '')))
  const [answers, setAnswers] = useState<Record<string, MistakeAnswer>>({})
  const [done, setDone] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = done ? undefined : ids[index]
  const q = bank.questions.find((x) => x.id === id)
  const topic = topics.find((t) => t.topic.id === q?.topic)
  // a reload or Back returns to the question on screen
  useEffect(() => {
    history.replaceState(null, '', id ? `${MISTAKES_HASH}&at=${id}` : MISTAKES_HASH)
    root.current?.closest('.dc-main')?.scrollTo({ top: 0 })
  }, [id])
  const left = mistakeIds(progress, topics)
  const fixed = ids.filter((x) => progress[x] !== 'w').length
  const again = () => {
    setIds(mistakeIds(readProgress(), topics))
    setAnswers({})
    setIndex(0)
    setDone(false)
  }
  return (
    <div data-testid="dm-mistakes" ref={root}>
      <a className="mk-link dc-back" href={ALL_TOPICS} data-testid="mistakes-back"><ArrowLeft size={14} aria-hidden="true" /> All topics</a>
      <h1 className="mk-h1">My mistakes</h1>
      {!ids.length ? (
        <p className="mk-card" data-testid="mistakes-empty">Nothing to review. Questions you get wrong, on a topic’s page or in the mock exam, are collected here until you answer them correctly.</p>
      ) : done ? (
        <div className="mk-card" data-testid="mistakes-done">
          <p className="dc-score">{fixed} of {ids.length} put right</p>
          <p data-testid="mistakes-left">{left.length ? `${left.length} mistake${left.length === 1 ? '' : 's'} left.` : 'No mistakes left.'}</p>
          <div className="mk-row">
            {left.length > 0 && <button type="button" className="mk-btn primary" onClick={again} data-testid="mistakes-again">Again: the {left.length} left</button>}
            <a className="mk-btn" href={ALL_TOPICS}>All topics</a>
          </div>
        </div>
      ) : (
        <>
          <p className="mk-muted">Questions you got wrong and have not put right yet, grouped by topic. Answer one correctly and it leaves the list.</p>
          <div role="group" aria-label="Mistakes" className="ps-chips">
            {ids.map((x, i) => {
              const ok = progress[x] !== 'w'
              return (
                <button key={x} type="button" className="ps-chip" data-solved={ok || undefined} aria-current={i === index ? 'step' : undefined} aria-label={`Question ${i + 1}${ok ? ', put right' : ''}`} onClick={() => setIndex(i)}>{i + 1}</button>
              )
            })}
          </div>
          {q && (
            <>
              <p className="dc-mtopic" data-testid="mistakes-topic">
                <b>{topic?.title}</b>
                <a className="mk-link" href={courseHash({ course: 'dm', topic: q.topic })} data-testid="mistakes-card">Study card</a>
              </p>
              <View
                key={q.id}
                q={q}
                n={index + 1}
                total={ids.length}
                st={answers[q.id] ?? { picked: null, checked: false }}
                onChange={(a) => setAnswers((m) => ({ ...m, [q.id]: a }))}
                onCheck={(right) => recordDm(q.id, right)}
              />
            </>
          )}
          <div className="mk-row dc-testnav">
            <button type="button" className="mk-btn" disabled={index === 0} onClick={() => setIndex(index - 1)} data-testid="mistakes-prev"><ArrowLeft size={14} /> Prev</button>
            {index < ids.length - 1 && <button type="button" className="mk-btn" onClick={() => setIndex(index + 1)} data-testid="mistakes-next">Next <ArrowRight size={14} /></button>}
            <button type="button" className={`mk-btn${index >= ids.length - 1 ? ' primary' : ''}`} onClick={(e) => e.detail <= 1 && setDone(true)} data-testid="mistakes-finish">Finish</button>
          </div>
        </>
      )}
    </div>
  )
}
