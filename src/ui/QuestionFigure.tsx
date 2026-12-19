// The picture of an exam-bank question (`figure`, spec v1.2): above the options, scales to the column, a click or tap opens it larger.
// Shared by the mock exam, the course page, its tests and the class page. If the file does not load, the alt text stays with a short note.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, X } from 'lucide-react'
import type { BankQuestion } from '../core/examBank'

const BASE = import.meta.env.BASE_URL

export function QuestionFigure({ q }: { q: BankQuestion }) {
  const f = q.figure
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  if (!f) return null
  const src = `${BASE}${f.src}`
  return (
    <figure className="mk-figure" data-testid="question-figure">
      {failed ? (
        <div className="mk-figure-missing" role="img" aria-label={f.alt} data-testid="question-figure-missing">
          <p className="m-0">{f.alt}</p>
          <p className="mk-muted m-0">The picture could not be loaded, so the description above stands in for it.</p>
        </div>
      ) : (
        <button type="button" className="mk-figure-btn" onClick={() => setOpen(true)} aria-label={`Enlarge the picture: ${f.alt}`} data-testid="question-figure-open">
          <img src={src} alt={f.alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />
          <span className="mk-figure-zoom" aria-hidden="true"><Maximize2 size={14} /> Enlarge</span>
        </button>
      )}
      {f.caption && <figcaption className="mk-figure-cap">{f.caption}</figcaption>}
      {open &&
        createPortal(
          <div className="mk-zoom" role="dialog" aria-modal="true" aria-label="Picture, enlarged" data-testid="question-figure-zoom" onClick={() => setOpen(false)}>
            <button type="button" className="mk-zoom-close" onClick={() => setOpen(false)} aria-label="Close the picture" data-testid="question-figure-close"><X size={18} /></button>
            <img src={src} alt={f.alt} onClick={(e) => e.stopPropagation()} />
          </div>,
          document.body,
        )}
    </figure>
  )
}
