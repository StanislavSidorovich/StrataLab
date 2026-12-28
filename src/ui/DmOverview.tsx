// The overview of one chapter of the Data Mining course (`#course=dm&chapter=<id>`): the "Why this topic" card of the DBMS page
// (src/ui/whyCard.css), with the chapter's topics as links and their progress marks, so a learner sees the whole before 2.1 and
// knows what to come back to. The Introduction's is also the map of the course. Texts: src/data/dmWhy.ts.
import { ArrowRight, CheckCircle2, ClipboardCheck, Lightbulb } from 'lucide-react'
import { courseHash } from '../core/courseLink'
import { chapterHasTest } from '../core/dmTest'
import { isRight, type DmProgress } from '../core/dmProgress'
import type { ExamBank } from '../core/examBank'
import { DM_EXAM_FACTS, DM_TOPIC_ANSWERS, DM_WHY } from '../data/dmWhy'
import type { CourseChapter } from './DmParts'
import { Prose } from './Prose'
import './whyCard.css'

/** The same mark as in the list on the left: answered correctly out of all, or a tick. */
function Mark({ ids, progress }: { ids: string[]; progress: DmProgress }) {
  const done = ids.filter((id) => isRight(progress[id])).length
  if (!ids.length) return null
  return (
    <span className="dc-ov-mark" data-testid="overview-mark">
      {done === ids.length ? <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} aria-label="All answered" /> : `${done}/${ids.length}`}
    </span>
  )
}

export function DmOverview({ bank, chapters, part, progress }: { bank: ExamBank; chapters: CourseChapter[]; part: CourseChapter; progress: DmProgress }) {
  const n = chapters.findIndex((c) => c.id === part.id) + 1
  const why = DM_WHY[part.id]
  const first = part.topics.find((t) => t.ids.some((id) => !isRight(progress[id]))) ?? part.topics[0]
  const isMap = part.id === 'intro'
  return (
    <article className="dc-ov" data-testid="chapter-overview" data-chapter={part.id}>
      <h1 className="mk-h1">
        {n}. {part.name}
      </h1>
      {why && (
        <aside className="why" aria-label="Why this chapter">
          <div className="why-head">
            <Lightbulb size={15} aria-hidden className="why-icon" />
            <p className="why-title" data-testid="overview-builds">{why.buildsOn}</p>
          </div>
          <div className="why-body">
            <div className="why-cols">
              <p className="why-p" data-testid="overview-problem">
                <b>The problem. </b>
                <Prose text={why.problem} />
              </p>
              <p className="why-p" data-testid="overview-work">
                <b>At work. </b>
                <Prose text={why.atWork} />
              </p>
              <div className="why-trap" data-testid="overview-trap">
                <div className="why-label">Exam trap</div>
                <p className="why-p">
                  <Prose text={why.trap} />
                </p>
              </div>
            </div>
          </div>
        </aside>
      )}
      {isMap && (
        <section data-testid="course-map">
          <h2 className="why-label">The course, in the order of a project</h2>
          <ol className="dc-ov-map">
            {chapters.map((c, i) => (
              <li key={c.id}>
                {c.id === part.id ? (
                  <b>
                    {i + 1}. {c.name}
                  </b>
                ) : (
                  <a href={courseHash({ course: 'dm', chapter: c.id })} data-testid="map-link" data-chapter={c.id}>
                    {i + 1}. {c.name}
                  </a>
                )}
                <span className="mk-muted"> {DM_WHY[c.id]?.line}</span>
              </li>
            ))}
          </ol>
          <p className="dc-ov-exam" data-testid="exam-facts">
            <b>The exam: </b>
            {DM_EXAM_FACTS}
          </p>
        </section>
      )}
      <section>
        <h2 className="why-label">Inside</h2>
        <ol className={part.topics.length > 20 ? 'dc-ov-inside dc-ov-long' : 'dc-ov-inside'}>
          {part.topics.map((t, i) => (
            <li key={t.topic.id}>
              <span className="dc-ov-n">
                {n}.{i + 1}
              </span>
              <span className="dc-ov-t">
                <a href={courseHash({ course: 'dm', topic: t.topic.id })} data-testid="overview-topic" data-topic={t.topic.id}>
                  {t.title}
                </a>
                <span className="mk-muted"> {DM_TOPIC_ANSWERS[t.topic.id]}</span>
              </span>
              <Mark ids={t.ids} progress={progress} />
            </li>
          ))}
        </ol>
      </section>
      <div className="mk-row dc-ov-go">
        {first && (
          <a className="mk-btn primary" href={courseHash({ course: 'dm', topic: first.topic.id })} data-testid="overview-start">
            Open {n}.{part.topics.indexOf(first) + 1} <ArrowRight size={14} />
          </a>
        )}
        {chapterHasTest(bank, part.id) && (
          <a className="mk-btn" href={courseHash({ course: 'dm', test: part.id })} data-testid="overview-test">
            <ClipboardCheck size={14} /> Test this chapter
          </a>
        )}
      </div>
    </article>
  )
}
