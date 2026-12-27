// "Allowed values" beside a blank that takes a text: every CHECK list of the rule's tables, side by side, with what each value
// means where the project says it. It never marks the value the blank wants. Rules: src/core/allowedValues.ts.
import { useState } from 'react'
import { disjoint, type ValueList } from '../../core/allowedValues'
import { Words } from './Words'

export interface Values {
  lists: ValueList[]
  words?: Record<string, Record<string, string>>
}

export function AllowedValues({ text, values, n }: { text: string; values: Values; n?: number }) {
  const [open, setOpen] = useState(false)
  if (!values.lists.length || !text.includes("'")) return null
  return (
    <span className="tp-values">
      <button type="button" className="mk-link" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="allowed-values">
        {n !== undefined && <span className="tp-slot-n" aria-hidden="true">{n}</span>}Allowed values
      </button>
      {open && (
        <span className="tp-values-box" role="group" aria-label="Allowed values" data-testid="allowed-values-list">
          {values.lists.map((l) => (
            <span key={`${l.table}.${l.column}`} className="tp-values-col">
              <b className="mono">{l.table}.{l.column}</b>
              {l.values.map((v) => {
                const means = values.words?.[`${l.table}.${l.column}`]?.[v]
                return <span key={v}><code className="mono">'{v}'</code>{means && <span className="mk-muted"> <Words text={means} /></span>}</span>
              })}
            </span>
          ))}
          {disjoint(values.lists) && <span className="tp-values-note">These lists share no value: the value tells whose status it is.</span>}
        </span>
      )}
    </span>
  )
}
