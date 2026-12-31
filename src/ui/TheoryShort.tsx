// The screen of "Theory in short", for every course that has one (Data Mining: DmTheory.tsx, DBMS: DbmsTheory.tsx): short
// chapters to read before testing yourself. The list of chapters on the left (a select on a phone), one chapter as a row of tabs
// with Back / Next and the arrow keys; every tab is an address of its own, so the browser's Back goes to the one before.
// Printing gives the whole chapter with the tasks' answers. Rules: src/core/dmShort.ts.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Printer } from 'lucide-react'
import { chapterCount, isRead, placeOf, stepFrom, tabsOf, type ShortChapter, type ShortSeen } from '../core/dmShort'
import { CourseButtons, type CourseButtonsProps } from './CourseButtons'
import { PracticeNav } from './PracticeNav'
import { ShortPickTask } from './ShortPick'
import './dmShort.css'

export interface TheoryBook {
  chapters: ShortChapter[]
  minutes: number
  /** on the printed sheet: the course's name */
  course: string
  /** the chapter and tab of the address */
  theory: string
  tab?: string
  hashOf: (chapter: string, tab: string) => string
  /** the course's two buttons at the top of the list (CourseButtons.tsx) */
  entry: { id: CourseButtonsProps['id']; mock: string; mockNote?: string }
  /** the way out of the section, above the chapters, when it is not one of those buttons */
  back?: { href: string; label: string }
  /** a text with its `<!--fig:name-->` marks replaced by the figures */
  figures: (html: string) => string
  /** a "Read more" link */
  linkHref: (topic: string) => string
  /** a line above the list of chapters' first page: how to use the section */
  intro?: string
  useSeen: () => ShortSeen
  see: (chapter: string, tab: string) => void
  /** under the last chapter's last tab */
  end: ReactNode
  /** at the top of a chapter's last tab: the way to its test */
  chapterEnd?: (c: ShortChapter) => ReactNode
  /** rows of the list on the left, under the chapters */
  railExtra?: ReactNode
  /** a page of its own inside the frame, for a `single` chapter (DG "Exam sprint"); null: the chapter's text */
  panel?: (c: ShortChapter) => ReactNode
}

/** How long a chapter takes, as shown. */
const timeOf = (c: ShortChapter) => c.time ?? `${c.minutes} min`

const Book = createContext<TheoryBook>(null!)

function Html({ html, className }: { html: string; className?: string }) {
  const { figures } = useContext(Book)
  return <div className={className} dangerouslySetInnerHTML={{ __html: figures(html) }} />
}
/** a task or an answer is a line of text, or blocks of its own (a lead and its parts) */
const Text = ({ html }: { html: string }) => <Html html={html.startsWith('<') ? html : `<p>${html}</p>`} />

function Mix({ c }: { c: ShortChapter }) {
  const { figures } = useContext(Book)
  return (
    <>
    {c.mixIntro && <Html html={c.mixIntro} className="th-mixintro" />}
    <table className="th-mix">
      <thead>
        <tr><th>Pair</th><th>First</th><th>Second</th></tr>
      </thead>
      <tbody>
        {c.mix.map((m) => (
          <tr key={`${m.a}/${m.b}`}>
            <th scope="row">{m.b ? `${m.a} / ${m.b}` : m.a}</th>
            {/* one sentence about both (BI), else one cell for each */}
            <td data-h={m.y ? m.a : ''} colSpan={m.y ? undefined : 2} dangerouslySetInnerHTML={{ __html: figures(m.x) }} />
            {!!m.y && <td data-h={m.b} dangerouslySetInnerHTML={{ __html: figures(m.y) }} />}
          </tr>
        ))}
      </tbody>
    </table>
    </>
  )
}

