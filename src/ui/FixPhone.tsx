// The phone's side of a "Fix the query" step (src/core/lessonFix.ts): the broken query in a plain text box (it types better on a phone
// than a code editor, and needs none of the workbench), Run, and Check against the expected rows. A matching Check tells the page to
// send the vote; a wrong one stays here. Loaded only when such a step is on the screen, so the voting page stays small.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ResultData } from '../core/check'
import { checkFix, fixRefusal, readDraft, writeDraft, type FixDraft, type FixQuestion } from '../core/lessonFix'
import { safeStore } from '../core/voteStorage'
import { PROBLEM_TEXT, type SendProblem } from '../core/voting'
import { prepareFix, runFix, stopFix } from './fixRun'

const store = safeStore(() => localStorage)
const DRAFT_KEY = 'stratalab.vote.fix.v1'
const RETRY_MS = 3000
const SHOWN_ROWS = 12

export interface FixPhoneProps {
  q: FixQuestion
  code: string
  /** the server has this phone's "solved" */
  sent: boolean
  sending: boolean
  problem: SendProblem
  /** send "solved" for this step; safe to call again */
  onSolved: () => void
}

type Engine = { status: 'loading'; percent: number | null } | { status: 'ready' } | { status: 'failed' }

function Rows({ data, testid }: { data: ResultData; testid: string }) {
  return (
    <div className="fix-rows" data-testid={testid}>
      <table>
        <thead>
          <tr>
            {data.header.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.slice(0, SHOWN_ROWS).map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v === null ? 'NULL' : String(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function FixPhone({ q, code, sent, sending, problem, onSolved }: FixPhoneProps) {
  const [draft, setDraft] = useState<FixDraft>(() => readDraft(store.get(DRAFT_KEY), code, q.id) ?? { sql: q.start, solved: false })
  // a vote the server already has (this phone solved it, then lost its draft) counts as solved
  const solved = draft.solved || sent
  const [engine, setEngine] = useState<Engine>({ status: 'loading', percent: null })
  const [slow, setSlow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<(ResultData & { more: boolean }) | null>(null)
  const [message, setMessage] = useState<{ kind: 'error' | 'wrong'; text: string } | null>(null)
  const stopped = useRef(false)
  const running = useRef(false)
  // the text as it is now: a Check that finishes after more typing keeps the newer text
  const sqlNow = useRef(draft.sql)
  sqlNow.current = draft.sql

  const keep = useCallback(
    (next: FixDraft) => {
      setDraft(next)
      store.set(DRAFT_KEY, writeDraft(store.get(DRAFT_KEY), code, q.id, next))
    },
    [code, q.id],
  )

  useEffect(() => {
    let off = false
    const late = setTimeout(() => !off && setSlow(true), 30_000)
    prepareFix((p) => !off && setEngine({ status: 'loading', percent: p.step === 'download' ? p.percent : 100 })).then(
      () => !off && setEngine({ status: 'ready' }),
      () => !off && setEngine({ status: 'failed' }),
    )
    return () => {
      off = true
      clearTimeout(late)
    }
  }, [])

  // solved but the server does not have it yet (no network): say so and keep trying; a full room or an ended one is not retried
  const unsent = solved && !sent
  const hopeless = problem === 'full' || problem === 'limit' || problem === 'ended'
  const send = useRef(onSolved)
  send.current = onSolved
  useEffect(() => {
    if (!unsent || sending || hopeless) return
    const id = setInterval(() => send.current(), RETRY_MS)
    return () => clearInterval(id)
  }, [unsent, sending, hopeless])

  const run = async (check: boolean) => {
    if (running.current || engine.status !== 'ready') return
    const sql = draft.sql
    const refusal = fixRefusal(sql)
    if (refusal) {
      setResult(null)
      setMessage({ kind: 'error', text: refusal })
      return
    }
    running.current = true
    stopped.current = false
    setBusy(true)
    setMessage(null)
    try {
      const got = await runFix(sql, () => stopped.current)
      setResult(got)
      if (check) {
        const v = checkFix(got, q, sql)
        if (v.ok) {
          keep({ sql: sqlNow.current, solved: true })
          if (!sent) send.current()
        } else setMessage({ kind: 'wrong', text: v.text })
      }
    } catch (e) {
      setResult(null)
      setMessage({ kind: 'error', text: stopped.current ? 'Stopped.' : e instanceof Error ? e.message : String(e) })
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <div className="fix-phone" data-testid="fix-phone">
      <p className="fix-ask">{q.question}</p>
      <p className="fix-label">Your result must look like this:</p>
      <Rows data={q.expected} testid="fix-expected" />
      <textarea
        className="fix-editor"
        data-testid="fix-editor"
        aria-label="Your query"
        value={draft.sql}
        rows={Math.min(14, Math.max(6, draft.sql.split('\n').length + 1))}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => keep({ sql: e.target.value, solved: draft.solved })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            void run(e.shiftKey)
          }
        }}
      />
      {engine.status === 'loading' && (
        <p className="vote-small" role="status" data-testid="fix-loading">
          Loading the database{engine.percent === null ? '' : ` ${engine.percent}%`}… You can already edit.
          {slow && ' Still loading: check the connection, then reload the page (your query is kept).'}
        </p>
      )}
      {engine.status === 'failed' && (
        <p className="vote-problem" role="alert" data-testid="fix-failed">
          The database could not be loaded.{' '}
          <button className="vote-link" type="button" onClick={() => location.reload()}>
            Reload the page
          </button>
        </p>
      )}
      <div className="fix-actions">
        <button className="vote-btn fix-run" type="button" disabled={engine.status !== 'ready' || busy} onClick={() => void run(false)} data-testid="fix-run">
          Run
        </button>
        <button className="vote-btn" type="button" disabled={engine.status !== 'ready' || busy} onClick={() => void run(true)} data-testid="fix-check">
          {busy ? '…' : 'Check'}
        </button>
      </div>
      {busy && (
        <button
          className="vote-link"
          type="button"
          onClick={() => {
            stopped.current = true
            stopFix()
          }}
        >
          Stop
        </button>
      )}
      {solved && (
        <p className="fix-solved" role="status" data-testid="fix-solved" data-sent={sent}>
          {sent ? 'Solved ✓ Your teacher has it.' : hopeless ? `Solved ✓ ${PROBLEM_TEXT[problem!]}` : problem === 'closed' ? 'Solved ✓ The step closed before it was sent.' : 'Solved ✓ Not sent yet, trying again…'}
        </p>
      )}
      {message && (
        <p className={`fix-message ${message.kind}`} role="alert" data-testid="fix-message">
          {message.kind === 'wrong' ? 'Not yet. ' : ''}
          {message.text}
        </p>
      )}
      {result && (
        <>
          <p className="fix-label">
            Your rows: {result.rows.length}
            {result.more ? '+' : ''}
            {result.rows.length > SHOWN_ROWS ? `, the first ${SHOWN_ROWS} shown` : ''}
          </p>
          <Rows data={result} testid="fix-result" />
        </>
      )}
      <details className="fix-hint">
        <summary>Hint</summary>
        <p>{q.hint}</p>
      </details>
      <button
        className="vote-link"
        type="button"
        data-testid="fix-reset"
        onClick={() => {
          keep({ sql: q.start, solved: draft.solved })
          setResult(null)
          setMessage(null)
        }}
      >
        Reset to start
      </button>
    </div>
  )
}
