// The picture of an exam-bank question (`figure`, spec v1.2): above the options, scales to the column, a click or tap opens it larger.
// Shared by the mock exam, the course page, its tests and the class page; the study cards use the same picture (`Figure`). If the file does not load, the alt text stays with a short note.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, X } from 'lucide-react'
import type { BankQuestion } from '../core/examBank'

const BASE = import.meta.env.BASE_URL

export function QuestionFigure({ q }: { q: BankQuestion }) {
  return q.figure ? <Figure key={q.figure.src} src={q.figure.src} alt={q.figure.alt} caption={q.figure.caption} testid="question-figure" /> : null
}

/** A picture that opens larger on a click; `note` is a second line under the caption (a study card's "what to notice"). */
export function Figure({ src: file, alt, caption, note, testid }: { src: string; alt: string; caption?: string; note?: string; testid: string }) {
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  const src = `${BASE}${file}`
  return (
    <figure className="mk-figure" data-testid={testid}>
      {failed ? (
        <div className="mk-figure-missing" role="img" aria-label={alt} data-testid={`${testid}-missing`}>
          <p className="m-0">{alt}</p>
          <p className="mk-muted m-0">The picture could not be loaded, so the description above stands in for it.</p>
        </div>
      ) : (
        <button type="button" className="mk-figure-btn" onClick={() => setOpen(true)} aria-label={`Enlarge the picture: ${alt}`} data-testid={`${testid}-open`}>
          <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />
          <span className="mk-figure-zoom" aria-hidden="true"><Maximize2 size={14} /> Enlarge</span>
        </button>
      )}
      {caption && <figcaption className="mk-figure-cap">{caption}</figcaption>}
      {note && <p className="dc-see" data-testid={`${testid}-see`}><b>Notice:</b> {note}</p>}
      {open &&
        createPortal(
          // the second click of a double click lands on the overlay the first one opened: it must not close it
          <div className="mk-zoom" role="dialog" aria-modal="true" aria-label="Picture, enlarged" data-testid={`${testid}-zoom`} onClick={(e) => e.detail < 2 && setOpen(false)}>
            <button type="button" className="mk-zoom-close" onClick={() => setOpen(false)} aria-label="Close the picture" data-testid={`${testid}-close`}><X size={18} /></button>
            <img src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
          </div>,
          document.body,
        )}
    </figure>
  )
}
