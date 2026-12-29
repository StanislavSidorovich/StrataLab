// "Theory in short" (`#course=dm&theory=<chapter>&tab=<tab>`): nine short chapters to read before testing yourself. The list of
// chapters on the left (a select on a phone), one chapter as a row of tabs with Back / Next and the arrow keys; every tab is an
// address of its own, so the browser's Back goes to the one before. Printing gives the whole chapter with the task's answer.
// Rules: src/core/dmShort.ts; texts and figures: src/data/dmShort/ (scripts/dm-short-build.py).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Printer } from 'lucide-react'
import { courseHash, type CourseRoute } from '../core/courseLink'
import { isRead, placeOf, stepFrom, tabsOf, type ShortChapter } from '../core/dmShort'
import { mockHash } from '../core/mockLink'
import data from '../data/dmShort/chapters.json'
import { SHORT_MINUTES } from './dmShortTotal'
import { PracticeNav } from './PracticeNav'
import { withFigures } from './DmShortFigure'
import { seeTab, useShortSeen } from './dmShortStore'
import './dmShort.css'

const CHAPTERS = data as ShortChapter[]

const hashOf = (chapter: number, tab: number) => courseHash({ course: 'dm', theory: CHAPTERS[chapter].id, tab: tabsOf(CHAPTERS[chapter])[tab].id })
const goTo = (chapter: number, tab: number) => {
  location.hash = hashOf(chapter, tab)
}

const Html = ({ html, className }: { html: string; className?: string }) => <div className={className} dangerouslySetInnerHTML={{ __html: withFigures(html) }} />
/** a task or an answer is a line of text, or blocks of its own (a lead and its parts) */
const Text = ({ html }: { html: string }) => <Html html={html.startsWith('<') ? html : `<p>${html}</p>`} />

function Mix({ c }: { c: ShortChapter }) {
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
            <th scope="row">{m.a} / {m.b}</th>
            <td data-h={m.a} dangerouslySetInnerHTML={{ __html: withFigures(m.x) }} />
            <td data-h={m.b} dangerouslySetInnerHTML={{ __html: withFigures(m.y) }} />
          </tr>
        ))}
      </tbody>
    </table>
    </>
  )
}

function Try({ c }: { c: ShortChapter }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="th-tryrow">
    <div className="th-try">
      <Text html={c.question} />
      <button type="button" className="mk-btn primary" aria-expanded={open} aria-controls="th-answer" onClick={(e) => e.detail <= 1 && setOpen(!open)} data-testid="theory-show">
        {open ? 'Hide the answer' : 'Show the answer'}
      </button>
      <div className="th-answer" id="th-answer" hidden={!open} data-testid="theory-answer">
        <Text html={c.answer} />
      </div>
    </div>
    {c.reminder && <aside className="th-remind" data-testid="theory-reminder" aria-label="Reminder"><Html html={c.reminder} /></aside>}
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
  return (
    <>
      <div className="th-more">
        {c.extra && <Html html={c.extra} className="th-extra" />}
        <h2 className="th-h">Also in this chapter, one line each</h2>
        <Also c={c} />
        <h2 className="th-h">Read more</h2>
        <ul className="th-links">
          {c.links.map((l) => (
            <li key={l.topic}><a href={courseHash({ course: 'dm', topic: l.topic })} data-testid="theory-link">{l.name}</a></li>
          ))}
        </ul>
      </div>
      {last && (
        <div className="mk-row th-done" data-testid="theory-end">
          <span>That was the last chapter. Now test yourself:</span>
          <a className="mk-btn primary" href={courseHash({ course: 'dm', sprint: true })} data-testid="theory-sprint">Exam sprint</a>
          <a className="mk-btn" href={mockHash({ course: 'dm' })} data-testid="theory-mock">Mock exam</a>
        </div>
      )}
    </>
  )
}

function Panel({ c, tab, last }: { c: ShortChapter; tab: string; last: boolean }) {
  if (tab === 'ideas') return <Html html={c.ideas} />
  if (tab === 'mix') return <><h2 className="th-h">Easy to mix up</h2><Mix c={c} /></>
  if (tab === 'try') return <><h2 className="th-h">Try it</h2><Try c={c} /></>
  if (tab === 'more') return <More c={c} last={last} />
  const t = c.topics.find((x) => x.id === tab)!
  return <><h2 className="th-h">{t.title}</h2><Html html={t.html} /></>
}

