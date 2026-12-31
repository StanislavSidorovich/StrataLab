// An example's code on a phone: long lines wrap instead of running off the side, and what wraps is indented under its own line
// (src/core/hangingIndent.ts). Only the screen changes: the text, its copy and its run are the same.
import { useSyncExternalStore } from 'react'
import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { hangingIndent } from '../core/hangingIndent'

function indents(view: EditorView): DecorationSet {
  const out = new RangeSetBuilder<Decoration>()
  for (const { from, to } of view.visibleRanges) {
    for (let at = from; at <= to; ) {
      const line = view.state.doc.lineAt(at)
      const n = hangingIndent(line.text)
      // 6px is the editor's own left padding of a line
      out.add(line.from, line.from, Decoration.line({ attributes: { style: `text-indent:-${n}ch;padding-left:calc(${n}ch + 6px)` } }))
      at = line.to + 1
    }
  }
  return out.finish()
}

export const WRAP_LINES = [
  EditorView.lineWrapping,
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = indents(view)
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged) this.decorations = indents(u.view)
      }
    },
    { decorations: (p) => p.decorations },
  ),
]

const NARROW = '(max-width: 600px)'
const watch = (changed: () => void) => {
  const m = window.matchMedia(NARROW)
  m.addEventListener('change', changed)
  return () => m.removeEventListener('change', changed)
}
export const useNarrowScreen = () => useSyncExternalStore(watch, () => window.matchMedia(NARROW).matches, () => false)
