// "Exam sprint", for every course that has one: the facts file, the queue and what is remembered. Data Mining
// (`#course=dm&sprint=1`, src/data/dmSprint.json) and Data Governance (`#course=dg&theory=sprint`, src/data/dgShort/sprint.json).
// Pure TypeScript; tests/dmSprint.test.ts and tests/dg.test.ts. The screen: src/ui/ExamSprint.tsx.

export interface SprintFact {
  id: string
  tier: 1 | 2 | 3
  /** a study card id (DM) or a bank topic id (DG) */
  topic: string
  /** the chapter the fact is from, where the course says it (DG: the session) */
  session?: number
  title: string
  fact?: string
  /** a small table; a row of one cell is a group heading, as in a study card */
  rows?: string[][]
  mixUp?: string
  check: string
  answer: string
}

export const SPRINT_LENGTHS = [
  { minutes: 30, tier: 1 },
  { minutes: 45, tier: 2 },
  { minutes: 60, tier: 3 },
] as const
export type SprintMinutes = (typeof SPRINT_LENGTHS)[number]['minutes']
export const isSprintMinutes = (v: unknown): v is SprintMinutes => SPRINT_LENGTHS.some((l) => l.minutes === v)

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

function rowsOf(v: unknown): string[][] | undefined {
  if (!Array.isArray(v)) return undefined
  const rows = v.map((r) => (Array.isArray(r) ? r : r && typeof r === 'object' ? Object.values(r) : [r]).map(str)).filter((r) => r.some(Boolean))
  return rows.length ? rows : undefined
}

/**
 * The facts of the file in the order they are read: by tier, the file's order inside a tier. Only the fields named here are
 * taken, so an editor's note (`evidence`) never reaches the page. An entry without what a screen needs, or with an id already
 * seen, is left out and named in `problems`. `answerOnly`: a course whose card is the question and the answer alone (BI).
 */
export function parseSprint(raw: unknown, { answerOnly = false } = {}): { facts: SprintFact[]; problems: string[] } {
  const list = (raw as { facts?: unknown } | null | undefined)?.facts
  if (!Array.isArray(list)) return { facts: [], problems: ['no "facts" list'] }
  const facts: SprintFact[] = []
  const problems: string[] = []
  const seen = new Set<string>()
  list.forEach((x: unknown, i) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const id = str(o.id)
    const tier = o.tier
    const fact = str(o.fact)
    const rows = rowsOf(o.rows)
    const missing = [!id && 'id', !(tier === 1 || tier === 2 || tier === 3) && 'tier', !str(o.topic) && 'topic', !str(o.title) && 'title', !str(o.check) && 'check', !str(o.answer) && 'answer', !answerOnly && !fact && !rows && 'fact or rows'].filter(Boolean)
    if (missing.length) return void problems.push(`${id || `entry ${i + 1}`}: ${missing.join(', ')}`)
    if (seen.has(id)) return void problems.push(`${id}: id used twice`)
    seen.add(id)
    const mixUp = str(o.mixUp)
    facts.push({ id, tier: tier as 1 | 2 | 3, topic: str(o.topic), ...(Number.isInteger(o.session) ? { session: o.session as number } : {}), title: str(o.title), ...(fact ? { fact } : {}), ...(rows ? { rows } : {}), ...(mixUp ? { mixUp } : {}), check: str(o.check), answer: str(o.answer) })
  })
  return { facts: facts.sort((a, b) => a.tier - b.tier), problems }
}

export function factsFor(facts: readonly SprintFact[], minutes: SprintMinutes): SprintFact[] {
  const tier = SPRINT_LENGTHS.find((l) => l.minutes === minutes)!.tier
  return facts.filter((f) => f.tier <= tier)
}

/** What is remembered. The marks are per fact, so they hold across the three lengths and across a changed facts file. */
export interface SprintState {
  /** the length on screen; null: the start screen */
  minutes: SprintMinutes | null
  known: string[]
  /** ids ever sent to the end with "Repeat", the latest one last */
  repeated: string[]
  /** time spent on the questions */
  seconds: number
}

export const freshSprint = (): SprintState => ({ minutes: null, known: [], repeated: [], seconds: 0 })

/** Still to answer: the ones not seen yet in reading order, then the repeated ones, the longest waiting first. */
export function sprintQueue(state: SprintState, facts: readonly { id: string }[]): string[] {
  const known = new Set(state.known)
  const open = facts.map((f) => f.id).filter((id) => !known.has(id))
  const again = new Set(state.repeated)
  return [...open.filter((id) => !again.has(id)), ...state.repeated.filter((id) => open.includes(id))]
}

export function markFact(state: SprintState, id: string, knew: boolean): SprintState {
  if (state.known.includes(id)) return state
  if (knew) return { ...state, known: [...state.known, id] }
  return { ...state, repeated: [...state.repeated.filter((x) => x !== id), id] }
}

export function sprintSummary(state: SprintState, facts: readonly { id: string }[]) {
  const known = new Set(state.known)
  const again = new Set(state.repeated)
  return {
    total: facts.length,
    known: facts.filter((f) => known.has(f.id)).length,
    atOnce: facts.filter((f) => known.has(f.id) && !again.has(f.id)).length,
    repeated: facts.filter((f) => again.has(f.id)).map((f) => f.id),
  }
}

/** "Repeat these": the facts of this length that needed a repeat are asked once more. */
export function repeatThese(state: SprintState, facts: readonly { id: string }[]): SprintState {
  const ids = new Set(sprintSummary(state, facts).repeated)
  return { ...state, known: state.known.filter((id) => !ids.has(id)) }
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0')
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`
}

/** Each course keeps its own marks. */
export const sprintKey = (course: string) => `stratalab.${course}-sprint.v1`

type Reader = Pick<Storage, 'getItem'>
type Writer = Pick<Storage, 'setItem'>

export function readSprint(storage: Reader | null, key: string): SprintState {
  try {
    const v = JSON.parse(storage?.getItem(key) ?? 'null') as Partial<SprintState> | null
    const ids = (a: unknown) => (Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string'))] : [])
    return {
      minutes: isSprintMinutes(v?.minutes) ? v.minutes : null,
      known: ids(v?.known),
      repeated: ids(v?.repeated),
      seconds: typeof v?.seconds === 'number' && v.seconds > 0 ? Math.floor(v.seconds) : 0,
    }
  } catch {
    return freshSprint()
  }
}

/** False when the storage refused: the sprint then lives until the page closes. */
export function writeSprint(storage: Writer | null, key: string, state: SprintState): boolean {
  try {
    if (!storage) return false
    storage.setItem(key, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
