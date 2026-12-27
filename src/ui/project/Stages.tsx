// The map of stages at the top of a step and the parts of the code (`blocks` of a lesson). Texts: src/core/projectStages.ts.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, ListTree } from 'lucide-react'
import { STAGES, stageName } from '../../core/projectStages'
import type { CodeBlock } from '../../data/triggerProject/types'
import { Words } from './Words'

/** `onPick` is for a step with code: a stage leads to its card. On a step that is only read the map just shows the stage. */
export function StageMap({ stage, open, onPick, extra }: { stage: number; open: boolean; onPick?: (n: number) => void; /** stands at the end of the row, and stays in sight with it */ extra?: ReactNode }) {
  // what sticks below the header and the map (the row of levels, the tiles, the tables) has to know how tall they and the page are
  const map = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = map.current!
    const page = el.closest<HTMLElement>('.tp-root')
    const head = page?.querySelector<HTMLElement>('.mk-top')
    const seen = new ResizeObserver(() => {
      page?.style.setProperty('--tp-map-h', `${el.offsetHeight}px`)
      page?.style.setProperty('--tp-page-h', `${page.clientHeight}px`)
      // a header that scrolls away takes nothing from the room below
      if (head) page?.style.setProperty('--tp-head-h', `${getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0}px`)
    })
    seen.observe(el)
    if (page) seen.observe(page)
    if (head) seen.observe(head)
    return () => seen.disconnect()
  }, [])
  return (
    <>
    <section className="tp-map" ref={map} aria-label="How a database rule is built" data-testid="project-stages" data-current={stage}>
        <ol className="tp-map-row">
          {STAGES.map((s) => {
            const inside = <><span className="tp-map-n">{s.n}</span> <span className="tp-map-t">{s.name}</span></>
            return (
              <li key={s.n} aria-current={s.n === stage ? 'step' : undefined}>
                {onPick ? <button type="button" title={s.what} onClick={() => onPick(s.n)} data-testid={`stage-${s.n}`}>{inside}</button> : <span className="tp-map-i" title={s.what}>{inside}</span>}
              </li>
            )
          })}
        </ol>
        {extra}
    </section>
      {/* under the map and not in it: it scrolls away, the map that stays is one row */}
      <p className="tp-map-now" data-testid="stage-now"><b>{stage}. {stageName(stage)}.</b> {STAGES[stage - 1].what}</p>
      <details className="mk-ref tp-map-more" open={open} data-testid="stage-all">
        <summary>How a database rule is built: all seven stages</summary>
        <ol className="tp-map-all">
          {STAGES.map((s) => <li key={s.n}><span className="tp-map-n">{s.n}</span><div><b>{s.name}.</b> {s.what} <span className="mk-muted">{s.detail}</span></div></li>)}
        </ol>
      </details>
    </>
  )
}

/** The stage a card belongs to, above its title. */

/** The head of a stage: a band with the number, the name and what one does here. */
export const StageHead = ({ n, say }: { n: number; /** stands in place of the words of the stage */ say?: ReactNode }) => (
  <span className="tp-stage-head">
    <span className="tp-stage-tag"><span className="tp-stage-num"><span className="tp-sr">Stage </span>{n}<span className="tp-sr">: </span></span><span className="tp-stage-name">{stageName(n)}</span></span>
    <span className="tp-fold-say">{say ?? STAGES[n - 1].does}</span>
  </span>
)

/**
 * What is read before writing, one card a stage: the head folds it to that line and opens it again. What is folded stays on the
 * page (hidden), so the ticks of Guess first and the rows shown survive.
 */
export function Fold({ n, folded, summary, onToggle, children, className = '' }: { n: number; folded: boolean; summary: ReactNode; onToggle: () => void; children: ReactNode; className?: string }) {
  const id = useId()
  const body = useRef<HTMLDivElement>(null)
  // "until-found" lets Ctrl+F look inside and open it; where the browser does not know it, plain hidden
  useLayoutEffect(() => {
    const el = body.current!
    if (folded) el.setAttribute('hidden', 'onbeforematch' in document.body ? 'until-found' : '')
    else el.removeAttribute('hidden')
  }, [folded])
  const found = useRef(onToggle)
  found.current = onToggle
  useEffect(() => {
    const el = body.current!
    const open = () => found.current()
    el.addEventListener('beforematch', open)
    return () => el.removeEventListener('beforematch', open)
  }, [])
  return (
    <div className={`tp-fold ${className}`} data-fold={n} data-folded={folded || undefined} data-stage={n} tabIndex={-1}>
      <button type="button" className="tp-fold-line" aria-expanded={!folded} aria-controls={id} onClick={onToggle} data-testid={`fold-${n}`}>
        {folded ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        <StageHead n={n} say={folded ? summary : undefined} />
      </button>
      <div className="tp-fold-body" id={id} ref={body}>{children}</div>
    </div>
  )
}

/** The question a part of the code answers, above its first line. */
export const BlockHead = ({ block, n }: { block: CodeBlock; n: number }) => (
  <div className="tp-block" data-testid="code-block"><span className="tp-block-n">{n}</span> <b><Words text={block.question} /></b> <Words text={block.why} /></div>
)
export const blockCount = (n: number) => `${n} block${n === 1 ? '' : 's'}`

/** On Blank the parts are a plan to open; it gives no code, so it does not count as a hint. */
export function Plan({ blocks }: { blocks: CodeBlock[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="tp-plan">
      <button type="button" className="mk-btn" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="project-plan"><ListTree size={14} aria-hidden="true" /> {open ? 'Hide the plan' : `Show the plan (${blockCount(blocks.length)})`}</button>
      {open && <ol data-testid="project-plan-list">{blocks.map((b) => <li key={b.from}><b><Words text={b.question} /></b> <Words text={b.why} /></li>)}</ol>}
    </div>
  )
}