/** The whole chapter on paper: no tabs, no buttons, the answer open. Only the printer sees it. */
function Printed({ c }: { c: ShortChapter }) {
  return createPortal(
    <div className="th-print th-text" data-testid="theory-print">
      <h1>{c.title} in short</h1>
      <p>Data Mining · {c.minutes} minutes</p>
      <h2>Four ideas</h2>
      <Html html={c.ideas} />
      {c.topics.map((t) => <section key={t.id}><h2>{t.title}</h2><Html html={t.html} /></section>)}
      <h2>Easy to mix up</h2>
      <Mix c={c} />
      <section>
        <h2>Try it</h2>
        <Text html={c.question} />
        {c.reminder && <Html html={c.reminder} className="th-remind" />}
        <Text html={c.answer} />
      </section>
      {c.extra && <Html html={c.extra.replace('<details', '<details open')} className="th-extra" />}
      <h2>Also in this chapter, one line each</h2>
      <Also c={c} />
    </div>,
    document.body,
  )
}

export default function DmTheory({ route }: { route: CourseRoute }) {
  const place = placeOf(CHAPTERS, route.theory!, route.tab)
  const c = CHAPTERS[place.chapter]
  const tabs = tabsOf(c)
  const tab = tabs[place.tab]
  const seen = useShortSeen()
  const main = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // the arrows move the focus along with the selection when it was on a tab
  const refocus = useRef(false)
  const back = stepFrom(CHAPTERS, place, -1)
  const next = stepFrom(CHAPTERS, place, 1)

  useEffect(() => {
    main.current?.scrollTo({ top: 0 })
    if (!place.unknown) seeTab(c.id, tab.id)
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
    <>
      <PracticeNav reserved={0} fallback={232}>
        <ul className="dc-rail" data-testid="theory-rail">
          <li>
            <a className="dc-rail-row th-rail-back" href={courseHash({ course: 'dm' })}>
              <span className="dc-rail-n"><ArrowLeft size={13} aria-hidden="true" /></span>
              <span className="dc-rail-t">All topics</span>
            </a>
          </li>
          <li className="th-rail-head">Theory in short · {SHORT_MINUTES} min</li>
          {CHAPTERS.map((x, i) => (
            <li key={x.id}>
              <a className="dc-rail-row th-rail-row" href={hashOf(i, 0)} aria-current={i === place.chapter ? 'true' : undefined} data-testid="theory-chapter" data-chapter={x.id}>
                <span className="dc-rail-n">{i + 1}</span>
                <span className="dc-rail-t">{x.title}</span>
                <span className="dc-rail-c">{isRead(seen, x) ? <Check size={14} aria-label="read" /> : `${x.minutes} min`}</span>
              </a>
            </li>
          ))}
        </ul>
      </PracticeNav>
      <div className="dc-main" ref={main}>
        <div className="dc-select">
          <select className="field w-full" aria-label="Chapter" value={c.id} onChange={(e) => goTo(CHAPTERS.findIndex((x) => x.id === e.target.value), 0)} data-testid="theory-select">
            {CHAPTERS.map((x, i) => (
              <option key={x.id} value={x.id}>{i + 1}. {x.title} · {x.minutes} min{isRead(seen, x) ? ' ✓' : ''}</option>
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
            <h1 className="mk-h1">{c.title} in short</h1>
            <span className="mk-muted">Chapter {place.chapter + 1} of {CHAPTERS.length} · {c.minutes} minutes</span>
            <button type="button" className="mk-btn th-printbtn" onClick={() => window.print()} data-testid="theory-do-print"><Printer size={14} aria-hidden="true" /> Print chapter</button>
          </div>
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
          <div className="mk-card th-panel th-text" role="tabpanel" id="th-panel" aria-labelledby={`th-tab-${tab.id}`} tabIndex={0} key={`${c.id}:${tab.id}`}>
            <Panel c={c} tab={tab.id} last={place.chapter === CHAPTERS.length - 1} />
          </div>
        </div>
      </div>
      <Printed key={c.id} c={c} />
    </>
  )
}