function Task({ question, answer, id, pick, keep }: { question: string; answer: string; id: string; pick?: ShortChapter['pick']; keep?: string }) {
  const [open, setOpen] = useState(false)
  const show = (
    <button type="button" className={pick ? 'mk-btn' : 'mk-btn primary'} aria-expanded={open} aria-controls={id} onClick={(e) => e.detail <= 1 && setOpen(!open)} data-testid="theory-show">
      {open ? 'Hide the answer' : 'Show the answer'}
    </button>
  )
  return (
    <>
      {pick?.help && (
        <details className="th-remind th-help" data-testid="theory-help">
          <summary>{pick.help.label}</summary>
          <Html html={pick.help.html} />
        </details>
      )}
      {pick ? <ShortPickTask pick={pick}>{show}</ShortPickTask> : <><Text html={question} />{show}</>}
      <div className="th-answer" id={id} hidden={!open} data-testid="theory-answer">
        <Text html={answer} />
        {keep && <Html html={keep} className="th-keep" />}
      </div>
    </>
  )
}

function Try({ c }: { c: ShortChapter }) {
  return (
    <div className="th-tryrow">
      <div className="th-try">
        <Task question={c.question} answer={c.answer} id="th-answer" pick={c.pick} keep={c.reminderAfter ? c.reminder : undefined} />
        {c.extraTasks?.map((t, i) => (
          <div key={i} className="th-try-next">
            <Task question={t.question} answer={t.answer} id={`th-answer-${i + 2}`} pick={t.pick} keep={c.reminderAfter ? c.reminder : undefined} />
          </div>
        ))}
      </div>
      {c.reminder && !c.reminderAfter && <aside className="th-remind" data-testid="theory-reminder" aria-label="Reminder"><Html html={c.reminder} /></aside>}
    </div>
  )
}

function Also({ c }: { c: ShortChapter }) {
  return (
    <dl className="th-also">
      {c.also.map((a) => (
        <div key={a.term}>
          <dt>{a.term}</dt>
          <dd dangerouslySetInnerHTML={{ __html: a.text }} />
        </div>
      ))}
    </dl>
  )
}

function More({ c, last }: { c: ShortChapter; last: boolean }) {
  const book = useContext(Book)
  return (
    <>
      {book.chapterEnd?.(c)}
      <div className="th-more">
        {c.extra && <Html html={c.extra} className="th-extra" />}
        {c.also.length > 0 && <h2 className="th-h">Also in this chapter, one line each</h2>}
        {c.also.length > 0 && <Also c={c} />}
        {c.links.length > 0 && (
          <>
            <h2 className="th-h">Read more</h2>
            <ul className="th-links">
              {c.links.map((l) => (
                <li key={l.topic}><a href={book.linkHref(l.topic)} data-testid="theory-link">{l.name}</a></li>
              ))}
            </ul>
          </>
        )}
      </div>
      {last && (
        <div className="mk-row th-done" data-testid="theory-end">
          {book.end}
        </div>
      )}
    </>
  )
}

function Panel({ c, tab, last }: { c: ShortChapter; tab: string; last: boolean }) {
  const { end } = useContext(Book)
  if (tab === 'ideas') return <><Html html={c.ideas} />{c.single && last && <div className="mk-row th-done" data-testid="theory-end">{end}</div>}</>
  if (tab === 'mix') return <><h2 className="th-h">Easy to mix up</h2><Mix c={c} /></>
  if (tab === 'try') return <><h2 className="th-h">Try it</h2><Try c={c} /></>
  if (tab === 'more') return <More c={c} last={last} />
  const t = c.topics.find((x) => x.id === tab)!
  return <><h2 className="th-h">{t.title}</h2><Html html={t.html} /></>
}

