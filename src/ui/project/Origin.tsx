// "Where it all came from", at the start of a project: the database script, the tables script, the test rows, the triggers, the
// cases. Each link says what was run and what it left; the counts are read from the project itself.
import { useMemo } from 'react'
import { splitSetup } from '../../core/projectTimeline'
import { originOf } from '../../core/projectOrigin'
import { useOpen } from './openContext'
import { SqlPre } from './Sql'
import { Words } from './Words'

export function Origin() {
  const { project, steps } = useOpen()
  const parts = useMemo(() => splitSetup(project.setup), [project.setup])
  return (
    <section className="mk-card" data-testid="project-origin">
      <h3 className="mk-h3">Where it all came from</h3>
      <ol className="tp-origin">
        {originOf(project.database, parts, steps).map((l) => (
          <li key={l.title}>
            <b>{l.title}</b>
            <span><span className="mk-muted">Run:</span> {l.run}</span>
            <span><span className="mk-muted">Result:</span> {l.result}</span>
            {l.code && <details className="mk-ref"><summary>The script</summary><SqlPre code={l.code} /></details>}
          </li>
        ))}
      </ol>
      {project.source && <p className="mk-muted"><Words text={project.source} /></p>}
    </section>
  )
}
