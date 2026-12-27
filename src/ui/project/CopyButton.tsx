// A button that copies a script; when the browser refuses the clipboard, the text is shown selected, to copy by hand.
import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyButton({ label, text, testId }: { label: string; text: () => string; testId: string }) {
  const [state, setState] = useState<{ copied?: boolean; manual?: string }>({})
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => box.current?.select(), [state.manual])
  const copy = async () => {
    const script = text()
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard')
      await navigator.clipboard.writeText(script)
      setState({ copied: true })
      setTimeout(() => setState((s) => (s.copied ? {} : s)), 2500)
    } catch {
      setState({ manual: script })
    }
  }
  return (
    <>
      <button type="button" className="mk-btn" onClick={() => void copy()} data-testid={testId}>
        {state.copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {state.copied ? 'Copied' : label}
      </button>
      {state.manual !== undefined && (
        <div className="tp-manual" data-testid={`${testId}-manual`}>
          <p role="alert">The browser did not allow copying. The text is selected: press Ctrl+C.</p>
          <textarea ref={box} className="mono" readOnly rows={10} value={state.manual} aria-label={label} />
          <button type="button" className="mk-link" onClick={() => setState({})}>Close</button>
        </div>
      )}
    </>
  )
}
