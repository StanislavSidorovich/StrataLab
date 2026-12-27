// The levels of a step ("How much is on you", src/core/projectLevels.ts): the switch, and the work of Tiles, Type and Lines. See is
// the annotated solution and Blank the editor, both in ProjectPage.tsx. Everything typed is kept per level as it is typed.
import { guideLevels, nextIndent } from '../../core/indent'
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Lightbulb, TriangleAlert } from 'lucide-react'
import { bankOf, blanksOf, cleanAnswer, hintsFor, LEVEL_NAME, LEVEL_WHAT, levelDots, levelNumber, tilesOf, type Blank, type CodeLine, type Level, type LevelWork } from '../../core/projectLevels'
import { hintName, Pager, usePage } from './Pager'
import { findTypos } from '../../core/typo'
import { caseSlips, caseSlipText, writtenTexts } from '../../core/storedText'
import { differing } from '../../core/projectLevels'
import { AllowedValues, type Values } from './AllowedValues'
import { brackets, codeSlips, type Place } from '../../core/codeSlips'
import { codeHints } from '../../core/codeHints'
import { afterPress } from './afterPress'
import type { CodeBlock } from '../../data/triggerProject/types'
import { Words } from './Words'
import { BlockHead } from './Stages'
import { useDragScroll } from './dragScroll'
import { Segments } from './Sql'
import { sliceSegments, sqlLines, type Segment } from '../../core/sqlColor'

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
function HintTexts({ blank, open, n, onHide }: { blank: Blank; open: number; n?: number; onHide: () => void }) {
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
      <button type="button" className="mk-link tp-hint-hide" onClick={onHide} aria-label={`Hide the hint of blank ${blank.n}`}>Hide</button>
    </span>
  )
}

/** The button that opens the next hint of a blank. In the code it is short and names its blank by number. */
function HintButton({ blank, open, shut, label, n, onOpen, onShow }: { blank: Blank; open: number; shut: boolean; label: string; n?: number; onOpen: () => void; onShow: (on: boolean) => void }) {
  const next = hintsFor(blank)[open]
  if (open && (shut || !next))
    return (
      <button type="button" className="mk-link tp-hint-btn" onClick={() => onShow(shut)} aria-expanded={!shut} aria-label={`${label}: ${shut ? 'show' : 'hide'} the hint`} title={shut ? 'Show the hint again' : 'Hide the hint'}>
        {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}
        <Lightbulb size={13} aria-hidden="true" /> <span className="tp-hint-say">{shut ? 'Hint' : 'Hide'}</span>
      </button>
    )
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
  /** the CHECK lists of the rule's tables, and the texts the sample writes */
  values: Values
  /** the tables of the project, to know a name written wrong */
  schema: readonly { name: string; columns: string }[]
  /** the rule's tables, under the tiles beside the code */
  tables?: ReactNode
  /** the skeleton of the trigger, above the code */
  outline?: ReactNode
  /** a Check of exactly these answers did not pass */
  failed?: boolean
  onAnswers: (a: Record<string, string>) => void
  onHint: (key: string, open: number) => void
  onCheck: () => void
}

/** The segments with the classes of `marks` on the characters at those places of the whole code; `from`: where they start. */
/** The guide lines of a field or a given line: one background layer per indented row. `pad`: where its text starts, in px. */
function guides(text: string, pad = 7): CSSProperties {
  const rows = guideLevels(text.split('\n')).map((n, i) => ({ n, i })).filter((r) => r.n > 0)
  if (!rows.length) return {}
  return {
    backgroundImage: rows.map(() => 'var(--tp-guide)').join(', '),
    backgroundSize: rows.map((r) => `${r.n}ch 1lh`).join(', '),
    backgroundPosition: rows.map((r) => `${pad}px calc(${pad ? 3 : 0}px + ${r.i}lh)`).join(', '),
    backgroundRepeat: 'no-repeat',
  }
}

