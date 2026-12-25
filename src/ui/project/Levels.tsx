// The levels of a step ("How much is on you", src/core/projectLevels.ts): the switch, and the work of Tiles, Type and Lines. See is
// the annotated solution and Blank the editor, both in ProjectPage.tsx. Everything typed is kept per level as it is typed.
import { Fragment, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Lightbulb, TriangleAlert } from 'lucide-react'
import { bankOf, blanksOf, hintsFor, LEVEL_NAME, LEVEL_WHAT, levelDots, levelNumber, tilesOf, type Blank, type CodeLine, type Level, type LevelWork } from '../../core/projectLevels'
import { hintName, Pager, usePage } from './Pager'
import { findTypos } from '../../core/typo'
import { afterPress } from './afterPress'
import type { CodeBlock } from '../../data/triggerProject/types'
import { Words } from './Words'
import { BlockHead } from './Stages'
import { useDragScroll } from './dragScroll'
import { Segments } from './Sql'
import { sliceSegments, sqlLines } from '../../core/sqlColor'

export function LevelSwitch({ levels, level, done, disabled, onPick }: { levels: Level[]; level: Level; done: (l: Level) => boolean; disabled: boolean; onPick: (l: Level) => void }) {
  // no box around the three: the row of levels has to stick within the whole card of the code
  return (
    <>
      <b id="tp-levels-h" className="tp-levels-h">How much is on you</b>
      <div className="tp-levels-row" role="group" aria-labelledby="tp-levels-h" data-testid="project-levels">
        {levels.map((l) => (
          <button key={l} type="button" className="tp-level" data-level={levelNumber(l)} aria-pressed={l === level} disabled={disabled && l !== level} onClick={() => onPick(l)} data-testid={`level-${l}`}>
            <span className="tp-level-name">{LEVEL_NAME[l]}{done(l) && <Check size={13} aria-label="passed" />}</span>
            <span className="tp-dots" aria-label={`${levelNumber(l)} of 5`} role="img">{levelDots(l)}</span>
          </button>
        ))}
      </div>
      <p className="mk-muted tp-level-what" data-testid="level-what" title={LEVEL_WHAT[level]}>{LEVEL_WHAT[level]}</p>
    </>
  )
}

/** The newest open hint of a blank; the arrows lead to the earlier ones. All opened ones share one place, so that going from one
 *  to another moves no line of the code. */
function HintTexts({ blank, open, n }: { blank: Blank; open: number; n?: number }) {
  const all = hintsFor(blank)
  const shown = Math.min(open, all.length)
  const [at, setAt] = usePage(shown)
  if (!shown) return null
  return (
    <span className="tp-blank-hint">
      {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}
      <Pager at={at} count={shown} name={hintName(at, all.length - 1)} onAt={setAt} />
      <span className="tp-hint-stack" role="status">
        {all.slice(0, shown).map((h, i) => (
          <span key={h.kind} data-kind={h.kind} data-hidden={i !== at || undefined} aria-hidden={i !== at || undefined}>
            {h.kind === 'means' ? <Words text={h.text} /> : <>{h.kind === 'ghost' && 'First letters: '}<code className="mono">{h.text}</code></>}
          </span>
        ))}
      </span>
    </span>
  )
}

/** The button that opens the next hint of a blank. In the code it is short and names its blank by number. */
function HintButton({ blank, open, label, n, onOpen }: { blank: Blank; open: number; label: string; n?: number; onOpen: () => void }) {
  const next = hintsFor(blank)[open]
  if (!next) return null
  const say = next.kind === 'means' ? 'Hint' : next.kind === 'ghost' ? (n === undefined ? 'First letters' : 'Letters') : n === undefined ? 'Show the answer' : 'Answer'
  return (
    <button type="button" className="mk-link tp-hint-btn" onClick={onOpen} aria-label={`${label}: ${next.kind === 'answer' ? 'show the answer' : 'hint'}`} title={next.kind === 'answer' ? 'Show the answer' : next.kind === 'ghost' ? 'First letters' : 'Hint'}>
      {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}
      <Lightbulb size={13} aria-hidden="true" /> <span className="tp-hint-say">{say}</span>
    </button>
  )
}

