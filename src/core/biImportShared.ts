// What the two Business Intelligence imports (biBankImport.ts, biTheoryImport.ts) share: the checks of the words that may go
// on a public page. Pure TypeScript; tests/bi.test.ts.

export const BI_CHAPTERS = 7

/** Words that point at the university course: odd or wrong on a public page. */
const COURSE_WORDING = /\bthe slides\b|\bslides (say|give|warn|state|show)\b|\bin class\b|\bprofessor\b|\blecturer\b|\bthe lab\b/i
/** A leftover note of the authors: a source file name or a page. */
const SOURCE_NOTE = /\.txt\b|\bp\.\s?\d+/i

/** The list of forbidden names, one per line, `#` starts a comment. The file is kept outside the repository. */
export const parseForbidden = (text: string) => text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean)

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** What may not be in a text that ships, as messages under `where`. */
export function textProblems(where: string, value: unknown, forbidden: readonly string[]): string[] {
  const all = typeof value === 'string' ? value : JSON.stringify(value)
  const out: string[] = []
  if (all.includes('\u2014')) out.push(`${where}: an em dash.`)
  const course = COURSE_WORDING.exec(all)
  if (course) out.push(`${where}: wording that points at the course ("${course[0]}").`)
  const note = SOURCE_NOTE.exec(all)
  if (note) out.push(`${where}: a source note is left in the text ("${note[0]}").`)
  for (const word of forbidden) if (new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(word)}(?![\\p{L}\\p{N}])`, 'iu').test(all)) out.push(`${where}: a forbidden name ("${word}").`)
  return out
}

/** `bi-ch2-grain` or `bi-grain` → "Grain". */
export const titleOfId = (id: string) => id.replace(/^bi-/, '').replace(/^(ch)?\d-/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
