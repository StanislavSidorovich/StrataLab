// Annotated code: a note to the right of a line of code, for the theory of the exam prep page (and any other page that
// shows code to read). Pure rules, no React; the picture is src/ui/AnnotatedCode.tsx.
//
// Format: next to a text of code (`code`, `sql`, `syntax`) an optional `notes` array, one entry per LINE of the code in order:
// a string explains that line, `null` says nothing about it. The two must have the same length (tests/annotated.test.ts holds
// every content file to it). Authors do not count lines by hand: `annotate([[line, note?], …])` builds both. A note is plain
// text with `code` in backticks, one short sentence. The code itself stays plain: Run and Copy never see a note.

export type LineNotes = (string | null)[]

export interface Annotated {
  code: string
  notes: LineNotes
}

/** Build code and notes together from rows of `[line]` or `[line, note]`; a line may not hold a newline. */
export function annotate(rows: ([string] | [string, string | null])[]): Annotated {
  for (const [line] of rows) if (line.includes('\n')) throw new Error(`annotate: one row holds a newline: ${line.slice(0, 40)}`)
  return { code: rows.map(([line]) => line).join('\n'), notes: rows.map(([, note]) => note ?? null) }
}

/** The number of lines of a code text, as the notes count them. */
export const codeLines = (code: string) => code.split('\n').length

/** True when the notes line up with the code: one entry per line, and at least one real note. */
export const notesFit = (code: string, notes: LineNotes | undefined) => !notes || (notes.length === codeLines(code) && notes.some((n) => !!n))

/** The notes of a code text, padded or cut to its lines, so a wrong array can never shift a note under another line. */
export const notesOf = (code: string, notes: LineNotes | undefined): LineNotes | null =>
  notes && notesFit(code, notes) ? notes : null

/** localStorage key of the "Hide notes" choice. */
export const HIDE_NOTES_KEY = 'stratalab.hide-notes'

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** The saved choice; notes are shown when nothing is saved or storage is missing. */
export function readHideNotes(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try {
    return storage?.getItem(HIDE_NOTES_KEY) === '1'
  } catch {
    return false
  }
}

/** Remember the choice; without storage it lasts until the page is closed. */
export function writeHideNotes(hide: boolean, storage: Pick<Storage, 'setItem' | 'removeItem'> | null = safeStorage()) {
  try {
    if (hide) storage?.setItem(HIDE_NOTES_KEY, '1')
    else storage?.removeItem(HIDE_NOTES_KEY)
  } catch {
    /* kept in memory only */
  }
}

/** Where the comment of a line of Python starts: the first `#` outside quotes, -1 for none. */
function commentAt(line: string): number {
  let quote = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = ''
    } else if (c === "'" || c === '"') quote = c
    else if (c === '#') return i
  }
  return -1
}

/** Python with `# comments` at the ends of its lines, as code and notes. A line that is only a comment stays in the code. */
export function splitComments(code: string): { code: string; notes: LineNotes | undefined } {
  const rows = code.split('\n').map((line): [string, string | null] => {
    const at = commentAt(line)
    const before = at < 0 ? '' : line.slice(0, at).trimEnd()
    return before ? [before, line.slice(at + 1).trim() || null] : [line, null]
  })
  const notes = rows.map(([, n]) => n)
  return { code: rows.map(([l]) => l).join('\n'), notes: notes.some(Boolean) ? notes : undefined }
}
