// What the page shows inside the editor: brackets by depth, the lines the notes of "Review my draft" are about, ghost lines where
// something of the sample would stand, and words and brackets written wrong. Ghosts are decorations, not text: they are not part of
// the draft, cannot be selected into it and Check never sees them.
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { brackets } from '../../core/codeSlips'

export interface Ghost {
  /** after this line of the text, from 1; 0: above the first */
  after: number
  text: string
}

type Span = readonly [number, number]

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
const lone = Decoration.mark({ class: 'tp-br-bad', attributes: { 'data-testid': 'bad-bracket' } })
const depths = [0, 1, 2].map((d) => Decoration.mark({ class: `tp-br${d}` }))

const coloured = (state: EditorState): DecorationSet =>
  Decoration.set(brackets(state.doc.toString()).flatMap((b) => (b.bad ? [] : [depths[b.depth % 3].range(b.at, b.at + 1)])))

/** Brackets by depth, as they are typed. */
const bracketColours = StateField.define<DecorationSet>({
  create: coloured,
  update: (marks, tr) => (tr.docChanged ? coloured(tr.state) : marks),
  provide: (field) => EditorView.decorations.from(field),
})

/** `words`: places in the text, underlined as written wrong; `bad`: brackets and quotes with no other half. */
export function draftOverlay(spots: readonly number[], ghosts: readonly Ghost[], words: readonly Span[] = [], bad: readonly Span[] = []): Extension {
  const build = (state: EditorState): DecorationSet => {
    const at = (n: number) => state.doc.line(Math.min(Math.max(n, 1), state.doc.lines))
    const out: Range<Decoration>[] = [...new Set(spots)].map((n) => spot.range(at(n).from))
    for (const g of ghosts) out.push(Decoration.widget({ widget: new GhostLines(g.text), block: true, side: g.after ? 1 : -1 }).range(g.after ? at(g.after).to : 0))
    for (const [list, mark] of [[words, typo], [bad, lone]] as const)
      for (const [from, to] of list) if (to <= state.doc.length && from < to) out.push(mark.range(from, to))
    return Decoration.set(out, true)
  }
  return [
    bracketColours,
    StateField.define<DecorationSet>({
      create: build,
      update: (marks, tr) => marks.map(tr.changes),
      provide: (field) => EditorView.decorations.from(field),
    }),
  ]
}

/** Says the line of the cursor, from 1: a word written wrong is said once its line is left. */
export const cursorLine = (say: (line: number) => void): Extension =>
  EditorView.updateListener.of((u) => {
    if (u.selectionSet || u.docChanged) say(u.state.doc.lineAt(u.state.selection.main.head).number)
  })
