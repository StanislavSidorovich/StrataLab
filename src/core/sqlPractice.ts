// The practice pages (`#practice=sql`, `#practice=python`, `#practice=powerbi`): their address, what the learner has done,
// and the notes on T-SQL that runs here but not on Fabric. Queries are translated to DuckDB, and DuckDB forgives
// things SQL Server refuses, or answers differently; a note says so instead of letting a habit form.

export interface PracticeProgress {
  /** tasks whose Check passed */
  solved: string[]
  /** sections the learner marked "I know this": their own word, never counted as solved */
  known: string[]
  /** tasks whose solution was shown: the task may be solved, but not without help */
  peeked: string[]
  /** task → hints shown */
  hints: Record<string, number>
  /** task → the query being written */
  drafts: Record<string, string>
  hideKnown: boolean
  /** task → when its Check last passed (ms). Saved before v0.41.0 without it: such a task counts as solved long ago. */
  solvedAt: Record<string, number>
  /** task → when its Check last failed, until it passes (ms) */
  failedAt: Record<string, number>
  /** section → the warm-up tasks picked for a day, so the cells stay put while they are solved */
  warm: Record<string, { day: string; ids: string[] }>
  /** sections whose warm-up the learner folded */
  warmFolded: string[]
}

export const emptyProgress = (): PracticeProgress => ({ solved: [], known: [], peeked: [], hints: {}, drafts: {}, hideKnown: false, solvedAt: {}, failedAt: {}, warm: {}, warmFolded: [] })

const numbers = (x: unknown): Record<string, number> =>
  x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number> : {}

/** Progress from localStorage: anything unreadable starts afresh, a missing part stays empty. */
export function readProgress(raw: string | null): PracticeProgress {
  const blank = emptyProgress()
  if (!raw) return blank
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object') return blank
    return {
      solved: Array.isArray(p.solved) ? p.solved : [],
      known: Array.isArray(p.known) ? p.known : [],
      peeked: Array.isArray(p.peeked) ? p.peeked.filter((x: unknown) => typeof x === 'string') : [],
      hints: p.hints && typeof p.hints === 'object' ? p.hints : {},
      drafts: p.drafts && typeof p.drafts === 'object' ? p.drafts : {},
      hideKnown: p.hideKnown === true,
      solvedAt: numbers(p.solvedAt),
      failedAt: numbers(p.failedAt),
      warm:
        p.warm && typeof p.warm === 'object'
          ? (Object.fromEntries(Object.entries(p.warm).filter(([, v]) => !!v && typeof (v as { day?: unknown }).day === 'string' && Array.isArray((v as { ids?: unknown }).ids))) as PracticeProgress['warm'])
          : {},
      warmFolded: Array.isArray(p.warmFolded) ? p.warmFolded.filter((x: unknown) => typeof x === 'string') : [],
    }
  } catch {
    return blank
  }
}

/** "Start over" for some topics: is there anything of the learner's to clear in them. */
export function hasWork(sections: readonly SectionTasks[], p: PracticeProgress): boolean {
  return sections.some((s) => p.known.includes(s.id) || s.taskIds.some((t) => p.drafts[t] !== undefined || p.solved.includes(t) || p.peeked.includes(t) || !!p.hints[t] || p.failedAt[t] !== undefined))
}

/** The progress with these topics as never visited: answers, hints, solved and known marks gone. How the page looks (hidden, folded) stays. */
export function startOver(p: PracticeProgress, sections: readonly SectionTasks[]): PracticeProgress {
  const topics = new Set(sections.map((s) => s.id))
  const tasks = new Set(sections.flatMap((s) => s.taskIds))
  const without = <T,>(o: Record<string, T>, gone: Set<string>) => Object.fromEntries(Object.entries(o).filter(([k]) => !gone.has(k)))
  return {
    ...p,
    solved: p.solved.filter((t) => !tasks.has(t)),
    known: p.known.filter((s) => !topics.has(s)),
    peeked: p.peeked.filter((t) => !tasks.has(t)),
    hints: without(p.hints, tasks),
    drafts: without(p.drafts, tasks),
    solvedAt: without(p.solvedAt, tasks),
    failedAt: without(p.failedAt, tasks),
    warm: without(p.warm, topics),
  }
}

