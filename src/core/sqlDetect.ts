// An opened or dropped .sql file: is it an obvious SQL Server script? Only marks that DuckDB and PostgreSQL do not
// write count; anything else stays DuckDB, the default. Comments and quoted text are not read.

const MARKS: RegExp[] = [
  // GO alone on its line (SSMS's batch separator), maybe with a repeat count or a semicolon
  /^[ \t]*go(?:[ \t]+\d+)?[ \t]*;?[ \t]*\r?$/im,
  /\[dbo\]\s*\./i,
  // IDENTITY(1,1), or `id int identity`. PostgreSQL's "AS IDENTITY (START WITH 1)" is neither.
  /\bidentity\s*\(\s*-?\d+\s*,\s*-?\d+\s*\)/i,
  /\b(?:tinyint|smallint|int|bigint)\s+identity\b/i,
  /\bset\s+identity_insert\b/i,
  /\bnvarchar\b/i,
]

/** The script without its comments and 'quoted text', line breaks kept. */
function code(text: string): string {
  return text.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith("'") ? "''" : m.replace(/[^\n]/g, '')))
}

export function looksLikeTsql(text: string): boolean {
  const bare = code(text)
  return MARKS.some((m) => m.test(bare))
}
