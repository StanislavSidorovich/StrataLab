// The phone page of lesson voting: `#vote=K7M2P`. Small on purpose: no DuckDB, no store, no App; only fetch and localStorage (with a
// memory fallback), so it opens in a camera app or an in-app browser. Rules: src/core/voting.ts.
import { Component, Suspense, lazy, useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { LETTERS, isPackKey, isShopKey, type Letter } from '../core/lesson'
import { ApiError, castFill, castVote, roomState, setNickname, setNumber } from '../core/voteApi'
import { loadFillMine, loadMine, loadNumber, numberFor, safeStore, saveFillMine, saveMine, saveNumber, voterToken } from '../core/voteStorage'
import { ASK_MODE, ASK_WORDS, cleanIdentity, identityProblem, isIdentity } from '../core/lessonScores'
import { PHONE_POLL_MS, PROBLEM_TEXT, type SendProblem, isVoteHash, normaliseRoomCode, phoneMine, phoneOffline, phoneReduce, phoneStart, phoneStatus, splitLabel, voteCodeFromHash, voteHash } from '../core/voting'

import { DATA_MAP } from '../data/sqlPractice/s00-data'
import { SHOP_KEYS, SHOP_TABLES } from '../data/shopTables'
import { FILL_QUESTIONS } from '../data/lessonFill'
import { FIX_QUESTIONS } from '../data/lessonFix'
import { SOLVED_LETTER, fixNumber } from '../core/lessonFix'
import { fillNumber } from '../core/lessonFill'
import { FillPad } from './FillPhone'
import { linkText, schemaOf } from '../core/lessonSchema'

const store = safeStore(() => localStorage)

// the Kaiyo tables, from the static metadata of the practice page (names, columns, keys, links; no rows, no engine)
const TABLES_BLOCK = DATA_MAP.blocks.find((b) => b.kind === 'tables')
const KAIYO_TABLES = TABLES_BLOCK?.kind === 'tables' ? schemaOf(TABLES_BLOCK.tables.map((t) => t.name), TABLES_BLOCK.tables, TABLES_BLOCK.keys) : []
// the demo shop's, for the plan that asks about it (`#lesson=sql&plan=shop`): told apart by the question key
const SHOP_SCHEMA = schemaOf(SHOP_TABLES.map((t) => t.name), SHOP_TABLES, SHOP_KEYS)

/** "Tables": what each table holds, for a student who wants to read the options on the phone. Folded away until asked for. */
function TablesFold({ shop }: { shop: boolean }) {
  const TABLES = shop ? SHOP_SCHEMA : KAIYO_TABLES
  if (TABLES.length === 0) return null
  return (
    <details className="vote-tables" data-testid="vote-tables">
      <summary className="vote-tables-btn">Tables</summary>
      {TABLES.map((t) => (
        <details key={t.name} className="vote-table">
          <summary>{t.name}</summary>
          <p className="vote-table-row">one row: {t.row}</p>
          <p className="vote-table-cols">
            {t.columns.map((c) => (
              <span key={c} className={`vote-col${c === t.key ? ' key' : ''}`}>
                {c}
                {c === t.key ? ' · key' : ''}
              </span>
            ))}
          </p>
          {t.links.map((l) => (
            <p key={l.from} className="vote-table-link">{linkText(t.name, l)}</p>
          ))}
        </details>
      ))}
    </details>
  )
}

// the editor of a "Fix the query" step brings the database engine with it: loaded only when such a step is on the screen
const FixPhone = lazy(() => import('./FixPhone'))

/** A chunk that could not be loaded (offline, a stale tab after a deploy) must not blank the page. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <p className="vote-problem" role="alert">
        The editor could not be loaded.{' '}
        <button className="vote-link" type="button" onClick={() => location.reload()}>
          Reload the page
        </button>
      </p>
    )
  }
}

type PhoneResultModule = typeof import('./PhoneResult')

/**
 * A closed question: the student's own result (src/ui/PhoneResult.tsx), loaded only now so the answer key and the previews stay out of the
 * phone's first bundle. While it loads, and when it cannot be loaded (offline, a stale tab after a deploy), the plain "look at the screen" shows.
 */
function ClosedResult({ qkey, mine, mineFill, fallback }: { qkey: string; mine: string | null; mineFill: string[] | null; fallback: ReactNode }) {
  const [mod, setMod] = useState<PhoneResultModule | null>(null)
  useEffect(() => {
    let off = false
    import('./PhoneResult').then((m) => !off && setMod(m), () => undefined)
    return () => {
      off = true
    }
  }, [])
  return mod ? <mod.PhoneResult qkey={qkey} mine={mine} mineFill={mineFill} fallback={fallback} /> : <>{fallback}</>
}

export function VotePage() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  // somebody changed the address to something that is not a vote: let the workbench have it
  useEffect(() => {
    if (!isVoteHash(hash)) location.reload()
  }, [hash])
  const code = voteCodeFromHash(hash)
  return (
    <main className="vote-root">
      <header className="vote-head">
        <span className="vote-logo" aria-hidden="true">Q</span>
        <span>Quaera Lab · class vote</span>
      </header>
      {code ? <Room key={code} code={code} /> : <CodeForm bad={/^#vote=[^&]+/i.test(hash)} />}
    </main>
  )
}

function CodeForm({ bad }: { bad: boolean }) {
  const [text, setText] = useState('')
  const code = normaliseRoomCode(text)
  const go = (e: React.FormEvent) => {
    e.preventDefault()
    if (code) location.hash = voteHash(code)
  }
  return (
    <form className="vote-card" onSubmit={go} data-testid="vote-code-form">
      <p className="vote-msg">{bad ? 'That code does not look right.' : 'Type the code from the screen.'}</p>
      <input
        className="vote-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={12}
        placeholder="K7M2P"
        aria-label="Room code"
        data-testid="vote-code-input"
      />
      <button className="vote-btn" type="submit" disabled={!code}>
        Join
      </button>
    </form>
  )
}

const NUMBER_TEXT: Record<string, string> = {
  locked: ASK_WORDS.locked,
  room_full: 'The room is full. Raise your hand instead.',
  unknown: 'This vote has ended or the code is wrong.',
  invalid: ASK_WORDS.invalid,
  network: 'Not sent, tap again.',
}

/** The room asks who the phone is (a nickname or a student number): one screen before the first question (and again when the student taps Change). */
function NumberForm({ code, tokenOf, onDone, onCancel }: { code: string; tokenOf: () => string; onDone: (n: string | null) => void; onCancel?: () => void }) {
  const [text, setText] = useState(() => numberFor(store, code) ?? loadNumber(store).last ?? '')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Enter on an empty field sends nothing (the button is off) but says why
  const [tried, setTried] = useState(false)
  const typed = identityProblem(text) ?? (tried && !text ? `Type a ${ASK_WORDS.one}.` : null)
  const ok = isIdentity(text)
  const byNumber = ASK_MODE === 'number'
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ok || busy) return
    const n = cleanIdentity(text)
    setBusy(true)
    setProblem(null)
    try {
      const r = await (byNumber ? setNumber : setNickname)(code, tokenOf(), n)
      if (r === 'ok') {
        saveNumber(store, code, n)
        onDone(n)
      } else if (r === 'not_asked') onDone(null) // the teacher switched it off: vote without it
      else setProblem(NUMBER_TEXT[r])
    } catch (err) {
      // the migration gone from the project: nothing can take it, so the phone votes without it
      if (err instanceof ApiError && err.kind === 'not-set-up') onDone(null)
      else setProblem(NUMBER_TEXT.network)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="vote-card" onSubmit={send} data-testid="vote-number-form">
      <label className="vote-msg" htmlFor="vote-number">{ASK_WORDS.ask}</label>
      <input
        id="vote-number"
        className={byNumber ? 'vote-input' : 'vote-input vote-name'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && setTried(true)}
        inputMode={byNumber ? 'numeric' : 'text'}
        pattern={byNumber ? '[0-9 ]*' : undefined}
        enterKeyHint="go"
        autoCapitalize={byNumber ? 'off' : 'words'}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        // longer than the cap on purpose: a long paste is told "20 at most", not cut in silence
        maxLength={byNumber ? 12 : 60}
        placeholder={ASK_WORDS.placeholder}
        data-testid="vote-number-input"
      />
      {typed && <p className="vote-small" data-testid="vote-number-hint">{typed}</p>}
      {problem && (
        <p className="vote-problem" role="alert" data-testid="vote-number-problem">
          {problem}
        </p>
      )}
      <button className="vote-btn" type="submit" disabled={!ok || busy} data-testid="vote-number-send">
        {busy ? '…' : 'Continue'}
      </button>
      {onCancel && (
        <button className="vote-link" type="button" onClick={onCancel} data-testid="vote-number-cancel">
          Keep {numberFor(store, code)}
        </button>
      )}
      <p className="vote-small">{ASK_WORDS.footnote}</p>
    </form>
  )
}

function Room({ code }: { code: string }) {
  const [s, dispatch] = useReducer(phoneReduce, undefined, () => phoneStart(loadMine(store, code)))
  const tokenRef = useRef<string | null>(null)
  const sending = useRef(false)
  // fill-the-gaps questions: the phone's own answers by question key, and the send in flight (src/ui/FillPhone.tsx)
  const [fillMine, setFillMine] = useState<Record<string, string[]>>(() => loadFillMine(store, code))
  const [fillBusy, setFillBusy] = useState(false)
  const [fillProblem, setFillProblem] = useState<SendProblem>(null)
  const sendingFill = useRef(false)
  const sRef = useRef(s)
  sRef.current = s
  // the number or nickname this phone gave in this room (kept on the phone, so a reload does not ask again); null: none yet
  const [myNumber, setMyNumber] = useState<string | null>(() => numberFor(store, code))
  const [editingNumber, setEditingNumber] = useState(false)
  // the room stopped asking, or the project cannot take it: vote without one
  const [skipNumber, setSkipNumber] = useState(false)
  // the question the student tapped "Change my answer" on: its letters are back (unmarked) until the next vote is received
  const [changeKey, setChangeKey] = useState<string | null>(null)
  const tokenOf = useCallback(() => (tokenRef.current ??= voterToken(store)), [])

  useEffect(() => {
    let off = false
    const tick = async () => {
      try {
        const room = await roomState(code)
        if (!off) dispatch({ t: 'poll', room })
      } catch (e) {
        // the functions are not in the project yet: nothing can be voted on here, which a phone cannot tell from a wrong code
        if (!off) dispatch(e instanceof ApiError && e.kind === 'not-set-up' ? { t: 'poll', room: null } : { t: 'pollFailed' })
      }
    }
    void tick()
    const id = setInterval(() => void tick(), PHONE_POLL_MS)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code])

  const status = phoneStatus(s)
  const room = s.room
  // Once a question of the demo shop was on the screen, this lesson is the shop's: its results slide lists the same tables.
  const shopLesson = useRef(false)
  if (isShopKey(room?.q_key)) shopLesson.current = true
  // A step from a teacher's question pack: the phone knows nothing of its tables (and never loads the pack), so it lists none.
  const packLesson = useRef(false)
  if (isPackKey(room?.q_key)) packLesson.current = true
  const mine = phoneMine(s)
  // the room's label carries the option count of a 2- or 3-option question (labelWithOptions): only those letters are buttons
  const { label: qLabel, options } = splitLabel(room?.q_label)
  const letters = LETTERS.slice(0, options)
  // letters: before a vote, while it is sent, after a failed send, and after "Change my answer"
  const showLetters = !mine || !!s.sending || !!s.problem || (!!room?.q_key && changeKey === room.q_key)
  const optionsRef = useRef(options)
  optionsRef.current = options

  const vote = useCallback(
    async (letter: Letter, forKey?: string) => {
      const key = sRef.current.room?.q_key
      // `forKey`: an answer worked out for one step must never be sent to the next (the teacher moved on meanwhile)
      if (!key || (forKey && key !== forKey) || sending.current || LETTERS.indexOf(letter) >= optionsRef.current) return
      sending.current = true
      dispatch({ t: 'sending', letter })
      try {
        tokenRef.current ??= voterToken(store)
        const r = await castVote(code, key, tokenRef.current, letter)
        if (r === 'ok') {
          dispatch({ t: 'sent', key, letter })
          setChangeKey(null)
          saveMine(store, code, { ...sRef.current.mine, [key]: letter })
        } else dispatch({ t: 'sendFailed', problem: r === 'closed' ? 'closed' : r === 'room_full' ? 'full' : r === 'too_many_changes' ? 'limit' : 'ended' })
        if (r === 'closed' || r === 'unknown') void roomState(code).then((rs) => dispatch({ t: 'poll', room: rs }), () => undefined)
      } catch {
        dispatch({ t: 'sendFailed', problem: 'network' })
      } finally {
        sending.current = false
      }
    },
    [code],
  )

  const fillKey = room?.q_key ?? null
  const fillQ = fillNumber(fillKey) ? FILL_QUESTIONS[fillNumber(fillKey)! - 1] : undefined
  const fixN = fixNumber(fillKey)
  const fixQ = fixN ? FIX_QUESTIONS[fixN - 1] : undefined
  // a new question starts without the last one's complaint
  useEffect(() => setFillProblem(null), [fillKey])
  const sendFill = useCallback(
    async (answers: string[]) => {
      const key = sRef.current.room?.q_key
      if (!key || sendingFill.current) return // a double tap while the first is on its way
      sendingFill.current = true
      setFillBusy(true)
      setFillProblem(null)
      try {
        tokenRef.current ??= voterToken(store)
        const r = await castFill(code, key, tokenRef.current, answers)
        if (r === 'ok') {
          setFillMine((m) => {
            const next = { ...m, [key]: answers }
            saveFillMine(store, code, next)
            return next
          })
        } else setFillProblem(r === 'closed' ? 'closed' : r === 'room_full' ? 'full' : r === 'too_many_changes' ? 'limit' : 'ended')
        if (r === 'closed' || r === 'unknown') void roomState(code).then((rs) => dispatch({ t: 'poll', room: rs }), () => undefined)
      } catch (e) {
        setFillProblem(e instanceof ApiError && e.kind === 'not-set-up' ? 'unavailable' : 'network')
      } finally {
        sendingFill.current = false
        setFillBusy(false)
      }
    },
    [code],
  )

  const answeredAny = Object.keys(s.mine).length > 0 || Object.keys(fillMine).length > 0
  const live = status !== 'loading' && status !== 'offline' && status !== 'ended'
  const needNumber = live && !!room?.askNumber && !skipNumber && (!myNumber || editingNumber)
  if (needNumber) {
    return (
      <>
        {phoneOffline(s) && (
          <div className="vote-offline" role="status" data-testid="vote-offline">
            No connection. Trying again…
          </div>
        )}
        <NumberForm
          code={code}
          tokenOf={tokenOf}
          onDone={(n) => {
            if (n) setMyNumber(n)
            else setSkipNumber(true)
            setEditingNumber(false)
          }}
          onCancel={editingNumber && myNumber ? () => setEditingNumber(false) : undefined}
        />
      </>
    )
  }

  return (
    <>
      {live && room?.askNumber && myNumber && !skipNumber && (
        <p className="vote-number" data-testid="vote-number">
          <span>
            {ASK_WORDS.who} <b className={ASK_MODE === 'number' ? 'mono' : undefined}><bdi>{myNumber}</bdi></b>
          </span>
          {!answeredAny && (
            <button className="vote-link" type="button" onClick={() => setEditingNumber(true)} data-testid="vote-number-change">
              Change
            </button>
          )}
        </p>
      )}
      {phoneOffline(s) && (
        <div className="vote-offline" role="status" data-testid="vote-offline">
          No connection. Trying again…
        </div>
      )}
      {status === 'loading' && <p className="vote-msg" data-testid="vote-state">Connecting…</p>}
      {status === 'offline' && (
        <p className="vote-msg" data-testid="vote-state">
          Cannot reach the vote. Check your connection.
        </p>
      )}
      {status === 'ended' && (
        <div data-testid="vote-state" data-state="ended">
          <p className="vote-msg">This vote has ended or the code is wrong.</p>
          <CodeForm bad={false} />
        </div>
      )}
      {status === 'none' && (
        <p className="vote-msg" data-testid="vote-state" data-state="none">
          No vote right now, look at the screen.
        </p>
      )}
      {status === 'results' && room && (
        <div data-testid="vote-state" data-state="results">
          <h1 className="vote-q">{qLabel}</h1>
          <p className="vote-msg">Results are on the screen.</p>
        </div>
      )}
      {status === 'closed' && room && (
        <div data-testid="vote-state" data-state="closed">
          <h1 className="vote-q">{qLabel}</h1>
          <ClosedResult
            qkey={room.q_key!}
            mine={mine}
            mineFill={fillKey ? (fillMine[fillKey] ?? null) : null}
            fallback={
              <>
                <p className="vote-msg">Closed, look at the screen.</p>
                {mine && !fixQ && <p className="vote-mine">Your vote: <b>{mine}</b></p>}
                {mine && fixQ && <p className="vote-mine">You solved it ✓</p>}
                {fillKey && fillMine[fillKey] && <p className="vote-mine">Your answer: <b className="mono">{fillMine[fillKey].join(' · ')}</b></p>}
              </>
            }
          />
        </div>
      )}
      {(status === 'open' || status === 'voted') && room && fillQ && (
        <div data-testid="vote-state" data-state="open" data-fill={fillQ.id}>
          <h1 className="vote-q">{qLabel}</h1>
          <p className="vote-msg fill-ask">{fillQ.question}</p>
          <FillPad key={fillQ.id} q={fillQ} saved={fillMine[fillQ.id] ?? null} busy={fillBusy} problem={fillProblem} onSend={(a) => void sendFill(a)} />
        </div>
      )}
      {(status === 'open' || status === 'voted') && room && fixQ && (
        <div data-testid="vote-state" data-state="open" data-fix={fixQ.id}>
          <h1 className="vote-q">{qLabel}</h1>
          <LoadGuard key={fixQ.id}>
            <Suspense fallback={<p className="vote-msg">Loading the editor…</p>}>
              <FixPhone q={fixQ} code={code} sent={mine === SOLVED_LETTER} sending={!!s.sending} problem={s.problem} onSolved={() => void vote(SOLVED_LETTER, fixQ.id)} />
            </Suspense>
          </LoadGuard>
        </div>
      )}
      {(status === 'open' || status === 'voted') && room && !fillQ && !fixQ && (
        <div data-testid="vote-state" data-state={status}>
          <h1 className="vote-q">{qLabel}</h1>
          {/* once the vote is received the letters go: a neighbour sees no letter on this phone (class of 2026-12-09), and "Vote received" is
              what students expect (class of 2026-12-17). The answer can change until Reveal: "Change my answer" brings the letters back, still
              without marking the previous choice. */}
          {showLetters && (
            <div className="vote-letters" role="group" aria-label="Your answer">
              {letters.map((l) => (
                <button key={l} className="vote-letter" disabled={!!s.sending} data-testid={`vote-${l}`} onClick={() => void vote(l)}>
                  {l}
                </button>
              ))}
            </div>
          )}
          {s.problem && (
            <p className="vote-problem" role="alert" data-testid="vote-problem">
              {PROBLEM_TEXT[s.problem]}
            </p>
          )}
          {!s.problem && s.sending && (
            <p className="vote-msg" data-testid="vote-sending">
              Sending…
            </p>
          )}
          {!s.problem && !s.sending && mine && !showLetters && (
            <div className="vote-done">
              <p className="vote-received" data-testid="vote-received">
                Vote received ✓
              </p>
              <p className="vote-small">You can change it until the teacher reveals.</p>
              <button className="vote-link" type="button" onClick={() => setChangeKey(room.q_key ?? null)} data-testid="vote-change">
                Change my answer
              </button>
            </div>
          )}
          {!s.problem && !s.sending && mine && showLetters && <p className="vote-msg">Tap the letter you want instead.</p>}
          {!s.problem && !s.sending && !mine && <p className="vote-msg">Tap {letters.slice(0, -1).join(', ')} or {letters[letters.length - 1]}.</p>}
        </div>
      )}
      {status !== 'loading' && status !== 'offline' && status !== 'ended' && !packLesson.current && <TablesFold key={shopLesson.current ? 'shop' : 'kaiyo'} shop={shopLesson.current} />}
    </>
  )
}
