// The map of stages at the top of a step and the parts of the code (`blocks` of a lesson). Texts: src/core/projectStages.ts.
import { useEffect, useRef, useState } from 'react'
import { ListTree } from 'lucide-react'
import { STAGES, stageName } from '../../core/projectStages'
import type { CodeBlock } from '../../data/triggerProject/types'
import { Prose } from '../Prose'

/** `onPick` is for a step with code: a stage leads to its card. On a step that is only read the map just shows the stage. */
export function StageMap({ stage, open, onPick }: { stage: number; open: boolean; onPick?: (n: number) => void }) {
  // what sticks below the map (the tiles, the tables) has to know how tall the map is (one or two lines) and the page
  const map = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = map.current!
    const page = el.closest<HTMLElement>('.tp-root')
    const seen = new ResizeObserver(() => {
      page?.style.setProperty('--tp-map-h', `${el.offsetHeight}px`)
      page?.style.setProperty('--tp-page-h', `${page.clientHeight}px`)
    })
    seen.observe(el)
    if (page) seen.observe(page)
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
        <p className="tp-map-now" data-testid="stage-now"><b>{stage}. {stageName(stage)}.</b> {STAGES[stage - 1].what}</p>
    </section>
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
export const StageTag = ({ n }: { n: number }) => <span className="tp-stage-tag">Stage {n}: {stageName(n)}</span>

/** The question a part of the code answers, above its first line. */
export const BlockHead = ({ block }: { block: CodeBlock }) => (
  <div className="tp-block" data-testid="code-block"><b><Prose text={block.question} /></b> <Prose text={block.why} /></div>
)

/** On Blank the parts are a plan to open; it gives no code, so it does not count as a hint. */
export function Plan({ blocks }: { blocks: CodeBlock[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="tp-plan">
      <button type="button" className="mk-btn" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="project-plan"><ListTree size={14} aria-hidden="true" /> {open ? 'Hide the plan' : 'Show the plan'}</button>
      {open && <ol data-testid="project-plan-list">{blocks.map((b) => <li key={b.from}><b><Prose text={b.question} /></b> <Prose text={b.why} /></li>)}</ol>}
    </div>
  )
}
