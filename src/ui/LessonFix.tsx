// The projector's side of a "Fix the query" step (plan item `x<n>`, src/core/lessonFix.ts): the broken query, the rows wanted, how many
// phones solved it and the first three nicknames. After Reveal the right query. The counts come from the room's A votes.
import { useEffect, useState } from 'react'
import { SOLVED_LETTER, fixSolved, fixedQuery, solvedText, type FixQuestion, type FixSolved } from '../core/lessonFix'
import type { DeviceAnswers } from '../core/lessonScores'
import { readScores } from '../core/voteApi'
import { TEACHER_POLL_MS } from '../core/voting'
import type { FixAnswer } from '../data/lessonFixAnswers'
import { useRoom } from './LessonRoom'

export interface FixCount extends FixSolved {
  /** phone voting is on */
  live: boolean
  lost: boolean
}

export function useFixSolved(key: string): FixCount {
  const room = useRoom()
  const code = room?.state.phase === 'live' ? room.state.code : null
  const secret = room?.state.secret ?? null
  const [devices, setDevices] = useState<DeviceAnswers[] | null>(null)
  useEffect(() => {
    setDevices(null)
    if (!code || !secret) return
    let off = false
    const tick = async () => {
      try {
        const data = await readScores(code, secret)
        if (!off && data) setDevices(data.devices)
      } catch {
        /* no names (0007 not run, or no answer): the room's count still shows, the last names stay */
      }
    }
    void tick()
    const id = setInterval(() => void tick(), TEACHER_POLL_MS)
    return () => {
      off = true
      clearInterval(id)
    }
  }, [code, secret, key])
  const countA = room && room.state.q_key === key ? room.state.counts[SOLVED_LETTER] : 0
  return { ...fixSolved(key, devices, countA), live: !!code, lost: !!room?.state.lost }
}

export function FixCounter({ solved, total, first, live, lost }: FixCount) {
  if (!live)
    return (
      <p className="lesson-muted" data-testid="fix-need-phones">
        Tick Ask for nickname, then Start phone voting: phones get the editor and this screen counts who solved it.
      </p>
    )
  return (
    <div className="fix-counter" data-testid="fix-counter">
      <b data-testid="fix-count">{solvedText({ solved, total })}</b>
      {first.length > 0 && (
        <span data-testid="fix-first">
          First:{' '}
          {first.map((n, i) => (
            <span key={n}>
              {i > 0 && ', '}
              <bdi>{n}</bdi>
            </span>
          ))}
        </span>
      )}
      {lost && <span className="lesson-muted">cannot reach the room, the last count stays</span>}
    </div>
  )
}

export function FixBoard({ item, answer }: { item: FixQuestion; answer: FixAnswer | null }) {
  const sql = answer ? fixedQuery(item.start, answer.from, answer.to) : item.start
  // the changed word, marked after Reveal
  const at = answer ? sql.search(new RegExp(`\\b${answer.to}\\b`)) : -1
  return (
    <div className="fix-board">
      <div>
        <p className="fix-board-label">{answer ? 'The repaired query' : 'This query is wrong'}</p>
        <pre className="mono fix-sql" data-testid={answer ? 'fix-answer' : 'fix-broken'}>
          {answer && at >= 0 ? (
            <>
              {sql.slice(0, at)}
              <mark>{answer.to}</mark>
              {sql.slice(at + answer.to.length)}
            </>
          ) : (
            sql
          )}
        </pre>
      </div>
      <div>
        <p className="fix-board-label">The result it must give</p>
        <table className="mono fix-want" data-testid="fix-want">
          <thead>
            <tr>
              {item.expected.header.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {item.expected.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v === null ? 'NULL' : String(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
