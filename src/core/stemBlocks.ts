// A BI open question keeps its stem as written: text, Markdown tables and ``` blocks, with the questions (a), (b) after
// the data. This cuts it into those pieces in their own order, for the page. Pure TypeScript; tests/biExamFormat.test.ts.
import type { BankTable } from './examBank'

export type StemBlock = { text: string } | { code: string } | { table: BankTable }

const cellsOf = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))

export function stemBlocks(stem: string): StemBlock[] {
  const lines = stem.replace(/\r\n/g, '\n').split('\n')
  const out: StemBlock[] = []
  let text: string[] = []
  const flush = () => {
    const t = text.join('\n').trim()
    if (t) out.push({ text: t })
    text = []
  }
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      flush()
      const code: string[] = []
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i])
      out.push({ code: code.join('\n') })
    } else if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      flush()
      const columns = cellsOf(lines[i])
      const rows: string[][] = []
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cellsOf(lines[i]))
      i--
      out.push({ table: { columns, rows } })
    } else text.push(lines[i])
  }
  flush()
  return out
}

/** A model answer in parts, shown with a line for each: "… rows. (b) The …". The words are not touched. */
export const answerLines = (answer: string) => answer.replace(/([.:;!?)`]) (?=\([b-f]\) )/g, '$1\n')
