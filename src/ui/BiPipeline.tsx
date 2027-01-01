// "Build the pipeline" of the Business Intelligence course (`#course=bi&build=1[&level=<n>]`), inside the course's page
// (CourseTheory.tsx). Draw "On success" arrows between the activities, run, read where it breaks. Levels and rules:
// src/core/biPipeline.ts; where blocks and arrows go: src/core/biPipelineLayout.ts.
import { ArrowRight, Check, LayoutGrid, LifeBuoy, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addArrow, BLOCKS, firstProblem, GATE_MESSAGE, KIND_HINTS, LEVELS, levelOf, moments, REFUSALS, remarks, run, type Arrow, type BlockId, type Level, type Run, type State } from '../core/biPipeline'
import { layout, roundedPath } from '../core/biPipelineLayout'
import { courseHash } from '../core/courseLink'
import BiFabric from './BiFabric'
import { updatePipeline, usePipeline } from './biPipelineStore'
import './biPipeline.css'

const linkTo = (level: number) => courseHash({ course: 'bi', build: true, level })

/** How long one moment of a run stays on screen. */
const STEP_MS = 500
const stepMs = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : STEP_MS)

const STATE_WORDS: Record<State | 'running' | 'waiting' | 'not', string> = {
  ok: '✓ Done',
  fail: '✕ Problem',
  skip: '– Skipped',
  running: '▶ Running',
  waiting: '… Waiting',
  not: '– Not run',
}

export default function BiPipeline({ level }: { level?: number }) {
  const progress = usePipeline()
  // an address without a level opens the first one not solved yet, and stays there
  const [start] = useState(() => LEVELS.find((l) => !progress.solved.includes(l.n))?.n ?? 1)
  const n = levelOf(level ?? start).n
  return (
    <div className="bp-root" data-testid="bi-pipeline">
      <div className="bp-head">
        <h1 className="mk-h1">Build the pipeline</h1>
        <span className="mk-muted">A bike rental company’s night load. Our own example.</span>
      </div>
      <LeadIn open={!progress.intro && !progress.solved.length} />
      <nav className="bp-levels" aria-label="Levels">
        {LEVELS.map((l) => (
          <a key={l.n} className="mk-btn" href={linkTo(l.n)} aria-current={l.n === n ? 'page' : undefined} data-testid={`bp-level-${l.n}`}>
            Level {l.n} · {l.blocks.length} blocks
            {progress.solved.includes(l.n) && <><Check size={14} aria-hidden="true" /><span className="bp-sr"> solved</span></>}
          </a>
        ))}
      </nav>
      <Board key={n} level={levelOf(n)} />
      <BiFabric />
    </div>
  )
}

/** The first time: what a pipeline is, what an arrow means and why order matters, with two blocks already connected. */
function LeadIn({ open }: { open: boolean }) {
  const [shown, setShown] = useState(open)
  return (
    <details className="mk-card bp-lead" open={shown} data-testid="bp-lead">
      <summary onClick={(e) => { e.preventDefault(); setShown(!shown); if (shown) updatePipeline((p) => ({ ...p, intro: true })) }}>What is a pipeline, and why does the order matter?</summary>
      <p>A <b>pipeline</b> runs your data work in an order that you draw. Each block is an <b>activity</b>: one job, such as emptying a table or loading a file.</p>
      <p>An arrow means <b>On success</b>: the block it points to starts only after the other block has finished without errors. Blocks with no arrow between them run <b>at the same time</b>. Where a block stands means nothing. Only arrows set the order.</p>
      <div className="bp-example" role="img" aria-label="Example: Empty the staging table, then on success load the file into it">
        <span className="bp-mini"><small>Script</small>Empty stg_fact_rentals</span>
        <span className="bp-mini-arrow"><ArrowRight size={20} aria-hidden="true" /><small>On success</small></span>
        <span className="bp-mini"><small>Copy data</small>Load rentals.csv into it</span>
      </div>
      <p>Without the arrow both would start together, and the emptying could delete the rows that were just loaded.</p>
      <p className="mk-muted">Words used here. <b>Staging</b>: the tables where the files land first. <b>DW</b> (data warehouse): the final tables that reports read. <b>CSV</b> (comma-separated values): a plain data file. <b>dim_</b> tables describe things (stations, bikes, customers, dates). <b>fact_rentals</b> holds one row per rental. A <b>surrogate key</b> is the warehouse’s own number for a row, which the facts look up.</p>
    </details>
  )
}

interface Drag { from: BlockId; x: number; y: number }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const o = new ResizeObserver(() => setWidth(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, width] as const
}

