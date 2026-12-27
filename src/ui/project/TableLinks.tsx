// How the tables of the project, or of one rule, are linked: a box per table with its keys, a line per foreign key.
import { useMemo } from 'react'
import { setupTables, tableMap } from '../../core/projectSchema'
import { DiagramView } from './Diagram'
import { useOpen } from './openContext'

/** The picture of the tables with these names, in the order of the project's list; null when nothing links them. */
function useLinks(names: readonly string[]) {
  const { project } = useOpen()
  const key = names.join()
  return useMemo(() => {
    const at = (n: string) => project.tables.findIndex((t) => t.name.toLowerCase() === n.toLowerCase())
    const tables = setupTables(project.setup).sort((a, b) => at(a.name) - at(b.name))
    const map = tableMap(tables, key.split(','), { on: null, keys: true, words: project.linkWords })
    return map.arrows.length ? map : null
  }, [project, key])
}

export function TableLinks({ names }: { names: readonly string[] }) {
  const map = useLinks(names)
  if (!map) return null
  return (
    <div className="tp-links" data-testid="table-links">
      <h4 className="tp-h4">How these tables are linked</h4>
      <DiagramView diagram={map} label="How these tables are linked" />
    </div>
  )
}

export function AllLinks({ open }: { open: boolean }) {
  const { project } = useOpen()
  const map = useLinks(project.tables.map((t) => t.name))
  if (!map) return null
  return (
    <details className="mk-card tp-all-links" open={open && map.boxes.length <= 8} data-testid="all-links">
      <summary>The {map.boxes.length} tables the rules use and how they are linked</summary>
      <DiagramView diagram={map} label="All tables and how they are linked" />
    </details>
  )
}
