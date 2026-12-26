// "Tables" beside the code: the tables of this rule and the new row as boxes, a line for each foreign key with its columns in
// words, the box and column of the alias at the cursor marked, and the same tables as a link to Quaera Model.
import { ExternalLink } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { MODEL_WINDOW, modelDdl, modelUrl } from '../../core/modelLink'
import { modelTables, setupTables, tableMap } from '../../core/projectSchema'
import { stepTable } from '../../core/triggerProject'
import type { ProjectStep, TriggerProject } from '../../data/triggerProject/types'
import { useAside } from './asideStore'
import { DiagramView } from './Diagram'

export function TableMap({ project, step }: { project: TriggerProject; step: ProjectStep }) {
  const [all, setAll] = useState(false)
  const lit = useAside((s) => s.lit)
  const tables = useMemo(() => setupTables(project.setup), [project.setup])
  const shown = useMemo(() => Object.fromEntries(Object.entries(step.show ?? {}).map(([t, s]) => [t, s.columns])), [step])
  const map = tableMap(tables, step.tables, { on: step.script ? null : stepTable(step), all, shown, words: project.linkWords })
  const rule = step.tables.join()
  const [url, setUrl] = useState('')
  useEffect(() => {
    let off = false
    const { sql } = modelDdl(modelTables(tables, step.tables), step.title)
    modelUrl(sql, step.title).then((u) => !off && setUrl(u), () => {})
    return () => void (off = true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables, rule, step.title])
  return (
    <section className="tp-map-tables" data-testid="table-map" aria-label="Tables of this rule as a picture">
      <DiagramView diagram={map} label="Tables of this rule" lit={lit} />
      <div className="mk-row">
        <button type="button" className="mk-link" aria-pressed={all} onClick={() => setAll(!all)} data-testid="table-map-all">{all ? 'Key columns only' : 'All columns'}</button>
        {url && <a className="mk-btn" href={url} target={MODEL_WINDOW} data-testid="open-in-model"><ExternalLink size={14} aria-hidden="true" /> Open in Model</a>}
      </div>
      {url && <p className="mk-muted tp-map-note">Model gets the tables of this rule inside the link itself (after the #), in this browser. No server receives them.</p>}
    </section>
  )
}