/** The whole chapter on paper: no tabs, no buttons, the answer open. Only the printer sees it. */
function Printed({ c }: { c: ShortChapter }) {
  // the portal keeps the context
  const { course } = useContext(Book)
  return createPortal(
    <div className={c.single ? 'th-print th-text th-print-table' : 'th-print th-text'} data-testid="theory-print">
      <h1>{c.single ? c.title : `${c.title} in short`}</h1>
      <p>{course}{c.time ? '' : ` · ${c.minutes} minutes`}</p>
      <h2>{tabsOf(c)[0].label}</h2>
      <Html html={c.ideas} />
      {c.topics.map((t) => <section key={t.id}><h2>{t.title}</h2><Html html={t.html} /></section>)}
      {!c.single && <><h2>Easy to mix up</h2><Mix c={c} /></>}
      {!c.single && <><section>
        <h2>Try it</h2>
        <Text html={c.question} />
        {c.reminder && <Html html={c.reminder} className="th-remind" />}
        <Text html={c.answer} />
        {c.extraTasks?.map((t, i) => (
          <div key={i}>
            <Text html={t.question} />
            <Text html={t.answer} />
          </div>
        ))}
      </section>
      {c.extra && <Html html={c.extra.replace('<details', '<details open')} className="th-extra" />}
      {c.also.length > 0 && <h2>Also in this chapter, one line each</h2>}
      {c.also.length > 0 && <Also c={c} />}
      </>}
    </div>,
    document.body,
  )
}

/** The list on the left: the course's two buttons and the chapters. The theory screen and the course's test screens share it. */
export function ShortRail({ book, current, onTheoryPage }: { book: Pick<TheoryBook, 'chapters' | 'minutes' | 'entry' | 'back' | 'hashOf' | 'useSeen' | 'railExtra'>; /** the chapter on screen, or null */ current: number | null; onTheoryPage: boolean }) {
  const CHAPTERS = book.chapters
  const seen = book.useSeen()
  const hashOf = (i: number) => book.hashOf(CHAPTERS[i].id, tabsOf(CHAPTERS[i])[0].id)
  return (
    <PracticeNav reserved={0} fallback={232}>
      <CourseButtons id={book.entry.id} chapters={chapterCount(CHAPTERS)} minutes={book.minutes} onTheoryPage={onTheoryPage} openTheory={onTheoryPage ? undefined : () => (location.hash = hashOf(0))} mockNote={book.entry.mockNote} openMock={() => (location.hash = book.entry.mock)} />
      <ul className="dc-rail" data-testid="theory-rail">
        {book.back && (
          <li>
            <a className="dc-rail-row th-rail-back" href={book.back.href} data-testid="theory-rail-back">
              <span className="dc-rail-n"><ArrowLeft size={13} aria-hidden="true" /></span>
              <span className="dc-rail-t">{book.back.label}</span>
            </a>
          </li>
        )}
        <li className="th-rail-head">Chapters</li>
        {CHAPTERS.map((x, i) => (
          <li key={x.id}>
            <a className="dc-rail-row th-rail-row" href={hashOf(i)} aria-current={i === current ? 'true' : undefined} data-testid="theory-chapter" data-chapter={x.id}>
              <span className="dc-rail-n">{x.num ?? i + 1}</span>
              <span className="dc-rail-t">{x.title}</span>
              <span className="dc-rail-c">{isRead(seen, x) ? <Check size={14} aria-label="read" /> : timeOf(x)}</span>
            </a>
          </li>
        ))}
        {book.railExtra}
      </ul>
    </PracticeNav>
  )
}

