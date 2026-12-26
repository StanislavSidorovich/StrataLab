// The description of a table: one paragraph, or a list when the file wrote a fact per line.
import { langOf } from '../../core/projectTranslation'
import { Words } from './Words'

export function About({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return <p className={className} lang={langOf(text)}><Words text={text} /></p>
  return <ul className={`tp-about ${className ?? ''}`} lang={langOf(text)}>{lines.map((l, i) => <li key={i}><Words text={l} /></li>)}</ul>
}
