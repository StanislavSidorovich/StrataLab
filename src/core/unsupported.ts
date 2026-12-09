// Is an error one Lab gave because it does not run that T-SQL (a refusal), or a syntax error from DuckDB after
// translation that may be a T-SQL feature Lab lacks? The error then links to "What works in Lab's T-SQL"
// (src/data/tsqlSupport.ts). Refusals come from translate.py (_proc_message, Refused) and tsqlRun.ts (REFUSED and the
// notes around it); their wording is the contract here, tests/unsupported.test.ts holds one of each.

export type Unsupported = 'refused' | 'maybe' | null

const REFUSED = [
  /Practi[sc]e (?:it|this part) in SQL Server/i,
  /\bnot in Lab\b/i,
  /\bLab does not run\b/i,
  /\bLab has no\b/i,
  /\bcannot run here\b/i,
  /\bLab runs (?:triggers on tables only|DML triggers|cursors declared by name)\b/i,
  /\bLab'?s cursors (?:are read-only|only go forward)\b/i,
  /\bLab cannot run this\b/i,
  /can't be called once per row inside a query here/i,
]

const MAYBE = [/syntax error at (?:or near|end of input)/i, /Scalar Function with name \w+ does not exist/i, /Catalog "[^"]+" does not exist/i, /Can only update base table/i, /WITH RECURSIVE to use recursive CTEs/i]

export function unsupportedKind(text: string): Unsupported {
  if (REFUSED.some((r) => r.test(text))) return 'refused'
  if (MAYBE.some((r) => r.test(text))) return 'maybe'
  return null
}

/** The strongest kind among several messages (a script's Messages). */
export function unsupportedIn(texts: string[]): Unsupported {
  let out: Unsupported = null
  for (const t of texts) {
    const k = unsupportedKind(t)
    if (k === 'refused') return k
    out ??= k
  }
  return out
}
