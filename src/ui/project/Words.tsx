// A text of the project's file: `code` in backticks, and marked as Russian where it is (src/core/projectTranslation.ts).
import { langOf } from '../../core/projectTranslation'
import { Prose } from '../Prose'

export function Words({ text }: { text: string }) {
  const lang = langOf(text)
  return lang ? <span lang={lang}><Prose text={text} /></span> : <Prose text={text} />
}