export type BookKind = 'sql' | 'python' | 'exam'
/** The practice pages: the code books (SQL, Python, the exam prep page in T-SQL) and the Power BI page (src/ui/PowerBiPractice.tsx), which has no code cells. */
export type PracticeKind = BookKind | 'powerbi'

/** The address of the page: whether it is asked for, which one, and which section (`at=`: on a code book, the one topic shown). */
export function practiceFromHash(hash: string): { kind: PracticeKind; at: string | null } | null {
  const kind = /(?:^#|&)practice=(sql|python|exam|powerbi)(?:&|$)/i.exec(hash)?.[1].toLowerCase() as PracticeKind | undefined
  if (!kind) return null
  // `section=` is `at=` shown one task per screen (not `s=`: that is a share link)
  return { kind, at: /(?:^#|&)(?:at|section)=([a-z0-9-]+)/i.exec(hash)?.[1].toLowerCase() ?? null }
}

/** `&section=joins&t=3`: the third task of a section, one task per screen. `t` is null when missing or not a number. */
export function stepFromHash(hash: string): { s: string; t: number | null } | null {
  if (!practiceFromHash(hash)) return null
  const s = /(?:^#|&)section=([a-z0-9-]+)(?:&|$)/i.exec(hash)?.[1].toLowerCase()
  if (!s) return null
  const t = /(?:^#|&)t=(\d+)(?:&|$)/.exec(hash)?.[1]
  return { s, t: t ? Number(t) : null }
}

/** The task a practice address points at (`#practice=exam&task=<id>`); null without one, and outside a practice address (`#task=` alone is a demo-shop task). */
export function linkedTaskFromHash(hash: string): string | null {
  if (!practiceFromHash(hash)) return null
  return /(?:^#|&)task=([a-z0-9-]+)(?:&|$)/i.exec(hash)?.[1].toLowerCase() ?? null
}

/** Whether a cell still holds the query it started with: spacing, letter case and a closing `;` or `GO` do not count. */
export function sameQuery(a: string, b: string): boolean {
  const plain = (s: string) => s.replace(/\s+/g, ' ').replace(/(?:\s|;|\bgo\b)+$/i, '').trim().toLowerCase()
  return plain(a) === plain(b)
}

export function hashWithoutPractice(hash: string): string {
  // `task=` goes only with a practice address: alone it names a demo-shop task, and in a lesson address its own number.
  const own = practiceFromHash(hash) ? /^(practice|at|task|section|t|class|theory|tab)=/i : /^(practice|at)=/i
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !own.test(p))
  return rest.length ? '#' + rest.join('&') : ''
}

export function hashWithPractice(hash: string, at: string | null, kind: PracticeKind = 'sql'): string {
  const rest = hashWithoutPractice(hash).replace(/^#/, '')
  return `#practice=${kind}${at ? `&at=${at}` : ''}${rest ? `&${rest}` : ''}`
}

export interface SectionTasks {
  id: string
  taskIds: string[]
  /** a subsection: the id of the section it is a part of (src/data/examPrep/subsections.ts) */
  parent?: string
  /** the bonus block: left out of the page's counts, of Continue and of the sections done */
  bonus?: boolean
  /** "Go deeper" steps that moved into this topic: an old `deeper=` link opens it */
  stepIds?: string[]
}

/** What a code book shows: one topic (a section) or, with `topic` null, the whole page; `task` is the one to go to. */
export interface PracticeView {
  topic: string | null
  task: string | null
  /** the address asks for one task per screen (`&section=`) */
  step?: true
}

/** The view an address asks for. A task opens its own topic, whatever `at=` says; ids the page does not have are ignored, so a stale link shows all topics. */
export function practiceView(hash: string, sections: readonly SectionTasks[], whole: readonly SectionTasks[] = []): PracticeView {
  const task = linkedTaskFromHash(hash)
  const home = task ? sections.find((s) => s.taskIds.includes(task)) : undefined
  if (home) return { topic: home.id, task }
  const deeper = /(?:^#|&)deeper=([a-z0-9-]+)(?:&|$)/.exec(hash)?.[1]
  const moved = deeper ? sections.find((s) => s.stepIds?.includes(deeper)) : undefined
  if (moved) return { topic: moved.id, task: null }
  const step = stepFromHash(hash)
  const section = step && sections.find((s) => s.id === step.s)
  // a number past either end goes to the nearest task
  if (section && section.taskIds.length) return { topic: section.id, task: step.t === null ? null : section.taskIds[Math.min(Math.max(step.t, 1), section.taskIds.length) - 1], step: true }
  // An address from before a section was split into parts (`section=procedures&t=14`): `whole` lists the sections as they were, the
  // task keeps its place there and its link lands on the part that has it.
  const old = step && whole.find((s) => s.id === step.s)
  if (old && old.taskIds.length && step.t !== null) {
    const id = old.taskIds[Math.min(Math.max(step.t, 1), old.taskIds.length) - 1]
    const part = sections.find((s) => s.taskIds.includes(id))
    if (part) return { topic: part.id, task: id, step: true }
  }
  const at = practiceFromHash(hash)?.at
  const exact = sections.find((s) => s.id === at)
  if (exact) return { topic: exact.id, task: null }
  // the section itself, or a part of it the page does not have (`procedures`, `procedures-9`, `procedures-gone`): its first part, or the n-th when a number says so
  const asked = step?.s ?? at
  const parent = asked ? [...new Set(sections.flatMap((s) => (s.parent ? [s.parent] : [])))].filter((p) => asked === p || asked.startsWith(`${p}-`)).sort((a, b) => b.length - a.length)[0] : undefined
  if (parent) {
    const parts = sections.filter((s) => s.parent === parent)
    const n = /^-(\d{1,2})$/.exec(asked!.slice(parent.length))?.[1]
    const part = (n && parts[Number(n) - 1]) || parts[0]
    return { topic: part.id, task: null, ...(step ? { step: true as const } : {}) }
  }
  return { topic: null, task: null }
}

/** The address of a view; what else the hash carries stays. */
export function hashWithView(hash: string, view: PracticeView, kind: PracticeKind): string {
  const [first, ...rest] = hashWithPractice(hash, view.topic, kind).split('&')
  if (!view.task) return [first, ...rest].join('&')
  const at = view.topic ? rest.splice(0, 1) : []
  return [first, ...at, `task=${view.task}`, ...rest].join('&')
}

/** The address of one task per screen: the section and the task's number in it, from 1. */
export function hashWithStep(hash: string, topic: string, n: number, kind: PracticeKind): string {
  const rest = hashWithoutPractice(hash).replace(/^#/, '')
  return `#practice=${kind}&section=${topic}&t=${n}${rest ? `&${rest}` : ''}`
}

/** The topics before and after one, in page order; null at either end, and for a topic that is not listed. */
export function topicNeighbours(ids: readonly string[], topic: string): { prev: string | null; next: string | null } {
  const i = ids.indexOf(topic)
  return { prev: i > 0 ? ids[i - 1] : null, next: i >= 0 ? (ids[i + 1] ?? null) : null }
}

/** Where Continue goes: the first task not solved, outside the sections marked as known. */
export function nextTask(sections: readonly SectionTasks[], p: PracticeProgress): string | null {
  for (const s of sections) {
    if (s.bonus || p.known.includes(s.id)) continue
    const id = s.taskIds.find((t) => !p.solved.includes(t))
    if (id) return id
  }
  return null
}

/** Solved, known (unsolved tasks of known sections) and left: they add up to all the tasks. */
export function practiceCounts(sections: readonly SectionTasks[], p: PracticeProgress) {
  let solved = 0
  let known = 0
  let left = 0
  for (const s of sections) {
    if (s.bonus) continue
    for (const t of s.taskIds) {
      if (p.solved.includes(t)) solved++
      else if (p.known.includes(s.id)) known++
      else left++
    }
  }
  return { solved, known, left }
}

/** Share of the practice's sections done at which Lab offers to count it in Quaera. One place to change it. */
export const PRACTICE_DONE_SHARE = 0.7

/** A task solved with no hint shown and no solution shown. The progress ticks stay as they are; only the return to Quaera asks for this. */
export const solvedClean = (p: PracticeProgress, task: string) => p.solved.includes(task) && !(p.hints[task] > 0) && !p.peeked.includes(task)

/**
 * Sections done, for the offer to count the practice in Quaera ("without hints"): every task solved clean, or the
 * section marked as known after its last task (the "Test me" one) was solved clean. A section marked "I know this"
 * with nothing solved is the learner's own word and does not count. Sections with no tasks are left out.
 */
export function practiceSections(sections: readonly SectionTasks[], p: PracticeProgress): { done: number; total: number; share: number; reached: boolean } {
  const counted = sections.filter((s) => !s.bonus && s.taskIds.length > 0)
  const done = counted.filter((s) => s.taskIds.every((t) => solvedClean(p, t)) || (p.known.includes(s.id) && solvedClean(p, s.taskIds[s.taskIds.length - 1]))).length
  const share = counted.length ? done / counted.length : 0
  return { done, total: counted.length, share, reached: counted.length > 0 && share >= PRACTICE_DONE_SHARE }
}

/** quaera.app counts these practices when it opens the address (src/labDone.ts there). */
export const PRACTICE_RETURN_URL = {
  sql: 'https://quaera.app/#lab-done=practice:sql',
  python: 'https://quaera.app/#lab-done=practice:python',
} as const

/** Where a practice is counted in Quaera, if it is (the exam prep page is not). */
export const practiceReturnUrl = (kind: BookKind): string | null => (kind === 'sql' || kind === 'python' ? PRACTICE_RETURN_URL[kind] : null)

/**
 * Solving the last task of a section ("Test me") offers to mark the rest as known, unless the
 * section has nothing left to skip or is marked already.
 */
export function offersKnown(section: SectionTasks, justSolved: string, p: PracticeProgress): boolean {
  if (p.known.includes(section.id) || section.taskIds[section.taskIds.length - 1] !== justSolved) return false
  return section.taskIds.some((t) => t !== justSolved && !p.solved.includes(t))
}

/** DuckDB can report an error as JSON: the sentence in it, or the text as it came. */
export function readableError(raw: string): string {
  if (!raw.trimStart().startsWith('{')) return raw
  try {
    const message = JSON.parse(raw).exception_message
    return typeof message === 'string' ? message : raw
  } catch {
    return raw
  }
}

export interface FabricNote {
  id: string
  text: string
}

/** Text without comments and string literals: their words are not SQL. */
function codeOnly(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
}

/** Each pair of brackets' own text, with what is nested inside taken out: one query level at a time. */
function levels(code: string): string[] {
  const out: string[] = []
  const stack: string[] = ['']
  for (const c of code) {
    if (c === '(') {
      stack[stack.length - 1] += '()'
      stack.push('')
    } else if (c === ')') {
      if (stack.length > 1) out.push(stack.pop()!)
    } else stack[stack.length - 1] += c
  }
  return [...out, ...stack]
}

const CLAUSE_END = /\b(?:having|order\s+by|union|except|intersect)\b/i

/** Aliases of computed values at one query level: `YEAR() AS y`, `p.brand AS b`, not `brand AS brand`. */
function computedAliases(level: string): Set<string> {
  const names = new Set<string>()
  for (const m of level.matchAll(/([^\s,]+)\s+as\s+([a-z_]\w*)/gi)) {
    const source = m[1].split('.').pop()!.toLowerCase()
    if (source !== m[2].toLowerCase()) names.add(m[2].toLowerCase())
  }
  return names
}

/** A GROUP BY or HAVING at this level that names one of the level's computed aliases. */
function aliasIn(level: string, clause: 'group by' | 'having'): string | null {
  const start = new RegExp(`\\b${clause.replace(' ', '\\s+')}\\b`, 'i').exec(level)
  if (!start) return null
  let body = level.slice(start.index + start[0].length)
  const end = (clause === 'having' ? /\b(?:order\s+by|union|except|intersect)\b/i : CLAUSE_END).exec(body)
  if (end) body = body.slice(0, end.index)
  const aliases = computedAliases(level)
  return body.match(/(?<![\w.])[a-z_]\w*(?![\w(.])/gi)?.find((w) => aliases.has(w.toLowerCase())) ?? null
}

const SYNTAX: { id: string; re: RegExp; text: string }[] = [
  { id: 'limit', re: /\blimit\s+\d/i, text: 'LIMIT is not T-SQL: write SELECT TOP (n) on Fabric.' },
  { id: 'cast-colons', re: /::/, text: 'x::type is not T-SQL: write CAST(x AS type).' },
  { id: 'filter', re: /\bfilter\s*\(\s*where\b/i, text: 'FILTER (WHERE …) is not T-SQL: use SUM(CASE WHEN … THEN x END).' },
  { id: 'qualify', re: /\bqualify\b/i, text: 'QUALIFY is not T-SQL: put the window function in a CTE and filter outside it.' },
  { id: 'group-by-number', re: /\bgroup\s+by\s+(?:(?:(?!\border\b|\bhaving\b)[^,;()])+,\s*)*\d+\s*(?=,|\)|;|$|\b(?:order|having|union|except|intersect)\b)/i, text: 'Runs here, but SQL Server rejects GROUP BY 1: name the column.' },
  { id: 'group-by-all', re: /\bgroup\s+by\s+all\b/i, text: 'GROUP BY ALL is not T-SQL: name the columns.' },
  { id: 'using', re: /\bjoin\s+[\w.]+(?:\s+(?:as\s+)?\w+)?\s+using\s*\(/i, text: 'JOIN … USING is not T-SQL: write ON a.x = b.x.' },
  { id: 'ilike', re: /\bilike\b/i, text: 'ILIKE is not T-SQL: compare with LOWER(x) LIKE ….' },
  { id: 'pipes', re: /\|\|/, text: '|| is not T-SQL: use CONCAT(a, b) or a + b.' },
  { id: 'date-trunc', re: /\bdate_trunc\s*\(/i, text: "date_trunc is not T-SQL: write DATETRUNC(month, d)." },
  { id: 'strftime', re: /\bstrftime\s*\(/i, text: "strftime is not T-SQL: write FORMAT(d, 'yyyy-MM')." },
]

// COUNT(...) / n, or two whole numbers, unless a decimal factor came first (1.0 * COUNT(*) / n).
const INT_DIVISION = /(?<!\.\d*\s*\*\s*)\bcount\s*\(\)\s*\/|(?<![\d.])\d+\s*\/\s*\d+(?![\d.])/i

/** What in this query works here but fails or answers differently on Fabric. */
export function fabricNotes(sql: string): FabricNote[] {
  const code = codeOnly(sql)
  const notes: FabricNote[] = SYNTAX.filter((r) => r.re.test(code)).map(({ id, text }) => ({ id, text }))
  const each = levels(code)
  const flat = each.join(' ')
  const grouped = each.map((l) => aliasIn(l, 'group by')).find(Boolean)
  if (grouped) notes.push({ id: 'group-by-alias', text: `GROUP BY ${grouped} uses a name given in SELECT. It runs here; on Fabric repeat the expression.` })
  const having = each.map((l) => aliasIn(l, 'having')).find(Boolean)
  if (having) notes.push({ id: 'having-alias', text: `HAVING ${having} uses a name given in SELECT. It runs here; on Fabric repeat the expression.` })
  if (INT_DIVISION.test(flat)) notes.push({ id: 'int-division', text: 'Whole numbers divide with a fraction here, but on Fabric 7 / 2 is 3. Write 1.0 * a / b, or CAST one side.' })
  return notes
}