export function TheoryShort({ book }: { book: TheoryBook }) {
  const CHAPTERS = book.chapters
  const hashOf = (chapter: number, tab: number) => book.hashOf(CHAPTERS[chapter].id, tabsOf(CHAPTERS[chapter])[tab].id)
  const goTo = (chapter: number, tab: number) => {
    location.hash = hashOf(chapter, tab)
  }
  const place = placeOf(CHAPTERS, book.theory, book.tab)
  const c = CHAPTERS[place.chapter]
  const tabs = tabsOf(c)
  const tab = tabs[place.tab]
  const seen = book.useSeen()
  const main = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // the arrows move the focus along with the selection when it was on a tab
  const refocus = useRef(false)
  const own = book.panel?.(c)
  const back = stepFrom(CHAPTERS, place, -1)
  const next = stepFrom(CHAPTERS, place, 1)

  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
    if (!place.unknown) book.see(c.id, tab.id)
    if (refocus.current) {
      refocus.current = false
      list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    }
  }, [c.id, tab.id, place.unknown])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      const el = e.target as HTMLElement
      // a field, a dialog and the rail's resize handle keep their own arrows
      if (el.closest?.('input, select, textarea, [contenteditable="true"], [role="dialog"], [role="separator"], dialog')) return
      const onTabs = !!list.current?.contains(el)
      const to =
        e.key === 'ArrowLeft' ? back : e.key === 'ArrowRight' ? next
        : onTabs && e.key === 'Home' ? { chapter: place.chapter, tab: 0 }
        : onTabs && e.key === 'End' ? { chapter: place.chapter, tab: tabs.length - 1 }
        : null
      if (!to) return
      e.preventDefault()
      refocus.current = onTabs
      goTo(to.chapter, to.tab)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // a double click is one step
  const step = (to: { chapter: number; tab: number } | null) => (e: React.MouseEvent) => e.detail <= 1 && to && goTo(to.chapter, to.tab)

  return (
    <Book.Provider value={book}>
      <ShortRail book={book} current={place.chapter} onTheoryPage />
      <div className="dc-main" ref={main}>
        <div className="dc-select">
          <select className="field w-full" aria-label="Chapter" value={c.id} onChange={(e) => goTo(CHAPTERS.findIndex((x) => x.id === e.target.value), 0)} data-testid="theory-select">
            {CHAPTERS.map((x, i) => (
              <option key={x.id} value={x.id}>{x.num ?? i + 1}. {x.title} · {timeOf(x)}{isRead(seen, x) ? ' ✓' : ''}</option>
            ))}
          </select>
        </div>
        <div className="mk-wrap th-wrap" data-testid="theory" data-chapter={c.id} data-tab={tab.id}>
          {place.unknown && (
            <p className="mk-warn" role="status" data-testid="theory-unknown">
              There is no {place.unknown.what} “{place.unknown.value}” in Theory in short. {place.unknown.what === 'chapter' ? 'This is the first chapter.' : 'This is the start of the chapter.'}
            </p>
          )}
          <div className="th-head">
            <h1 className="mk-h1">{c.single ? c.title : `${c.title} in short`}</h1>
            <span className="mk-muted">{c.single ? '' : c.num ? `Chapter ${c.num} · ` : `Chapter ${place.chapter + 1} of ${CHAPTERS.length} · `}{c.time ?? `${c.minutes} ${c.minutes === 1 ? 'minute' : 'minutes'}`}</span>
            <button type="button" className="mk-btn th-printbtn" onClick={() => window.print()} data-testid="theory-do-print"><Printer size={14} aria-hidden="true" /> {c.single ? 'Print table' : 'Print chapter'}</button>
          </div>
          {book.intro && !c.single && <p className="th-intro" data-testid="theory-intro">{book.intro}</p>}
          <div className="th-bar">
            <div className="th-tabs" role="tablist" aria-label={`Parts of ${c.title}`} ref={list}>
              {tabs.map((t, i) => (
                <button key={t.id} type="button" role="tab" id={`th-tab-${t.id}`} aria-selected={i === place.tab} aria-controls="th-panel" tabIndex={i === place.tab ? 0 : -1} data-tab={t.id} onClick={() => i !== place.tab && goTo(place.chapter, i)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="th-nav" title="The left and right arrow keys work too">
              <button type="button" className="mk-btn" disabled={!back} onClick={step(back)} data-testid="theory-back"><ArrowLeft size={14} aria-hidden="true" /> Back</button>
              <button type="button" className="mk-btn primary" disabled={!next} onClick={step(next)} data-testid="theory-next">
                {next && next.chapter !== place.chapter ? 'Next chapter' : 'Next'} <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
          {/* the key closes an open answer on every move */}
          <div className={own ? 'th-own' : 'mk-card th-panel th-text'} role="tabpanel" id="th-panel" aria-labelledby={`th-tab-${tab.id}`} tabIndex={0} key={`${c.id}:${tab.id}`}>
            {own ?? <Panel c={c} tab={tab.id} last={place.chapter === CHAPTERS.length - 1} />}
          </div>
        </div>
      </div>
      <Printed key={c.id} c={c} />
    </Book.Provider>
  )
}
