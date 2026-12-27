// "Save progress" and "Load progress" (src/core/projectProgress.ts): the drafts, passed rules and answers as a file, to move them to
// another address or browser. Loading says first what the file holds and what is here, and replaces only on a second press.
import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { progressFile, progressFileName, progressSum, readProgressFile, readRaw, sumText, type RawProgress } from '../../core/projectProgress'
import type { ProjectStep } from '../../data/triggerProject/types'
import { download } from '../../db/export'
import type { ProjectStore } from './projectStore'

export function ProgressFiles({ project, steps, useProject }: { project: string; steps: readonly ProjectStep[]; useProject: ProjectStore }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ raw: RawProgress; savedAt: string | null; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadedNow, setLoadedNow] = useState(false)
  const progress = useProject((s) => s.progress)
  const ids = steps.map((s) => s.id)
  const save = () => {
    const at = new Date()
    download(progressFile(project, useProject.getState().raw(), at), progressFileName(project, at), 'application/json;charset=utf-8')
  }
  const take = async (file: File) => {
    setLoadedNow(false)
    setPending(null)
    setError(null)
    let text: string
    try {
      text = await file.text()
    } catch {
      return setError('The file could not be read. Your progress is as it was.')
    }
    const read = readProgressFile(text, project)
    if (!read.ok) return setError(`${read.error} Your progress is as it was.`)
    setPending({ raw: read.raw, savedAt: read.savedAt, name: file.name })
  }
  return (
    <div className="tp-progressfile" data-testid="progress-files">
      <h4 className="tp-h4">Your progress</h4>
      <p className="mk-muted tp-lead">It is kept in this browser, for this address only. To move it, or to keep a copy, save it to a file.</p>
      <div className="mk-row">
        <button type="button" className="mk-btn" onClick={(e) => e.detail < 2 && save()} data-testid="progress-save"><Download size={15} aria-hidden="true" /> Save progress</button>
        <button type="button" className="mk-btn" onClick={() => input.current?.click()} data-testid="progress-load"><Upload size={15} aria-hidden="true" /> Load progress</button>
        <input ref={input} type="file" accept=".json,application/json" hidden data-testid="progress-input"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void take(f) }} />
      </div>
      {error && <p className="tp-err" role="alert" data-testid="progress-error">{error}</p>}
      {pending && (
        <div className="mk-note" role="group" aria-label="Load progress" data-testid="progress-confirm">
          <p><b>In the file</b> ({pending.name}{pending.savedAt && <>, saved {new Date(pending.savedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</>}): {sumText(progressSum(steps, readRaw(pending.raw, ids)))}.</p>
          <p><b>Now here:</b> {sumText(progressSum(steps, progress))}.</p>
          <p>Loading puts the file in place of what is here.</p>
          <div className="mk-row">
            <button type="button" className="mk-btn primary" data-testid="progress-replace" onClick={() => { useProject.getState().load(pending.raw); setPending(null); setLoadedNow(true) }}>Replace my progress</button>
            <button type="button" className="mk-btn" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
      {loadedNow && <p role="status" data-testid="progress-loaded"><b>Loaded.</b> {sumText(progressSum(steps, progress))}.</p>}
    </div>
  )
}
