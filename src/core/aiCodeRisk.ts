// Code that can send data out of the browser (prompt-injection audit 2026-12-03, item 1).
// The AI helper never runs code by itself, but a learner may run a block the model wrote after reading
// a table whose cells told it to. Python in Pyodide can reach `js.fetch`, and DuckDB SQL can read a URL,
// so a block that does either gets one warning line above it. It is a reading aid, not a lock: the
// block can still be inserted and run. Kept cheap and loud: a URL in a comment warns too.

export const CODE_RISK_WARNING = 'This code can send data out of your browser. Read it before you run it.'

interface Rule {
  label: string
  re: RegExp
}

// Case-insensitive on purpose: SQL is, and `IMPORT JS` is no safer than `import js`.
const RULES: Rule[] = [
  { label: 'import js', re: /\b(?:import\s+js\b|from\s+js\s+import\b)/i },
  { label: 'pyodide.http', re: /\bpyodide\s*\.\s*http\b|\bpyfetch\b|\bopen_url\b/i },
  // A call or a reference (`fetch(`, `js.fetch`, `self.fetch`), not the word in prose or SQL's
  // `FETCH FIRST/NEXT … ROWS` / a cursor's `FETCH NEXT FROM`; `fetchall` is another word.
  { label: 'fetch', re: /\.\s*fetch\b|\bfetch\s*\(|\bimport\s+fetch\b/i },
  { label: 'urllib', re: /\burllib\d?\b/i },
  // The word alone is a common column name ("requests per day"), so only the library: import or call.
  { label: 'requests', re: /\b(?:import\s+requests|from\s+requests\s+import|requests\s*\.\s*(?:get|post|put|patch|delete|head|request|session)\b)/i },
  { label: 'http.client', re: /\bhttp\s*\.\s*client\b|\bimport\s+socket\b/i },
  { label: 'XMLHttpRequest', re: /\bxmlhttprequest\b/i },
  { label: 'WebSocket', re: /\bwebsocket\b/i },
  { label: 'sendBeacon', re: /\bsendbeacon\b|\beventsource\b/i },
  { label: 'httpfs', re: /\bhttpfs\b/i },
]

const URL_RE = /\b(?:https?|wss?|s3|gs|gcs|r2|az|azure|hf|ftp):\/\/[^\s'"`)<>\]]+/gi

/**
 * What in this code can reach the network: rule labels and URLs, each once, in order of first
 * appearance kind (rules first, then URLs). Empty when nothing was found or the code is empty.
 */
export function codeRiskFindings(code: string): string[] {
  if (!code || !code.trim()) return []
  const found: string[] = []
  for (const r of RULES) if (r.re.test(code)) found.push(r.label)
  found.push(...codeUrls(code))
  return found
}

/** The URLs a piece of code names (scheme://…), each once, trailing punctuation dropped. */
export function codeUrls(code: string): string[] {
  const urls = new Set<string>()
  const found: string[] = []
  for (const m of code.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:]+$/, '')
    const key = url.toLowerCase()
    if (!urls.has(key)) {
      urls.add(key)
      found.push(url)
    }
  }
  return found
}

/** The one warning line for a block, or null. One line per block however many things matched. */
export function codeRiskWarning(code: string): { text: string; found: string[] } | null {
  const found = codeRiskFindings(code)
  return found.length ? { text: CODE_RISK_WARNING, found } : null
}
