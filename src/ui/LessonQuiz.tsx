// The two controls a running plan has in the teacher's top bar on a question step: the presenter timer and "End quiz".
// Rules: src/core/lessonQuiz.ts.
import { useEffect, useRef, useState } from 'react'
import { Flag, Pause, Play, RotateCcw, Timer } from 'lucide-react'
import type { QuestionLength } from '../core/lesson'
import { QUIZ_KEY, TIMER_KEY, TIMER_PRESETS, readPreset, readQuizStore, timerPause, timerReset, timerSeconds, timerStart, timerView, type QuizStore } from '../core/lessonQuiz'
import { LENGTH_SECONDS } from '../core/quizBuild'
import { setQuestion } from '../core/voteApi'
import { RESULTS_KEY } from '../core/voting'

// ------------------------------------------------------------------ the record kept for the lesson

let quizMemory: QuizStore = {} // where sessionStorage is not available: kept while the page is open

export function loadQuizStore(): QuizStore {
  try {
    return readQuizStore(sessionStorage.getItem(QUIZ_KEY))
  } catch {
    return quizMemory
  }
}

export function saveQuizStore(next: QuizStore): QuizStore {
  quizMemory = next
  try {
    sessionStorage.setItem(QUIZ_KEY, JSON.stringify(next))
  } catch {
    /* kept in memory */
  }
  return next
}

// ------------------------------------------------------------------ the timer

const keptPreset = (): number | null => {
  try {
    return readPreset(localStorage.getItem(TIMER_KEY))
  } catch {
    return null
  }
}

/** Mount it with a key per step, so every question starts with a fresh timer. */
export function TimerChip({ length }: { length: QuestionLength | undefined }) {
  const [preset, setPreset] = useState(keptPreset)
  const [timer, setTimer] = useState(timerReset)
  const [now, setNow] = useState(() => Date.now())
  const running = timer.since !== null
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [running])
  const view = timerView(timer, timerSeconds(preset, length), now)
  const choose = (v: string) => {
    setPreset(readPreset(v))
    setTimer(timerReset())
    try {
      if (readPreset(v) === null) localStorage.removeItem(TIMER_KEY)
      else localStorage.setItem(TIMER_KEY, v)
    } catch {
      /* the choice lasts for this screen */
    }
  }
  const toggle = () => {
    const t = Date.now()
    setNow(t)
    setTimer((x) => (x.since === null ? timerStart(x, t) : timerPause(x, t)))
  }
  return (
    <span className={`lesson-timer ${view.tone}`} data-testid="timer" data-tone={view.tone}>
      <Timer size={13} aria-hidden />
      <b className="mono" role="timer" data-testid="timer-time">
        {view.text}
      </b>
      <button className="btn btn-ghost" onClick={toggle} aria-label={running ? 'Pause the timer' : 'Start the timer'} title={running ? 'Pause' : 'Start'} data-testid="timer-toggle">
        {running ? <Pause size={13} /> : <Play size={13} />}
      </button>
      <button className="btn btn-ghost" onClick={() => setTimer(timerReset())} aria-label="Reset the timer" title="Reset" data-testid="timer-reset">
        <RotateCcw size={13} />
      </button>
      <select
        value={preset === null ? 'auto' : String(preset)}
        onChange={(e) => {
          choose(e.target.value)
          e.target.blur() // the arrows go back to moving between steps
        }}
        aria-label="Timer length"
        title="Timer length. It never closes voting."
        data-testid="timer-preset"
      >
        <option value="auto">auto ({LENGTH_SECONDS[length ?? 'medium']} s)</option>
        {TIMER_PRESETS.map((p) => (
          <option key={p} value={p}>
            {p} s
          </option>
        ))}
      </select>
    </span>
  )
}

// ------------------------------------------------------------------ End quiz

/**
 * "End quiz" with one question before it acts. With phone voting on, the room is moved to the results first, which refuses any vote
 * still on its way; only then does the screen move. When that call fails the screen stays and the teacher can try again.
 */
export function EndQuiz({ question, revealed, room, onEnd }: { question: number; revealed: boolean; room: { code: string; secret: string; label: string } | null; onEnd: () => void }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const going = useRef(false)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])
  const close = () => {
    setAsking(false)
    setError(false)
  }
  useEffect(() => {
    if (!asking) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [asking])
  const end = async () => {
    if (going.current) return
    going.current = true
    setBusy(true)
    setError(false)
    try {
      if (room && (await setQuestion(room.code, room.secret, RESULTS_KEY, room.label)) !== 'ok') throw new Error('refused')
      // the teacher moved to another step while the call was out: leave the screen where they put it
      if (!gone.current) onEnd()
    } catch {
      if (!gone.current) setError(true)
    } finally {
      going.current = false
      if (!gone.current) setBusy(false)
    }
  }
  return (
    <span className="lesson-endquiz">
      <button className="btn" onClick={() => (asking ? close() : setAsking(true))} aria-expanded={asking} data-testid="quiz-end">
        <Flag size={13} /> End quiz
      </button>
      {asking && (
        <div className="lesson-room-confirm lesson-endquiz-ask" role="alertdialog" aria-label="End the quiz?" data-testid="quiz-end-ask">
          <span>
            <b>End the quiz after question {question}?</b> Questions not shown are left out.
            {!revealed && ' This one is not revealed, so it is left out too.'}
          </span>
          {error && (
            <span role="alert" data-testid="quiz-end-error">
              <b>Could not reach the voting room (no connection?).</b> Nothing changed. Try again.
            </span>
          )}
          <span className="lesson-room-actions">
            <button className="btn btn-primary" autoFocus disabled={busy} onClick={() => void end()} data-testid="quiz-end-yes">
              {error ? 'Try again' : 'End quiz'}
            </button>
            <button className="btn" onClick={close} data-testid="quiz-end-no">
              Keep going
            </button>
          </span>
        </div>
      )}
    </span>
  )
}