interface BoardProps {
  level: 'tiles' | 'type' | 'lines'
  code: CodeLine[]
  /** the parts of the code, each above its first line */
  blocks?: CodeBlock[]
  answers: Record<string, string>
  work: LevelWork | undefined
  /** keys of the blanks a Check found empty */
  empty: string[]
  /** keys of the blanks marked as differing from the sample */
  wrong: string[]
  /** blanks known to be right after a Check that failed */
  right: string[]
  /** the tables of the project, to know a name written wrong */
  schema: readonly { name: string; columns: string }[]
  /** the rule's tables, under the tiles beside the code */
  tables?: ReactNode
  onAnswers: (a: Record<string, string>) => void
  onHint: (key: string, open: number) => void
  onCheck: () => void
}

/** The code of a level with its blanks, the tiles, and the hints of every blank. */
export function LevelBoard({ level, code, blocks, answers, work, empty, wrong, right, schema, tables, onAnswers, onHint, onCheck }: BoardProps) {
  const blanks = blanksOf(code)
  const tiles = level === 'tiles' ? tilesOf(blanks) : []
  const inBank = bankOf(tiles, blanks, answers)
  const box = useRef<HTMLDivElement>(null)
  /** the tile in hand (from the bank or from a blank), or the blank waiting for one */
  const [held, setHeld] = useState<{ text: string; from: string } | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const dragged = useRef<{ text: string; from: string } | null>(null)
  const scroll = useDragScroll()
  // on a narrow screen the tiles are a bar at the bottom: the blank in hand has to stop above it, however tall it is
  const bank = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = bank.current
    const page = el?.closest<HTMLElement>('.tp-root')
    if (!el || !page) return
    const seen = new ResizeObserver(() => page.style.setProperty('--tp-bank-h', `${el.offsetHeight}px`))
    seen.observe(el)
    return () => seen.disconnect()
  }, [level])
  const inSight = (el: HTMLElement) => {
    if (level === 'tiles' && window.matchMedia('(max-width: 1000px)').matches) el.scrollIntoView({ block: 'nearest' })
  }

  const set = (key: string, value: string) => onAnswers({ ...answers, [key]: value })
  const place = (key: string, tile: { text: string; from: string }) => {
    const next = { ...answers }
    delete next[tile.from] // a tile moved from another blank leaves it
    next[key] = tile.text
    onAnswers(next)
    setHeld(null)
    setTarget(null)
  }
  const back = (key: string) => {
    const next = { ...answers }
    delete next[key]
    onAnswers(next)
    setHeld(null)
  }
  // coloured as the whole code with its right answers, then cut around the blanks: a fragment alone would not parse
  const coloured = sqlLines(code.map((l) => l.pieces.map((p) => ('blank' in p ? p.blank.text : p.text)).join('')).join('\n'))
  const given = (at: number) => {
    let from = 0
    return code[at].pieces.map((p) => {
      const length = ('blank' in p ? p.blank.text : p.text).length
      const part = 'blank' in p ? null : <Segments of={sliceSegments(coloured[at], from, from + length)} />
      from += length
      return part
    })
  }
  const head = (line: number) => {
    const b = blocks?.find((x) => x.from === line)
    return b && <BlockHead block={b} />
  }
  const field = (n: number) => box.current?.querySelector<HTMLElement>(`[data-blank="${n}"]`)
  const keys = (e: KeyboardEvent, n: number, several = false) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      onCheck()
    } else if (!e.shiftKey && !several) {
      e.preventDefault()
      field(n + 1)?.focus()
    }
  }
  const typing = { autoCapitalize: 'off', autoCorrect: 'off', autoComplete: 'off', spellCheck: false } as const
  const opened = (b: Blank) => work?.hints?.[b.key] ?? 0
  // a name written wrong is said once its field is left, not while it is typed; a tile cannot be mistyped
  const [typed, setTyped] = useState<string | null>(null)
  const leave = (key: string) => afterPress(() => setTyped((now) => (now === key ? null : now)))
  const sample = code.map((l) => l.pieces.map((p) => ('blank' in p ? p.blank.text : p.text)).join('')).join('\n')
  const typoOf = (b: Blank) => (level === 'tiles' || typed === b.key || !answers[b.key] ? [] : findTypos(answers[b.key], sample, schema))
  const typoNote = (b: Blank, n?: number) => {
    const list = typoOf(b)
    if (!list.length) return null
    return (
      <span className="tp-blank-hint tp-typo" id={`tp-typo-${b.n}`} role="status" data-testid={`typo-${b.n}`}>
        {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}
        <TriangleAlert size={13} aria-hidden="true" /> {list.map((t) => t.message).join(' ')}
      </span>
    )
  }
  const mark = (b: Blank) => (wrong.includes(b.key) ? <span className="tp-mark" data-ok="false"><span aria-hidden="true">✗</span><span className="tp-sr">Blank {b.n} differs from the sample</span></span>
    : right.includes(b.key) ? <span className="tp-mark" data-ok="true"><span aria-hidden="true">✓</span><span className="tp-sr">Blank {b.n} is right</span></span> : null)
  /** the first letters, once that hint is open */
  const shadow = (b: Blank) => hintsFor(b).slice(0, opened(b)).find((h) => h.kind === 'ghost')?.text ?? ''

  const slot = (b: Blank) => {
    const value = answers[b.key] ?? ''
    const name = `Blank ${b.n}`
    const bad = empty.includes(b.key) && !value.trim()
    if (level === 'type')
      return (
        <span className="tp-slot">
          <span className="tp-slot-n" aria-hidden="true">{b.n}</span>
          <input type="text" className="mono" {...typing} data-blank={b.n} data-empty={bad || undefined} data-wrong={wrong.includes(b.key) || undefined} aria-label={name} aria-invalid={bad || wrong.includes(b.key) || undefined} data-typo={typoOf(b).length ? '' : undefined} aria-describedby={typoOf(b).length ? `tp-typo-${b.n}` : undefined} value={value} placeholder={shadow(b)}
            onBlur={() => leave(b.key)}
            style={{ width: `calc(${Math.max(8, b.text.length, value.length) + 1}ch + 16px)` }} onChange={(e) => { setTyped(b.key); set(b.key, e.target.value) }} onKeyDown={(e) => keys(e, b.n)} />
          {mark(b)}
        </span>
      )
    return (
      <button type="button" className="tp-slot tp-hole mono" data-blank={b.n} data-empty={bad || undefined} data-wrong={wrong.includes(b.key) || undefined} data-filled={value ? '' : undefined} data-target={target === b.key || undefined} data-held={held?.from === b.key || undefined}
        aria-label={value ? `${name}: ${value}` : `${name}, empty`} draggable={!!value}
        onDragStart={(e) => { dragged.current = { text: value, from: b.key }; e.dataTransfer.setData('text/plain', value); e.dataTransfer.effectAllowed = 'move'; scroll(e) }}
        onDragEnd={() => (dragged.current = null)}
        onFocus={(e) => inSight(e.currentTarget)}
        onDragEnter={(e) => { if (dragged.current) e.preventDefault() }}
        onDragOver={(e) => { if (dragged.current) e.preventDefault() }}
        onDrop={(e) => { if (!dragged.current) return; e.preventDefault(); place(b.key, dragged.current); dragged.current = null }}
        onClick={(e) => { inSight(e.currentTarget); if (held && held.from !== b.key) place(b.key, held); else if (value) back(b.key); else setTarget(target === b.key ? null : b.key) }}>
        <span className="tp-slot-n" aria-hidden="true">{b.n}</span>{value || shadow(b) || '\u00a0'}{mark(b)}
      </button>
    )
  }

  if (level === 'lines')
    return (
      <div className="tp-lines tp-desk-main" ref={box} data-testid="level-board">
        <p className="mk-muted tp-lead">Enter: next field (a new row in a field of several). Shift+Enter: a new row. To leave a line out, write <code className="mono">--</code>.</p>
        {code.map((l) => {
          const p = l.pieces.find((x): x is { blank: Blank } => 'blank' in x)
          if (!p) return <Fragment key={l.line}>{head(l.line)}<div className="tp-line tp-line-given mono">{l.pieces.some((x) => 'text' in x && x.text) ? <span><Segments of={coloured[l.line - 1]} /></span> : '\u00a0'}</div></Fragment>
          const b = p.blank
          const value = answers[b.key] ?? ''
          const bad = empty.includes(b.key) && !value.trim()
          return (
            <Fragment key={l.line}>
            {head(l.line)}
            <div className="tp-line">
              <label htmlFor={`tp-line-${b.n}`}><span className="tp-slot-n">{b.n}</span> <span><Words text={l.note!} /></span></label>
              <textarea id={`tp-line-${b.n}`} className="mono" {...typing} rows={Math.max(b.text.split('\n').length, value.split('\n').length)} style={b.parts && { minHeight: `calc(${b.parts.length} * 1.4em + 6px)` }} data-blank={b.n} data-empty={bad || undefined} data-wrong={wrong.includes(b.key) || undefined} aria-invalid={bad || undefined} data-typo={typoOf(b).length ? '' : undefined} aria-describedby={typoOf(b).length ? `tp-typo-${b.n}` : undefined} value={value} placeholder={shadow(b)}
                onChange={(e) => { setTyped(b.key); set(b.key, e.target.value) }} onBlur={() => leave(b.key)} onKeyDown={(e) => keys(e, b.n, !!b.parts)} />
              <div className="tp-blank-hints" data-testid={`hints-${b.n}`}>
                {typoNote(b)}
                <HintTexts blank={b} open={opened(b)} />
                <HintButton blank={b} open={opened(b)} label={`Line ${b.n}`} onOpen={() => onHint(b.key, opened(b) + 1)} />
              </div>
            </div>
            </Fragment>
          )
        })}
      </div>
    )

  return (
    <>
    <div className="tp-desk-main" ref={box} data-testid="level-board">
      <div className="tp-code mono" role="group" aria-label="The code with blanks">
        {code.map((l, at) => {
          const parts = given(at)
          const here = l.pieces.flatMap((p) => ('blank' in p ? [p.blank] : []))
          return (
          <Fragment key={l.line}>
          {head(l.line)}
          <div className="tp-code-line" data-open={here.some((b) => opened(b) > 0 || typoOf(b).length > 0) || undefined}>
            <span className="tp-code-n" aria-hidden="true">{l.line}</span>
            <span className="tp-code-t" style={here.length ? ({ '--hints': here.length } as CSSProperties) : undefined}>
              {l.pieces.map((p, i) => (
                <span key={i}>
                  {'blank' in p ? (
                    <>
                      {slot(p.blank)}
                      {/* right after its blank for the keyboard, drawn at the right end of the code */}
                      <span className="tp-row-hint" data-testid={`hints-${p.blank.n}`} style={{ '--at': here.length - 1 - here.indexOf(p.blank) } as CSSProperties}>
                        <HintButton blank={p.blank} open={opened(p.blank)} n={p.blank.n} label={`Blank ${p.blank.n}`} onOpen={() => onHint(p.blank.key, opened(p.blank) + 1)} />
                      </span>
                    </>
                  ) : parts[i]}
                </span>
              ))}
            </span>
            {here.map((b) => typoOf(b).length > 0 && <div key={`typo-${b.key}`} className="tp-blank-hints">{typoNote(b, here.length > 1 ? b.n : undefined)}</div>)}
            {here.map((b) => opened(b) > 0 && (
              <div key={b.key} className="tp-blank-hints" data-testid={`hint-text-${b.n}`}><HintTexts blank={b} open={opened(b)} n={here.length > 1 ? b.n : undefined} /></div>
            ))}
          </div>
          </Fragment>
          )
        })}
      </div>
    </div>
    <div className="tp-desk-side" data-testid="project-side">
      <div className="tp-stick">
      {level === 'tiles' && (
        <div className="tp-bank" ref={bank} role="group" aria-label="Tiles" data-testid="level-tiles">
          {tiles.map((t, i) => (
            <button key={i} type="button" className="tp-tile mono" disabled={!inBank[i]} draggable={inBank[i]} aria-pressed={held?.from === `bank ${i}`}
              onDragStart={(e) => { dragged.current = { text: t, from: `bank ${i}` }; e.dataTransfer.setData('text/plain', t); e.dataTransfer.effectAllowed = 'move'; scroll(e) }}
              onDragEnd={() => (dragged.current = null)}
              onClick={() => {
                const tile = { text: t, from: `bank ${i}` }
                if (target) {
                  const n = blanks.find((b) => b.key === target)?.n
                  place(target, tile)
                  if (n) field(n)?.focus()
                } else setHeld(held?.from === tile.from ? null : tile)
              }}>{t}</button>
          ))}
          <p className="mk-muted tp-bank-say" role="status">{held ? 'Now press the blank it belongs in.' : target ? 'Now press the tile for this blank.' : 'Press a filled blank to take its tile back.'}</p>
        </div>
      )}
      {tables}
      </div>
    </div>
    </>
  )
}
