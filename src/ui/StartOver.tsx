// "Start over" in a practice page's header: asks which, one topic or all, then clears the answers and marks there and,
// on the exam page, puts the changed tables back. Text size and closed hints stay.
import { useState, type RefObject } from 'react'
import { RotateCcw, X } from 'lucide-react'
import type { StoreApi, UseBoundStore } from 'zustand'
import { hasWork, startOver, type PracticeProgress, type SectionTasks } from '../core/sqlPractice'
import { useExamTables } from './examRun'
import { useLab } from './store'

interface Props {
  sections: SectionTasks[]
  titles: { id: string; title: string }[]
  /** the one topic shown, or null for all of them */
  topic: string | null
  scroller: RefObject<HTMLDivElement | null>
  useProgress: UseBoundStore<StoreApi<PracticeProgress>>
  /** the exam page: puts its tables back */
  restore?: () => Promise<void>
  onDone: () => void
}

/** With every topic shown, "this topic" is the one being read: the last whose top has passed the top of the page. */
function topicBeingRead(scroller: HTMLElement | null): string | null {
  if (!scroller) return null
  const line = scroller.getBoundingClientRect().top + scroller.clientHeight / 3
  let found: string | null = null
  for (const el of scroller.querySelectorAll('[data-section]')) {
    if (el.getClientRects().length && (found === null || el.getBoundingClientRect().top <= line)) found = el.getAttribute('data-section')
  }
  return found
}

export function StartOver({ sections, titles, topic, scroller, useProgress, restore, onDone }: Props) {
  const [asked, setAsked] = useState<{ topic: string | null } | null>(null)
  const progress = useProgress()
  const changed = useExamTables((s) => s.changed) && !!restore
  const close = () => setAsked(null)
  const here = sections.filter((s) => s.id === asked?.topic)
  const thisWork = hasWork(here, progress)
  const allWork = hasWork(sections, progress)
  const clear = async (which: SectionTasks[]) => {
    close()
    useProgress.setState(startOver(useProgress.getState(), which))
    onDone()
    if (!changed) return
    try {
      await restore!()
    } catch (e) {
      useLab.setState({ importError: `The tables could not be restored: ${String(e instanceof Error ? e.message : e).split('\n')[0]}` })
    }
  }
  const title = titles.find((t) => t.id === asked?.topic)?.title
  return (
    <>
      <button className="btn btn-ghost" onClick={() => setAsked({ topic: topic ?? topicBeingRead(scroller.current) })} title="Clear your answers, for this topic or all of them" aria-label="Start over">
        <RotateCcw size={14} /> <span className="hd-label">Start over</span>
      </button>
      {asked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(10,14,20,0.55)' }} onMouseDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div role="dialog" aria-modal="true" aria-label="Start over" className="w-full max-w-md rounded-xl shadow-2xl p-4 space-y-3" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
            <div className="flex items-start gap-2">
              <div className="flex-1 font-semibold text-[16px]">Start over?</div>
              <button className="btn btn-ghost" onClick={close} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="m-0" style={{ lineHeight: 1.5 }}>
              {allWork || changed
                ? `Your typed answers, hints and solved and known marks are cleared${restore ? ', and the tables are put back as they were' : ''}. This cannot be undone.`
                : 'Nothing to clear yet: you have not typed or marked anything here.'}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {here.length > 0 && (
                <button className="btn justify-center" disabled={!thisWork && !changed} onClick={() => void clear(here)} data-testid="start-over-topic">
                  This topic: {title}
                  {!thisWork && !changed && allWork ? ' (nothing to clear)' : ''}
                </button>
              )}
              <button className="btn btn-danger justify-center" disabled={!allWork && !changed} onClick={() => void clear(sections)} data-testid="start-over-all">
                All topics
              </button>
              <button className="btn btn-ghost justify-center" onClick={close} autoFocus>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
