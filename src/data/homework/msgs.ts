// SQL Server style error texts and the small helpers the question sets share.
export const msg = (no: number, lvl: number, line: number, text: string) => `Msg ${no}, Level ${lvl}, State 1, Line ${line}\n${text}`
export const kwErr = (line: number, kw: string) => msg(156, 15, line, `Incorrect syntax near the keyword '${kw}'.`)
export const synErr = (line: number, tok: string) => msg(102, 15, line, `Incorrect syntax near '${tok}'.`)
export const notInGroup = (line: number, col: string) => msg(8120, 16, line, `Column '${col}' is invalid in the select list because it is not contained in either an aggregate function or the GROUP BY clause.`)
export const norm = (s: string) => s.trim().toUpperCase().replace(/\s+/g, ' ')
