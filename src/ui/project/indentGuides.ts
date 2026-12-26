// Thin upright lines at the levels of indentation of the editor, as in VS Code (the colour is `.tp-guides` in project.css).
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view'
import { guideLevels } from '../../core/indent'

function lines(view: EditorView): DecorationSet {
  const out = new RangeSetBuilder<Decoration>()
  const { doc } = view.state
  const levels = guideLevels(doc.toString().split('\n'))
  for (let i = 1; i <= doc.lines; i++) {
    const n = levels[i - 1]
    if (n > 0) out.add(doc.line(i).from, doc.line(i).from, Decoration.line({ class: 'tp-guides', attributes: { style: `--tp-ind: ${n}` } }))
  }
  return out.finish()
}

export const indentGuides = ViewPlugin.fromClass(class {
  decorations: DecorationSet
  constructor(view: EditorView) { this.decorations = lines(view) }
  update(u: ViewUpdate) { if (u.docChanged) this.decorations = lines(u.view) }
}, { decorations: (v) => v.decorations })
