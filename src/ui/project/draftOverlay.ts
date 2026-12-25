// What "Review my draft" shows inside the editor: the lines its notes are about, and ghost lines where something of the sample
// would stand. Ghosts are decorations, not text: they are not part of the draft, cannot be selected into it and Check never sees them.
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'

export interface Ghost {
  /** after this line of the text, from 1; 0: above the first */
  after: number
  text: string
}

class GhostLines extends WidgetType {
  constructor(readonly text: string) {
    super()
  }
  eq(other: GhostLines) {
    return other.text === this.text
  }
  toDOM() {
    const el = document.createElement('div')
    el.className = 'tp-ghost'
    el.dataset.testid = 'ghost-line'
    el.setAttribute('aria-label', 'A ghost line: it is not part of your code')
    el.textContent = this.text
    return el
  }
  ignoreEvent() {
    return true
  }
}

const spot = Decoration.line({ class: 'tp-spot' })
const typo = Decoration.mark({ class: 'tp-typo-word', attributes: { 'data-testid': 'typo-word' } })

/** `words`: places in the text, underlined as written wrong. */
export function draftOverlay(spots: readonly number[], ghosts: readonly Ghost[], words: readonly (readonly [number, number])[] = []): Extension {
  const build = (state: EditorState): DecorationSet => {
    const at = (n: number) => state.doc.line(Math.min(Math.max(n, 1), state.doc.lines))
    const out: Range<Decoration>[] = [...new Set(spots)].map((n) => spot.range(at(n).from))
    for (const g of ghosts) out.push(Decoration.widget({ widget: new GhostLines(g.text), block: true, side: g.after ? 1 : -1 }).range(g.after ? at(g.after).to : 0))
    for (const [from, to] of words) if (to <= state.doc.length && from < to) out.push(typo.range(from, to))
    return Decoration.set(out, true)
  }
  return StateField.define<DecorationSet>({
    create: build,
    update: (marks, tr) => marks.map(tr.changes),
    provide: (field) => EditorView.decorations.from(field),
  })
}
