// The choices of a "Try it" (rules: src/core/shortPick.ts): chips to pick from, Check, right or not for each part with one
// line why, and a second try. "Show the answer" stays beside it (TheoryShort.tsx).
import { useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { checkPicks, letterOf, missingPicks, pickKey, type Picks, type ShortPick } from '../core/shortPick'
import './shortPick.css'

export function ShortPickTask({ pick, children }: { pick: ShortPick; children: ReactNode }) {
  const [picks, setPicks] = useState<Picks>({})
  const [checked, setChecked] = useState(false)
  const missing = missingPicks(pick.parts, picks)
  const results = checked ? checkPicks(pick.parts, picks) : null
  const choose = (key: string, option: string) => {
    setPicks({ ...picks, [key]: option })
    setChecked(false)
  }
  return (
    <div className={pick.stacked ? 'sp sp-stacked' : 'sp'} data-testid="theory-pick">
      <div dangerouslySetInnerHTML={{ __html: pick.lead }} />
      <ol className="sp-parts">
        {pick.parts.map((p, i) => {
          const result = results?.[i]
          return (
            <li key={i} data-testid="pick-part">
              <span className="sp-letter">{letterOf(i)}.</span>
              <div>
                <div dangerouslySetInnerHTML={{ __html: p.text }} />
                {p.groups?.map((g, k) => (
                  <div className="sp-group" role="group" aria-label={`${letterOf(i)}) ${g.name}`} key={g.name}>
                    <span className="sp-name">{g.name}</span>
                    {g.options.map((o) => {
                      const on = picks[pickKey(i, k)] === o
                      const mark = on && result ? (result.groups[k] ? 'right' : 'wrong') : undefined
                      return (
                        <button key={o} type="button" className="sp-chip" aria-pressed={on} data-mark={mark} onClick={() => choose(pickKey(i, k), o)}>
                          {mark === 'right' && <Check size={14} aria-label="right:" />}
                          {mark === 'wrong' && <X size={14} aria-label="wrong:" />}
                          {o}
                        </button>
                      )
                    })}
                  </div>
                ))}
                {result && (
                  <p className="sp-why" data-right={result.right} data-testid="pick-why">
                    <b>{result.right ? 'Right.' : 'Not yet.'}</b> <span dangerouslySetInnerHTML={{ __html: p.why ?? '' }} />
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="sp-actions">
        <button type="button" className="mk-btn primary" disabled={missing.length > 0 || checked} onClick={() => setChecked(true)} data-testid="pick-check">
          Check
        </button>
        {checked && (
          <button type="button" className="mk-btn" onClick={() => { setPicks({}); setChecked(false) }} data-testid="pick-again">
            Try again
          </button>
        )}
        {(checked || !pick.answerAfterCheck) && children}
      </div>
      {missing.length > 0 && <p className="sp-missing" data-testid="pick-missing">To check, choose: {missing.join(', ')}.</p>}
    </div>
  )
}
