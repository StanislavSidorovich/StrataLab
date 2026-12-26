// Levels of indentation: where the thin guide lines of an editor stand, and the indent Enter gives the next line. Pure.

export const UNIT = '  '

const spaces = (line: string) => /^[ \t]*/.exec(line)![0].replace(/\t/g, UNIT).length

/** The indent of every line in characters; an empty line takes the smaller one of the lines around it, so a guide runs through. */
export function guideLevels(lines: readonly string[]): number[] {
  const own = lines.map((l) => (l.trim() ? spaces(l) : null))
  return own.map((n, i) => {
    if (n !== null) return n
    const above = own.slice(0, i).reverse().find((x) => x !== null) ?? 0
    const below = own.slice(i + 1).find((x) => x !== null) ?? 0
    return Math.min(above, below)
  })
}

/** The line, up to the cursor, ends by opening something: `BEGIN` or a bracket. Texts in quotes and comments do not count. */
export function opensBlock(before: string): boolean {
  const code = before.replace(/'(?:[^']|'')*'/g, "''").replace(/--.*$/, '').trimEnd()
  return code.endsWith('(') || /\bbegin$/i.test(code)
}

/** The indent of the line after Enter at the end of `before` (the text of its line up to the cursor). */
export const nextIndent = (before: string): string => /^[ \t]*/.exec(before)![0] + (opensBlock(before) ? UNIT : '')