/** The shape of the drawing for a canvas `width` wide, with the blocks standing in `order`. */
function shape(level: Level, order: BlockId[], arrows: Arrow[], width: number) {
  const pairs = arrows.map(([a, b]) => [order.indexOf(a), order.indexOf(b)] as [number, number])
  const single = width < 600
  const room = single ? { x: 64, y: 22 } : { x: 44, y: 34 }
  if (single) {
    const at = (w: number) => layout(level.blocks.length, pairs, 1, w, 92, room)
    const block = Math.max(180, Math.min(360, width - room.x - 6))
    const out = at(block)
    // many arrows widen the gutter: the blocks give way, the page does not scroll sideways
    return out.width > width ? at(Math.max(180, block - (out.width - width))) : out
  }
  const most = level.blocks.length > 7 ? 4 : level.blocks.length > 4 ? 3 : 2
  const columns = Math.min(most, Math.floor((width - room.x) / (150 + room.x)))
  const block = Math.max(150, Math.min(230, Math.floor((width - (columns + 1) * room.x) / columns)))
  return layout(level.blocks.length, pairs, columns, block, 96, room)
}

function Board({ level }: { level: Level }) {
  const progress = usePipeline()
  const own = progress.arrows[level.n] ?? []
  // "Show one right order": the solution on screen, the learner's drawing kept
  const [peek, setPeek] = useState(false)
  const arrows = peek ? level.solution : own
  // "Tidy up" moves the blocks into the order of the arrows; a place never changes what a run does
  const [tidied, setTidied] = useState<BlockId[] | null>(null)
  const order = useMemo(() => (peek ? moments(level.blocks, level.solution).flat() : (tidied ?? level.blocks)), [level, peek, tidied])
  const [from, setFrom] = useState<BlockId | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [note, setNote] = useState('')
  const [bad, setBad] = useState(false)
  const [result, setResult] = useState<{ run: Run; bad: boolean } | null>(null)
  const [shown, setShown] = useState(0)
  const [help, setHelp] = useState(0)
  const [ref, width] = useWidth()
  const message = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  const solved = progress.solved.includes(level.n)
  const running = !!result && shown < result.run.steps.length
  const done = !!result && !running
  const name = (id: BlockId) => BLOCKS[id].name

  const drawing = useMemo(() => (width ? shape(level, order, arrows, width) : null), [level, order, arrows, width])

  const forget = () => {
    setResult(null)
    setShown(0)
    setHelp(0)
  }
  const save = (next: Arrow[]) => {
    setPeek(false)
    forget()
    updatePipeline((p) => ({ ...p, arrows: { ...p.arrows, [level.n]: next } }))
  }
  const connect = (a: BlockId, b: BlockId) => {
    setFrom(null)
    const next = addArrow(arrows, a, b)
    if (next.refused) return setNote(REFUSALS[next.refused])
    save(next.arrows)
    setNote(`Arrow drawn: ${name(a)}, then ${name(b)}.`)
  }
  const remove = (a: BlockId, b: BlockId) => {
    save(arrows.filter(([x, y]) => !(x === a && y === b)))
    setNote(`Arrow removed: ${name(a)}, then ${name(b)}.`)
  }
  const pick = (id: BlockId) => {
    if (!from) {
      setFrom(id)
      setNote(`From: ${name(id)}. Now choose the block that must wait for it. Escape cancels.`)
    } else if (from === id) {
      setFrom(null)
      setNote('')
    } else connect(from, id)
  }

  // drag from a block (a mouse) or from its grip (a finger, which otherwise scrolls the page)
  const down = (e: React.PointerEvent, id: BlockId) => {
    dragged.current = false
    if (e.button !== 0 || (e.pointerType !== 'mouse' && !(e.target as HTMLElement).closest('[data-grip]'))) return
    const x0 = e.clientX
    const y0 = e.clientY
    const at = (ev: PointerEvent) => {
      const box = ref.current!.getBoundingClientRect()
      return { from: id, x: ev.clientX - box.left + ref.current!.scrollLeft, y: ev.clientY - box.top }
    }
    const move = (ev: PointerEvent) => {
      if (!dragged.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return
      dragged.current = true
      setDrag(at(ev))
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDrag(null)
      if (!dragged.current || ev.type !== 'pointerup') return
      const to = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-block]')?.dataset.block as BlockId | undefined
      if (to && to !== id) connect(id, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && from && (setFrom(null), setNote(''))
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [from])

  const go = () => {
    if (running) return
    setFrom(null)
    setNote('')
    setHelp(0)
    setShown(0)
    setResult({ run: run(level, arrows, bad), bad })
  }
  useEffect(() => {
    if (!running) return
    const t = setTimeout(() => setShown((s) => s + 1), stepMs())
    return () => clearTimeout(t)
  }, [running, shown])
  useEffect(() => {
    if (!done) return
    if (result.run.outcome === 'ok' && !peek && !solved) updatePipeline((p) => ({ ...p, solved: [...p.solved, level.n] }))
    message.current?.scrollIntoView({ block: 'nearest' })
  }, [done])

  const stateOf = (id: BlockId): State | 'running' | 'waiting' | 'not' | undefined => {
    if (!result) return undefined
    const i = result.run.steps.findIndex((s) => id in s)
    if (i < 0) return running ? 'waiting' : 'not'
    if (i < shown) return result.run.steps[i][id]
    return i === shown ? 'running' : 'waiting'
  }

  const problem = help ? firstProblem(level, arrows) : null
  const startOver = () => {
    if (own.length && !window.confirm('Start over? Your arrows on this level are removed.')) return
    save([])
    setTidied(null)
    setFrom(null)
    setBad(false)
    setNote('')
  }

  return (
    <div className="bp-board" data-level={level.n}>
      <div className="bp-goal">
        <h2>{level.title}</h2>
        <p>{level.goal}</p>
        <p className="mk-muted">Connect two blocks: drag from one to the other, or choose the first, then the one that must wait for it. On a phone, drag from the green strip. Choose an arrow to remove it.</p>
      </div>

      <div className="bp-bar">
        <button type="button" className="mk-btn primary" onClick={go} disabled={running} data-testid="bp-run"><Play size={14} aria-hidden="true" /> Run</button>
        <button type="button" className="mk-btn" onClick={() => setHelp(Math.max(1, Math.min(2, help + 1)))} data-testid="bp-help"><LifeBuoy size={14} aria-hidden="true" /> {help ? 'More help' : 'Help'}</button>
        <button type="button" className="mk-btn" onClick={() => setTidied(moments(level.blocks, arrows).flat())} disabled={!arrows.length || peek} title="Move the blocks into the order your arrows give. The run stays the same." data-testid="bp-tidy"><LayoutGrid size={14} aria-hidden="true" /> Tidy up</button>
        <button type="button" className="mk-btn" onClick={startOver} data-testid="bp-reset"><RotateCcw size={14} aria-hidden="true" /> Start over</button>
        {level.gate && (
          <fieldset className="bp-files">
            <legend>Today’s files:</legend>
            {[false, true].map((b) => (
              <label key={String(b)}>
                <input type="radio" name="bp-files" checked={bad === b} onChange={() => { setBad(b); forget() }} data-testid={b ? 'bp-bad' : 'bp-clean'} />
                {b ? 'with a duplicate' : 'clean'}
              </label>
            ))}
          </fieldset>
        )}
      </div>

      <div className="bp-side">
        <p className="bp-note" role="status" data-testid="bp-note">{note}</p>
        {peek && (
          <p className="mk-note" data-testid="bp-peek">This is one right order. Others can be right too. <button type="button" className="mk-link" onClick={() => { setPeek(false); forget() }} data-testid="bp-back">Back to my arrows</button></p>
        )}
        <div ref={message} role="status" data-testid="bp-message" data-outcome={done ? result.run.outcome : undefined}>
          {running && <p className="bp-msg">Running…</p>}
          {done && <Outcome level={level} arrows={arrows} result={result.run} />}
        </div>
        {help > 0 && (
          <div className="bp-msg hint" data-testid="bp-hint">
            {!problem ? (
              <p>Nothing is wrong with your arrows. Press Run.</p>
            ) : (
              <>
                <p><b>Hint.</b> {arrows.length ? KIND_HINTS[problem.kind] : 'Nothing is connected yet. Start with what has to happen first.'}</p>
                {help > 1 && <p data-testid="bp-hint-block"><b>Look at this block:</b> {name(problem.block)}. It is marked with a question mark.</p>}
                {help > 1 && <button type="button" className="mk-btn" onClick={() => { setPeek(true); setFrom(null); forget() }} data-testid="bp-solution">Show one right order</button>}
              </>
            )}
          </div>
        )}
      </div>

      <div className="bp-canvas" ref={ref} data-testid="bp-canvas">
        {drawing && (
          <div className="bp-sheet" style={{ width: drawing.width, height: drawing.height }}>
            <svg width={drawing.width} height={drawing.height} aria-hidden="true">
              <defs>
                <marker id="bp-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
              </defs>
              {arrows.map(([a, b], i) => (
                <g key={`${a}>${b}`} className="bp-arrow" data-arrow={`${a}>${b}`}>
                  <path className="line" d={roundedPath(drawing.paths[i])} markerEnd="url(#bp-head)" />
                  <path className="hit" d={roundedPath(drawing.paths[i])} onClick={() => remove(a, b)}><title>Remove the arrow: {name(a)}, then {name(b)}</title></path>
                </g>
              ))}
              {drag && (() => {
                const box = drawing.boxes[order.indexOf(drag.from)]
                return <line className="bp-rubber" x1={box.x + box.w / 2} y1={box.y + box.h / 2} x2={drag.x} y2={drag.y} />
              })()}
            </svg>
            {order.map((id, i) => {
              const box = drawing.boxes[i]
              const state = stateOf(id)
              const asked = help > 1 && problem?.block === id
              return (
                <button
                  key={id}
                  type="button"
                  className="bp-block"
                  style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
                  data-block={id}
                  data-state={state}
                  data-asked={asked || undefined}
                  aria-pressed={from === id}
                  onPointerDown={(e) => down(e, id)}
                  // a drag ends with a click of its own on the block it began on
                  onClick={(e) => (dragged.current && e.detail ? (dragged.current = false) : pick(id))}
                >
                  <span className="type">{BLOCKS[id].type}</span>
                  <span className="name">{BLOCKS[id].name}</span>
                  <span className="state">{state ? STATE_WORDS[state] : from === id ? 'From here →' : asked ? '? Look here' : ''}</span>
                  <span className="grip" data-grip aria-hidden="true"><ArrowRight size={14} /></span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="bp-list">
        <h3>Your arrows, in words</h3>
        {arrows.length === 0 ? (
          <p className="mk-muted">No arrows yet.</p>
        ) : (
          <ul data-testid="bp-arrows">
            {arrows.map(([a, b]) => (
              <li key={`${a}>${b}`}>
                <span>{name(a)}, then {name(b)}</span>
                <button type="button" className="mk-btn" onClick={() => remove(a, b)} aria-label={`Remove the arrow: ${name(a)}, then ${name(b)}`}><X size={14} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {solved && <Solved level={level} />}
    </div>
  )
}

function Outcome({ level, arrows, result }: { level: Level; arrows: Arrow[]; result: Run }) {
  if (result.outcome === 'problem') {
    const p = result.problem!
    return (
      <div className="bp-msg bad">
        <p><b>✕ Problem at “{BLOCKS[p.block].name}”.</b> {result.unordered && 'There are no arrows yet, so every activity starts at the same moment. '}{p.message}</p>
        <p className="mk-muted">The run stopped here.</p>
      </div>
    )
  }
  if (result.outcome === 'gated') {
    return (
      <div className="bp-msg ok">
        <p><b>✓ The gate works.</b> {GATE_MESSAGE} This run is a success of your pipeline.</p>
      </div>
    )
  }
  return (
    <div className="bp-msg ok">
      <p><b>✓ All loaded.</b> The warehouse holds today’s data, each rental once.</p>
      {remarks(level, arrows).map((r) => <p key={r}>{r}</p>)}
      {level.gate && <p>Now choose “with a duplicate” and run again.</p>}
    </div>
  )
}

/** After a level: its rule, and one question that moves it to another place. */
function Solved({ level }: { level: Level }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const next = LEVELS.find((l) => l.n === level.n + 1)
  return (
    <div className="mk-card bp-solved" data-testid="bp-solved">
      <p className="bp-rule"><b>The rule of level {level.n}:</b> {level.rule}</p>
      <h3>Try it somewhere else</h3>
      <p>{level.question.text}</p>
      <ol className="bp-options">
        {level.question.options.map((o, i) => (
          <li key={o.text}>
            <button type="button" className="mk-opt" aria-pressed={chosen === i} data-picked={chosen === i || undefined} onClick={() => setChosen(i)} data-testid={`bp-option-${i}`}>
              <span className="mk-opttext">{o.text}</span>
            </button>
            {chosen !== null && (
              <p className={o.right ? 'bp-why right' : 'bp-why'}><b>{o.right ? '✓ Right' : '✕ Not this'}{chosen === i ? ' (your choice)' : ''}.</b> {o.why}</p>
            )}
          </li>
        ))}
      </ol>
      {next ? (
        <a className="mk-btn primary" href={linkTo(next.n)} data-testid="bp-next">Level {next.n} <ArrowRight size={14} aria-hidden="true" /></a>
      ) : (
        <a className="mk-btn primary" href={courseHash({ course: 'bi', tests: true })} data-testid="bp-next">Now take the tests <ArrowRight size={14} aria-hidden="true" /></a>
      )}
    </div>
  )
}
