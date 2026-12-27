// How the blocks of a page to read share its width: short ones side by side, and a block with a picture or a table beside its words.
// Which block stands where is computed from what is in it, so a project file says nothing about layout. Pure.
import type { ReadBlock } from '../data/triggerProject/types'

const length = (b: ReadBlock) => [...(b.text ?? []), ...(b.after ?? [])].join('').length

/** Words and perhaps a small table: nothing that needs the whole width. */
export const isShort = (b: ReadBlock): boolean =>
  !b.schema && !b.diagram && !b.flow && !b.code && length(b) <= 700 && (!b.table || (b.table.columns.length <= 4 && b.table.rows.length <= 8 && b.table.rows.flat().join('').length <= 500))

/** The blocks in the rows they are shown in: up to three short neighbours share one, four of them go two and two. */
export function readRows(blocks: readonly ReadBlock[]): number[][] {
  const rows: number[][] = []
  for (let i = 0; i < blocks.length; ) {
    let n = 0
    while (i + n < blocks.length && isShort(blocks[i + n])) n++
    if (!n) rows.push([i++])
    while (n > 0) {
      const take = n === 4 ? 2 : Math.min(3, n)
      rows.push(Array.from({ length: take }, (_, k) => i + k))
      i += take
      n -= take
    }
  }
  return rows
}

/** `table`: the table on the left and what to look at on the right; `picture`: the words on the left, the picture on the right. */
export function splitOf(b: ReadBlock): 'table' | 'picture' | null {
  if (!length(b) || b.schema) return null
  if (b.diagram || b.flow) return b.table ? null : 'picture'
  return b.table && !b.code && b.table.columns.length <= 5 ? 'table' : null
}
