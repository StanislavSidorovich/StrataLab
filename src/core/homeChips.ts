// The buttons above the query box of a homework question (src/ui/HomeParts.tsx `QueryChips`): where a tapped word goes. Pure.

/**
 * Was the submitted query mostly pasted? The editor remembers the longest single paste (in characters); the signal is on when that
 * paste was longer than 40 characters or was at least half of the final text. Chips, typing and autocorrect never paste. An empty text is not pasted.
 * An honest signal for the lecturer, not a verdict: a student may have copied a query of their own from Lab.
 */
export const pastedMostly = (longestPaste: number, finalLength: number): boolean => finalLength > 0 && longestPaste > 0 && (longestPaste > 40 || longestPaste * 2 >= finalLength)

/** Where the next chip goes, as `a..b` of the text (the caret, or the selection that the chip replaces). */
export interface Sel {
  a: number
  b: number
}

/**
 * The text with `tok` put at the caret: a space before it unless the text there is empty or already ends in white space or a bracket
 * (or the chip is a comma, a closing bracket or a semicolon, which also take back the space before them), a space after it unless it opens a
 * bracket, is a quote (the text typed next goes inside it) or white space follows.
 * A caret outside the text (the text was changed meanwhile) is pulled back inside it; no caret means the end.
 */
export function insertChip(text: string, sel: Sel | null, tok: string): { text: string; caret: number } {
  const a = Math.max(0, Math.min(sel?.a ?? text.length, text.length))
  const b = Math.max(a, Math.min(sel?.b ?? text.length, text.length))
  let before = text.slice(0, a)
  const after = text.slice(b)
  // a comma, a closing bracket and a semicolon stick to the word before them ("a," not "a ,")
  if (/^[,;)]$/.test(tok)) before = before.replace(/ $/, '')
  // a quote is a delimiter: the typed text goes right inside it ('Lisbon', not ' Lisbon ')
  const quote = tok === "'"
  const lead = quote || before === '' || /[\s(]$/.test(before) || /^[,;)]$/.test(tok) ? '' : ' '
  const trail = quote || /\($/.test(tok) || /^\s/.test(after) ? '' : ' '
  const put = lead + tok + trail
  return { text: before + put + after, caret: before.length + put.length }
}