function marked(segments: Segment[], from: number, marks: ReadonlyMap<number, string>): Segment[] {
  let at = from
  return segments.flatMap((s) => {
    const out: Segment[] = []
    let done = 0
    for (let i = 0; i < s.text.length; i++) {
      const cls = marks.get(at + i)
      if (!cls) continue
      if (i > done) out.push({ ...s, text: s.text.slice(done, i) })
      out.push({ text: s.text[i], cls })
      done = i + 1
    }
    if (done < s.text.length) out.push({ ...s, text: s.text.slice(done) })
    at += s.text.length
    return out
  })
}

/** The code of a level with its blanks, the tiles, and the hints of every blank. */
export function LevelBoard({ level, code, blocks, answers, work, empty, wrong, right, values, schema, tables, outline, failed, onAnswers, onHint, onCheck }: BoardProps) {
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

  // a hint is folded by hand, or by itself once its blank is right; a changed answer is judged afresh
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  const show = (key: string, on: boolean) => setFolds((f) => ({ ...f, [key]: !on }))
  const set = (key: string, value: string) => {
    setFolds(({ [key]: _, ...rest }) => rest)
    onAnswers({ ...answers, [key]: value })
  }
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
  // the whole code as it stands now, a blank not yet filled with its right answer, so that only what was written can be wrong
  const full = useMemo(() => {
    let text = ''
    const at: Record<string, { from: number; to: number; n: number }> = {}
    const pieces = code.map((l) => {
      if (text) text += '\n'
      return l.pieces.map((p) => {
        const from = text.length
        text += 'blank' in p ? cleanAnswer(answers[p.blank.key] ?? '') || p.blank.text : p.text
        if ('blank' in p) at[p.blank.key] = { from, to: text.length, n: p.blank.n }
        return from
      })
    })
    return { text, at, pieces, marks: new Map(brackets(text).map((b) => [b.at, b.bad ? 'tp-br-bad' : `tp-br${b.depth % 3}`])) }
  }, [code, answers])
  const given = (at: number) => {
    let from = 0
    return code[at].pieces.map((p, i) => {
      const length = ('blank' in p ? p.blank.text : p.text).length
      const part = 'blank' in p ? null : <Segments of={marked(sliceSegments(coloured[at], from, from + length), full.pieces[at][i], full.marks)} />
      from += length
      return part
    })
  }
  const head = (line: number) => {
    const at = blocks?.findIndex((x) => x.from === line) ?? -1
    return at >= 0 && <BlockHead block={blocks![at]} n={at + 1} />
  }
  const field = (n: number) => box.current?.querySelector<HTMLElement>(`[data-blank="${n}"]`)
  const keys = (e: KeyboardEvent, n: number, several = false) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    if (!e.ctrlKey && !e.metaKey && (several || e.shiftKey)) {
      // a new row of a field starts at the level of the row above, one further in after BEGIN and "("
      const box = e.currentTarget as HTMLTextAreaElement
      const before = box.value.slice(box.value.lastIndexOf('\n', box.selectionStart - 1) + 1, box.selectionStart)
      const indent = box.tagName === 'TEXTAREA' ? nextIndent(before) : ''
      if (indent) {
        e.preventDefault()
        document.execCommand('insertText', false, `\n${indent}`)
      }
    } else if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      setTyped(null)
      onCheck()
    } else if (!e.shiftKey && !several) {
      e.preventDefault()
      field(n + 1)?.focus()
    }
  }
  const typing = { autoCapitalize: 'off', autoCorrect: 'off', autoComplete: 'off', spellCheck: false } as const
  const opened = (b: Blank) => work?.hints?.[b.key] ?? 0
  const openNext = (b: Blank) => { show(b.key, true); onHint(b.key, opened(b) + 1) }
  // a name written wrong is said once its field is left, not while it is typed; a tile cannot be mistyped
  const [typed, setTyped] = useState<string | null>(null)
  const leave = (key: string) => afterPress(() => setTyped((now) => (now === key ? null : now)))
  const sample = code.map((l) => l.pieces.map((p) => ('blank' in p ? p.blank.text : p.text)).join('')).join('\n')
  const typoOf = (b: Blank) => (level === 'tiles' || typed === b.key || !answers[b.key] ? [] : findTypos(answers[b.key], sample, schema))
  // a bracket, a quote or a stray word, in the whole code; said once no field is being typed in
  const slips = useMemo(() => {
    const place: Place = (at, line) => {
      const b = Object.values(full.at).find((x) => at >= x.from && at < x.to)
      return b ? `in ${level === 'lines' ? 'field' : 'blank'} ${b.n}` : `on line ${line}`
    }
    return [...codeSlips(full.text, place, schema.map((t) => t.name)), ...codeHints(full.text, { failed, place })]
  }, [full, level, failed, schema])
  const shownSlips = level !== 'tiles' && typed !== null ? [] : slips
  const slipped = (b: Blank) => shownSlips.some((s) => s.from >= full.at[b.key].from && s.from < full.at[b.key].to)
  const slipList = shownSlips.length > 0 && (
    <ul className="tp-typos" role="status" data-testid="slips">{[...new Set(shownSlips.map((s) => s.message))].map((m) => <li key={m}><TriangleAlert size={13} aria-hidden="true" /> {m}</li>)}</ul>
  )
  // a text written with other capitals than the project stores it
  const capitals = useMemo(() => {
    const known = [...values.lists.flatMap((l) => l.values), ...writtenTexts(sample)]
    return caseSlips(full.text, known)
  }, [full, values, sample])
  const capitalOf = (b: Blank) => (typed === b.key || !answers[b.key] ? [] : capitals.filter((s) => s.from >= full.at[b.key].from && s.from < full.at[b.key].to))
  const solved = (b: Blank) => typed !== b.key && !!answers[b.key] && !differing([b], answers).length && !capitalOf(b).length
  const shut = (b: Blank) => folds[b.key] ?? solved(b)
  const typoNote = (b: Blank, n?: number) => {
    const list = [...typoOf(b), ...capitalOf(b).map((c) => ({ message: caseSlipText(c) }))]
    if (!list.length) return null
    return (
      <span className="tp-blank-hint tp-typo" id={`tp-typo-${b.n}`} role="status" data-testid={`typo-${b.n}`}>
        {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}
        <TriangleAlert size={13} aria-hidden="true" /> {list.map((t) => t.message).join(' ')}
      </span>
    )
  }
  const mark = (b: Blank) => (wrong.includes(b.key) ? <span className="tp-mark" data-ok="false"><span aria-hidden="true">✗</span><span className="tp-sr">Blank {b.n} differs from the sample</span></span>
    : right.includes(b.key) && !capitalOf(b).length ? <span className="tp-mark" data-ok="true"><span aria-hidden="true">✓</span><span className="tp-sr">Blank {b.n} is right</span></span> : null)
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
          <input type="text" className="mono" {...typing} data-blank={b.n} data-empty={bad || undefined} data-wrong={wrong.includes(b.key) || undefined} data-slip={slipped(b) || undefined} aria-label={name} aria-invalid={bad || wrong.includes(b.key) || undefined} data-typo={typoOf(b).length ? '' : undefined} aria-describedby={typoOf(b).length ? `tp-typo-${b.n}` : undefined} value={value} placeholder={shadow(b)}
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
        <span className="tp-slot-n" aria-hidden="true">{b.n}</span>{value ? <Segments of={marked([{ text: cleanAnswer(value) }], full.at[b.key].from, full.marks)} /> : shadow(b) || '\u00a0'}{mark(b)}
      </button>
    )
  }

  if (level === 'lines')
    return (
      <div className="tp-lines tp-desk-main" ref={box} data-testid="level-board">
        {outline}
        <p className="mk-muted tp-lead">Enter: next field (a new row in a field of several). Shift+Enter: a new row. To leave a line out, write <code className="mono">--</code>.</p>
        {slipList}
        {code.map((l) => {
          const p = l.pieces.find((x): x is { blank: Blank } => 'blank' in x)
          if (!p) return <Fragment key={l.line}>{head(l.line)}<div className="tp-line tp-line-given mono">{l.pieces.some((x) => 'text' in x && x.text) ? <span style={guides(l.pieces.map((x) => ('text' in x ? x.text : '')).join(''), 0)}><Segments of={coloured[l.line - 1]} /></span> : '\u00a0'}</div></Fragment>
          const b = p.blank
          const value = answers[b.key] ?? ''
          const bad = empty.includes(b.key) && !value.trim()
          return (
            <Fragment key={l.line}>
            {head(l.line)}
            <div className="tp-line">
              <label htmlFor={`tp-line-${b.n}`}><span className="tp-slot-n">{b.n}</span> <span><Words text={l.note!} /></span></label>
              <textarea id={`tp-line-${b.n}`} className="mono" {...typing} rows={Math.max(b.text.split('\n').length, value.split('\n').length)} style={{ ...guides(value), ...(b.parts && { minHeight: `calc(${b.parts.length} * 1.4em + 6px)` }) }} data-blank={b.n} data-empty={bad || undefined} data-wrong={wrong.includes(b.key) || undefined} data-slip={slipped(b) || undefined} aria-invalid={bad || undefined} data-typo={typoOf(b).length ? '' : undefined} aria-describedby={typoOf(b).length ? `tp-typo-${b.n}` : undefined} value={value} placeholder={shadow(b)}
                onChange={(e) => { setTyped(b.key); set(b.key, e.target.value) }} onBlur={() => leave(b.key)} onKeyDown={(e) => keys(e, b.n, !!b.parts)} />
              <div className="tp-blank-hints" data-testid={`hints-${b.n}`}>
                {typoNote(b)}
                {!shut(b) && <HintTexts blank={b} open={opened(b)} onHide={() => show(b.key, false)} />}
                <HintButton blank={b} open={opened(b)} shut={shut(b)} label={`Line ${b.n}`} onOpen={() => openNext(b)} onShow={(on) => show(b.key, on)} />
                <AllowedValues text={b.text} values={values} />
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
      {outline}
      {slipList}
      <div className="tp-code mono" role="group" aria-label="The code with blanks">
        {code.map((l, at) => {
          const parts = given(at)
          const here = l.pieces.flatMap((p) => ('blank' in p ? [p.blank] : []))
          return (
          <Fragment key={l.line}>
          {head(l.line)}
          <div className="tp-code-line" data-open={here.some((b) => (opened(b) > 0 && !shut(b)) || typoOf(b).length > 0 || capitalOf(b).length > 0) || undefined}>
            <span className="tp-code-n" aria-hidden="true">{l.line}</span>
            <span className="tp-code-t" style={here.length ? ({ '--hints': here.length } as CSSProperties) : undefined}>
              {l.pieces.map((p, i) => (
                <span key={i}>
                  {'blank' in p ? (
                    <>
                      {slot(p.blank)}
                      {/* right after its blank for the keyboard, drawn at the right end of the code */}
                      <span className="tp-row-hint" data-testid={`hints-${p.blank.n}`} style={{ '--at': here.length - 1 - here.indexOf(p.blank) } as CSSProperties}>
                        <HintButton blank={p.blank} open={opened(p.blank)} shut={shut(p.blank)} n={p.blank.n} label={`Blank ${p.blank.n}`} onOpen={() => openNext(p.blank)} onShow={(on) => show(p.blank.key, on)} />
                      </span>
                    </>
                  ) : parts[i]}
                </span>
              ))}
            </span>
            {here.map((b) => (typoOf(b).length > 0 || capitalOf(b).length > 0) && <div key={`typo-${b.key}`} className="tp-blank-hints">{typoNote(b, here.length > 1 ? b.n : undefined)}</div>)}
            {here.map((b) => opened(b) > 0 && !shut(b) && (
              <div key={b.key} className="tp-blank-hints" data-testid={`hint-text-${b.n}`}><HintTexts blank={b} open={opened(b)} n={here.length > 1 ? b.n : undefined} onHide={() => show(b.key, false)} /></div>
            ))}
            {here.map((b) => <AllowedValues key={`values-${b.key}`} text={b.text} values={values} n={here.length > 1 ? b.n : undefined} />)}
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
