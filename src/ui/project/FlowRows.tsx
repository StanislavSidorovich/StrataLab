// Who changes to what, or what goes where: each chain a row of boxes joined by arrows (`flow` of a lesson or of a read block).
import { Fragment } from 'react'
import { langOf } from '../../core/projectTranslation'
import { Words } from './Words'

export function FlowRows({ flow, label }: { flow: readonly (readonly string[])[]; label: string }) {
  return (
    <div className="tp-flow" role="group" aria-label={label} data-testid="flow">
      {flow.map((chain, i) => (
        <ol key={i}>
          {chain.map((box, j) => (
            <Fragment key={j}>
              {j > 0 && <li className="tp-flow-to" aria-hidden="true">→</li>}
              <li lang={langOf(box)}><Words text={box} /></li>
            </Fragment>
          ))}
        </ol>
      ))}
    </div>
  )
}
