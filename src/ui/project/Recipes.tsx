// "What do you need to do now?": closed until asked. Pick a question, read the move, put its skeleton into the editor (Blank) or
// copy it (Lines, where there is no editor). Data: src/data/triggerProject/recipes.ts.
import { useId, useState } from 'react'
import { Check, ChevronDown, Copy, Signpost, TextCursorInput } from 'lucide-react'
import { RECIPES, skeletonOf, type Recipe } from '../../data/triggerProject/recipes'
import { Prose } from '../Prose'
import { sqlNodes } from './Sql'

export function Recipes({ onInsert, startOpen = false }: { onInsert?: (skeleton: string) => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const panel = useId()
  const [id, setId] = useState<string | null>(null)
  const picked = RECIPES.find((r) => r.id === id)
  return (
    <div className="tp-recipes">
      <button type="button" className="mk-btn" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={() => setOpen(!open)} data-testid="recipes-open">
        <Signpost size={15} aria-hidden="true" /> What do you need to do now? <ChevronDown size={14} className="tp-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div id={panel} className="tp-recipes-panel" data-testid="recipes">
          <div className="tp-questions" role="group" aria-label="What do you need to do?">
            {RECIPES.map((r) => (
              <button key={r.id} type="button" aria-pressed={r.id === id} onClick={() => setId(r.id)} data-testid={`recipe-${r.id}`}>{r.question}</button>
            ))}
          </div>
          {picked ? <One key={picked.id} recipe={picked} onInsert={onInsert} /> : <p className="mk-muted">Pick the question closest to what you want the next lines to do.</p>}
        </div>
      )}
    </div>
  )
}

function One({ recipe, onInsert }: { recipe: Recipe; onInsert?: (skeleton: string) => void }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const code = skeletonOf(recipe)
  const coloured = sqlNodes(recipe.lines.map(([line]) => line).join('\n'))
  return (
    <div className="tp-recipe" role="region" aria-label={recipe.question} data-testid="recipe">
      <p className="tp-idea"><Prose text={recipe.idea} /></p>
      <p className="mk-muted"><Prose text={recipe.where} /> Put your own names for <code className="mono">your_table</code> and the like, and fill every <code className="mono">____</code>.</p>
      <ol className="tp-skeleton" aria-label="The skeleton, line by line">
        {recipe.lines.map(([, note], i) => (
          <li key={i}>
            <code className="mono">{coloured[i]}</code>
            <span><Prose text={note} /></span>
          </li>
        ))}
      </ol>
      <p><b>A frequent mistake.</b> <Prose text={recipe.mistake} /></p>
      <div className="mk-row">
        {onInsert ? (
          // the second click of a double click is not a second skeleton, and does not take the focus back from the editor
          <button type="button" className="mk-btn" onMouseDown={(e) => e.detail > 1 && e.preventDefault()} onClick={(e) => e.detail < 2 && onInsert(code)} data-testid="recipe-insert"><TextCursorInput size={15} aria-hidden="true" /> Insert at the cursor</button>
        ) : (
          <button type="button" className="mk-btn" data-testid="recipe-copy" onClick={() => {
            if (!navigator.clipboard) return setCopied(false)
            void navigator.clipboard.writeText(code).then(() => setCopied(true), () => setCopied(false))
          }}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} Copy the skeleton</button>
        )}
        <span className="mk-muted" role="status">{onInsert ? 'Ctrl+Z in the editor takes it out again.' : copied === false ? 'Copying is blocked here: select the lines and copy them.' : copied ? 'Copied.' : ''}</span>
      </div>
    </div>
  )
}
