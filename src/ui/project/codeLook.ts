// The editor of the project page in the page's code colours. The colours are the CSS variables of project.css, so the two looks
// differ only in what CodeMirror itself draws as dark (the completion list, the selection).
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { SQL_TAGS } from '../../core/sqlColor'

const colours = syntaxHighlighting(HighlightStyle.define(SQL_TAGS.map(([tag, name]) => ({ tag, color: `var(--c-${name})` }))))

const look = (dark: boolean) => [
  EditorView.theme(
    {
      '&': { backgroundColor: 'var(--c-bg)', color: 'var(--c-text)' },
      '.cm-content': { caretColor: 'var(--c-text)' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--c-text)' },
      '.cm-gutters': { backgroundColor: 'var(--c-bg)', color: 'var(--c-muted)', border: 'none' },
      '.cm-activeLineGutter': { backgroundColor: 'transparent' },
      // the pair of the bracket at the cursor; one without a pair is said by the page once the editor is left, not while typing
      '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--c-select)', outline: '1px solid var(--c-text)' },
      '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: 'transparent' },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { background: 'var(--c-select)' },
      '.cm-tooltip': { backgroundColor: 'var(--c-bg)', color: 'var(--c-text)', border: '1px solid var(--c-line)' },
    },
    { dark },
  ),
  colours,
]

export const CODE_LOOK = { light: look(false), dark: look(true) }
