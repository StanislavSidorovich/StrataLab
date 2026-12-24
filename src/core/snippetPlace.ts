// Where a skeleton of "What do you need to do now?" goes in the editor: at the cursor, on lines of its own, with the indent of
// the line it lands on. Nothing written is removed; only a selected `____` is filled in.

export interface SnippetPlace {
  from: number
  to: number
  insert: string
  /** what to select afterwards, in the new text: the first blank, else the cursor after the skeleton */
  select: { anchor: number; head: number }
}

export function placeSnippet(doc: string, from: number, to: number, snippet: string): SnippetPlace {
  const blank = doc.slice(from, to) === '____'
  const at = blank ? from : to
  const lineStart = at === 0 ? 0 : doc.lastIndexOf('\n', at - 1) + 1
  const before = doc.slice(lineStart, at)
  const next = doc.indexOf('\n', to)
  const after = doc.slice(to, next < 0 ? doc.length : next)
  const indent = /^[ \t]*/.exec(before)![0]
  const onItsOwn = before.trim() === ''
  const body = snippet.split('\n').join('\n' + indent)
  // a `;` or `)` that follows stays right behind the skeleton
  const tail = after.trim() === '' || /^\s*[;,)]/.test(after) ? '' : '\n' + indent
  const insert = (onItsOwn ? '' : '\n' + indent) + body + tail
  const hole = insert.indexOf('____')
  const end = at + insert.length - tail.length
  return { from: at, to, insert, select: hole < 0 ? { anchor: end, head: end } : { anchor: at + hole, head: at + hole + 4 } }
}
