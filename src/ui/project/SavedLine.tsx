// The quiet line under the code: that it is kept and when, "Save a copy" as one file, and the earlier versions of this step.
import { useState } from 'react'
import { copyFileName, projectCopy } from '../../core/projectCopy'
import { progressFile } from '../../core/projectProgress'
import { whenText, WHY_TEXT, type Snapshot, type Version } from '../../core/projectVersions'
import { download } from '../../db/export'
import { useProjectFile } from './projectFileStore'
import type { ProjectStore } from './projectStore'
import { SqlPre } from './Sql'

/** The code of a version: the editor's text, then what was typed in the blanks of the levels. */
const codeOf = (v: Version) => [v.draft, ...Object.values(v.levels ?? {}).map((w) => Object.values(w?.answers ?? {}).filter((a) => a.trim()).join('\n'))].filter((s) => s?.trim()).join('\n\n')

export function SavedLine({ route, project, step, useProject, onRestore }: { route: string; project: string; step: string; useProject: ProjectStore; onRestore: (was: Snapshot) => void }) {
  const saved = useProject((s) => s.saved)
  const savedAt = useProject((s) => s.savedAt)
  const versions = useProject((s) => s.versions[step]) ?? []
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  const save = () => {
    const at = new Date()
    const raw = useProject.getState().raw()
    const source = route === 'file' ? useProjectFile.getState().source : null
    download(source ? projectCopy(source, project, raw, at) : progressFile(project, raw, at), copyFileName(project, at, !!source), 'application/json;charset=utf-8')
    setCopied(true)
  }
  const now = Date.now()
  return (
    <div className="tp-saved" data-testid="saved-line">
      <div className="tp-saved-row">
        <span data-testid="saved-state">{saved ? <>Saved in this browser{savedAt && <> · {whenText(savedAt, now)}</>}</> : <b className="tp-fold-bad">Not saved: this browser keeps nothing</b>}</span>
        <button type="button" className="mk-link" data-testid="save-copy" title="One file that opens here already filled in. It holds your code and answers." onClick={(e) => e.detail < 2 && save()}>Save a copy</button>
        {versions.length > 0 && <button type="button" className="mk-link" aria-expanded={open} data-testid="versions-toggle" onClick={() => setOpen(!open)}>Earlier versions ({versions.length})</button>}
      </div>
      {copied && <p className="mk-muted" role="status" data-testid="copy-saved">The copy holds your code and answers: do not send it as an empty task. Open it with "Open project file…". If no file appeared, a download manager may have taken it.</p>}
      {open && (
        <ol className="tp-versions" data-testid="versions">
          {versions.map((v, i) => (
            <li key={`${v.at}-${i}`}>
              <span>{whenText(v.at, now)} <span className="mk-muted">{WHY_TEXT[v.why]}</span></span>
              <button type="button" className="mk-link" aria-expanded={shown === i} onClick={() => setShown(shown === i ? null : i)}>View</button>
              <button type="button" className="mk-link" data-testid={`version-back-${i}`} onClick={() => { onRestore({ draft: v.draft, levels: v.levels }); setOpen(false); setShown(null) }}>Put back</button>
              {shown === i && <SqlPre code={codeOf(v)} />}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
