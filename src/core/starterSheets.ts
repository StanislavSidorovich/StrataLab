// Free-practice starter sheets (src/data/starterSheets.ts): the text of the tab. Pure. The tasks are comments with two
// empty lines under each (a statement ends at `;` or a blank line, src/core/statementAt.ts, so the room under a task is
// the place for one query). The answers sit in one block comment at the end: F5 (run the whole tab) and a select-all run
// do not touch them, and a student copies one out when stuck.
import { SHEETS, type SheetDef, type SheetId, type SheetTask } from '../data/starterSheets'

const rowWord = (n: number) => `${n} row${n === 1 ? '' : 's'}`

/** The tab text's first lines, before the first task: how to use the sheet. */
function header(sheet: SheetDef): string[] {
  const library = sheet.id === 'library'
  return [
    `-- Free practice · ${sheet.about}.`,
    '-- Write each answer under its task, put the cursor in it and press Ctrl+Enter (runs only that query).',
    '-- A query ends at a ; or at a blank line: keep yours without blank lines inside, or select it all before Ctrl+Enter.',
    '-- CREATE PROCEDURE, TRIGGER and VIEW have ; inside and GO after: select all of it, then Ctrl+Enter.',
    '-- F5 runs the whole tab; the answers at the end are in a comment, so it never runs them.',
    ...(library
      ? ['-- Tasks marked "then check" change the library. Help > Restore library tables puts it back; Reset sheet starts this text again.']
      : ['-- These tasks only read the shop. Help > Reset free-practice sheet starts this text again.']),
    '-- Levels: Basic = one idea. Core = two ideas, or several tables. Exam+ = the first answer you think of is wrong.',
    '-- More task sets coming soon.',
  ]
}

export const SHEET_HEADER_LINES = header(SHEETS.library).length

function taskLines(t: SheetTask, n: number): string[] {
  const goal = t.check ? `then check: ${t.check}  → ${rowWord(t.checkRows!)}` : `→ ${rowWord(t.rows!)}`
  return [`-- ${n}. [${t.level}] ${t.text}`, `--    ${goal}`]
}

/** The answers, inside one block comment, numbered as the tasks are. */
export function answerBlock(sheet: SheetDef): string {
  const body = sheet.tasks.map((t, i) => `-- ${i + 1}.\n${t.answer}${t.check ? `\n-- then:\n${t.check}` : ''}`)
  return `/*\n${body.join('\n')}\n*/`
}

/** The whole tab text of a sheet. */
export function sheetText(id: SheetId): string {
  const sheet = SHEETS[id]
  const out: string[] = [...header(sheet), '']
  let topic = ''
  sheet.tasks.forEach((t, i) => {
    if (t.topic !== topic) {
      topic = t.topic
      out.push(`-- ${topic}`)
    }
    out.push(...taskLines(t, i + 1), '', '', '')
  })
  out.push('-- ===== ANSWERS (scroll here only when stuck; copy one out of the comment) =====', answerBlock(sheet), '')
  return out.join('\n')
}

/** `#sheet=library` / `#sheet=demo`: opens that sheet (documented in ROADMAP; no other app links to it). */
export function sheetFromHash(hash: string): SheetId | null {
  const m = /(?:^#|&)sheet=(library|demo)(?:&|$)/i.exec(hash)
  return m ? (m[1].toLowerCase() as SheetId) : null
}

export const hashWithoutSheet = (hash: string): string => {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !/^sheet=/i.test(p))
  return rest.length ? `#${rest.join('&')}` : ''
}

/** The sheet a practice page offers at its end: the library for the T-SQL book, the demo shop for the SQL book. */
export const sheetOfBook = (kind: string): SheetId | null => (kind === 'exam' ? 'library' : kind === 'sql' ? 'demo' : null)
