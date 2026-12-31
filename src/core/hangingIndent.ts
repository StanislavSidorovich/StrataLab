// Where the continuation of a wrapped code line starts, in characters: two past the line's own indent, so Python's blocks stay
// readable on a narrow screen. Capped, or a deeply nested line would have no room left.
export const HANGING_MAX = 14

export function hangingIndent(line: string): number {
  const own = line.length - line.trimStart().length
  return Math.min(own + 2, HANGING_MAX)
}
