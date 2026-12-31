// "Build the pipeline" of the Business Intelligence course (`#course=bi&build=1`, src/ui/BiPipeline.tsx): the learner draws
// "On success" arrows between activities, runs the pipeline and reads where it breaks. Levels and rules are data here; the
// screen only draws them. Names, order and reasons follow chapters 5 to 7 of the theory (src/data/biShort/theory.json).

export type BlockId = 'clearStg' | 'copy' | 'check' | 'clearDw' | 'dStation' | 'dBike' | 'dCustomer' | 'dDate' | 'wait' | 'fact'
export type Arrow = [from: BlockId, to: BlockId]
/** what a mistake is about: the first step of the help says it */
export type Kind = 'clear' | 'source' | 'gate' | 'keys'

export const BLOCKS: Record<BlockId, { type: string; name: string }> = {
  clearStg: { type: 'Script', name: 'Empty the staging tables' },
  copy: { type: 'Copy data', name: 'Load the CSV files into staging' },
  check: { type: 'Script', name: 'Quality checks on staging' },
  clearDw: { type: 'Script', name: 'Empty the warehouse tables' },
  dStation: { type: 'Copy data', name: 'Load dim_station with new keys' },
  dBike: { type: 'Dataflow Gen2', name: 'Load dim_bike with new keys' },
  dCustomer: { type: 'Dataflow Gen2', name: 'Load dim_customer with new keys' },
  dDate: { type: 'Copy data', name: 'Load dim_date' },
  wait: { type: 'Wait', name: 'Wait for the dimensions' },
  fact: { type: 'Dataflow Gen2', name: 'Load fact_rentals, look up keys' },
}

interface Need {
  before: BlockId
  kind: Kind
  /** no arrows lead from `before` to the block */
  missing: string
  /** they lead the other way */
  reversed: string
}

export interface Question {
  text: string
  options: { text: string; right: boolean; why: string }[]
}

export interface Level {
  n: number
  title: string
  goal: string
  /** as they stand on the screen: never the order of a solution */
  blocks: BlockId[]
  /** what must be upstream of a block; the order of the keys is the order in which problems of one moment are told */
  needs: Partial<Record<BlockId, Need[]>>
  /** "Show one right order" */
  solution: Arrow[]
  /** the level's rule, in one sentence */
  rule: string
  question: Question
  /** a quality check can fail: the screen offers today's files with a duplicate */
  gate?: true
}

const need = (before: BlockId, kind: Kind, missing: string, reversed: string): Need => ({ before, kind, missing, reversed })

const emptyStg = need(
  'clearStg', 'clear',
  'Staging was not emptied before this load. It still holds yesterday’s files, so today’s rows land on top and every old rental is loaded twice.',
  'Staging is emptied after the load: the rows just loaded are deleted, and the warehouse gets nothing.',
)
const fromStg = (what: string) =>
  need(
    'copy', 'source',
    `${what} started before today’s files reached staging. It reads a table that is not filled yet, so it loads none of today’s rows.`,
    `${what} runs before the files are loaded into staging, so it loads none of today’s rows.`,
  )
const emptyDw = (table: string, twice: string) =>
  need(
    'clearDw', 'clear',
    `The warehouse was not emptied before ${table} was loaded. It still holds yesterday’s rows, so ${twice}.`,
    `The warehouse is emptied after ${table} is loaded: the new rows are deleted.`,
  )
const emptyDim = (table: string, one: string) => emptyDw(table, `every ${one} is there twice, with two surrogate keys, and each rental of that ${one} is counted twice`)
const emptyFact = emptyDw('fact_rentals', 'every rental of yesterday is loaded twice')

const keys = (dim: 'dStation' | 'dBike' | 'dCustomer' | 'dDate', table: string, missing: string) =>
  need(
    dim, 'keys',
    `The fact load did not wait for ${table}. ${missing}`,
    `${table} is loaded after the facts. When the facts look up their keys it is still empty, so ${missing.charAt(0).toLowerCase()}${missing.slice(1)}`,
  )
const stationKey = keys('dStation', 'dim_station', 'No station has a surrogate key yet, so a rental finds none: the key stays empty (NULL) and the load fails.')
const bikeKey = keys('dBike', 'dim_bike', 'No bike has a surrogate key yet, so a rental finds none: the key stays empty (NULL) and the load fails.')
const customerKey = keys('dCustomer', 'dim_customer', 'No customer has a surrogate key yet, so a rental finds none: the key stays empty (NULL) and the load fails.')
const dateKey = keys('dDate', 'dim_date', 'No date is there yet, so a rental finds no date key: the key stays empty (NULL) and the load fails.')

const checked = (what: string) =>
  need(
    'check', 'gate',
    `${what} did not wait for the quality checks. Bad rows can reach the warehouse before anyone has looked at them.`,
    `${what} runs before the quality checks, so a failed check can no longer stop it.`,
  )

export const LEVELS: Level[] = [
  {
    n: 1,
    title: 'Reload the warehouse',
    goal: 'Staging already holds today’s checked files. The data warehouse (DW) still holds yesterday’s rows. Reload it: two dimensions, then the rental facts.',
    blocks: ['fact', 'dStation', 'clearDw', 'dBike'],
    needs: {
      dStation: [emptyDim('dim_station', 'station')],
      dBike: [emptyDim('dim_bike', 'bike')],
      fact: [emptyFact, stationKey, bikeKey],
    },
    solution: [['clearDw', 'dStation'], ['clearDw', 'dBike'], ['dStation', 'fact'], ['dBike', 'fact']],
    rule: 'Empty first, load the dimensions next, and load the facts only when every dimension they look up is filled.',
    question: {
      text: 'A library reloads its warehouse every night. fact_loan points to dim_book and dim_member. Which order is right?',
      options: [
        { text: 'Load fact_loan first, so the loans are ready when the dimensions arrive.', right: false, why: 'The lookup finds no surrogate key for any book or member.' },
        { text: 'Start all three loads at the same time, because it is fastest.', right: false, why: 'The facts may look up a key before the dimension that holds it is filled.' },
        { text: 'Empty the tables, load dim_book and dim_member side by side, then fact_loan.', right: true, why: 'The two dimensions do not need each other. The facts need the keys of both.' },
        { text: 'Load the dimensions, then empty the tables, then load the facts.', right: false, why: 'Emptying deletes the dimension rows that were just loaded.' },
      ],
    },
  },
  {
    n: 2,
    title: 'From files to warehouse',
    goal: 'Last night’s files are still in staging, and yesterday’s rows are still in the warehouse. Load today’s files, then reload the warehouse with three dimensions.',
    blocks: ['dCustomer', 'clearStg', 'fact', 'dBike', 'copy', 'dStation', 'clearDw'],
    needs: {
      copy: [emptyStg],
      dStation: [fromStg('The station load'), emptyDim('dim_station', 'station')],
      dBike: [fromStg('The bike load'), emptyDim('dim_bike', 'bike')],
      dCustomer: [fromStg('The customer load'), emptyDim('dim_customer', 'customer')],
      fact: [fromStg('The fact load'), emptyFact, stationKey, bikeKey, customerKey],
    },
    solution: [
      ['clearStg', 'copy'], ['copy', 'clearDw'],
      ['clearDw', 'dStation'], ['clearDw', 'dBike'], ['clearDw', 'dCustomer'],
      ['dStation', 'fact'], ['dBike', 'fact'], ['dCustomer', 'fact'],
    ],
    rule: 'Empty a table before you fill it, and start a load only when the data it reads is already there.',
    question: {
      text: 'A food bank runs its night load again after a mistake. Now every delivery is in staging twice. What was missing from the pipeline?',
      options: [
        { text: 'A Wait block at the end.', right: false, why: 'Wait only holds back what comes after it. It removes no rows.' },
        { text: 'A primary key on the staging table.', right: false, why: 'Fabric Warehouse does not enforce primary keys, so the second copy would still go in.' },
        { text: 'Loading the facts before the dimensions.', right: false, why: 'That changes the order of the loads, not how many times the rows arrive.' },
        { text: 'A step that empties the staging tables before the files are loaded.', right: true, why: 'With emptying first, a second run gives the same rows as the first.' },
      ],
    },
  },
  {
    n: 3,
    title: 'The full night run',
    goal: 'Staging, then a quality gate, then the warehouse. If the checks fail, yesterday’s warehouse must stay as it was.',
    blocks: ['dDate', 'check', 'fact', 'clearStg', 'dBike', 'wait', 'copy', 'dCustomer', 'clearDw', 'dStation'],
    needs: {
      copy: [emptyStg],
      check: [
        need(
          'copy', 'gate',
          'The checks ran before today’s files were in staging. They looked at a table that was not filled and found nothing wrong. The bad rows arrive later, unchecked.',
          'The checks run before the files are loaded, so they check an unfilled table and always pass.',
        ),
      ],
      clearDw: [
        need(
          'check', 'gate',
          'The warehouse is emptied before the checks have passed. If a check then fails, the warehouse is left with no data.',
          'The warehouse is emptied before the checks run. A failed check would leave it empty.',
        ),
      ],
      dStation: [checked('The station load'), emptyDim('dim_station', 'station')],
      dBike: [checked('The bike load'), emptyDim('dim_bike', 'bike')],
      dCustomer: [checked('The customer load'), emptyDim('dim_customer', 'customer')],
      dDate: [checked('The date load'), emptyDw('dim_date', 'every date is there twice and each rental is counted twice')],
      fact: [checked('The fact load'), emptyFact, stationKey, bikeKey, customerKey, dateKey],
    },
    solution: [
      ['clearStg', 'copy'], ['copy', 'check'], ['check', 'clearDw'],
      ['clearDw', 'dStation'], ['clearDw', 'dBike'], ['clearDw', 'dCustomer'], ['clearDw', 'dDate'],
      ['dStation', 'wait'], ['dBike', 'wait'], ['dCustomer', 'wait'], ['dDate', 'wait'], ['wait', 'fact'],
    ],
    rule: 'Nothing that changes the warehouse may start until the checks on staging have passed.',
    gate: true,
    question: {
      text: 'Tonight a library’s member file lists one member twice. The pipeline has quality checks. What should happen?',
      options: [
        { text: 'The warehouse rejects the duplicate by itself.', right: false, why: 'Fabric Warehouse does not enforce primary keys. The duplicate would go in.' },
        { text: 'The check writes FAIL, the warehouse load does not start, and yesterday’s warehouse stays.', right: true, why: 'People still have correct data, a day old, while the file is fixed.' },
        { text: 'The pipeline empties the warehouse first and then runs the checks.', right: false, why: 'A failed check would leave the warehouse with no data.' },
        { text: 'Everything loads, and the duplicate is fixed later in the report.', right: false, why: 'Loans of that member would be counted twice until someone notices.' },
      ],
    },
  },
]

export const levelOf = (n: number | null | undefined): Level => LEVELS.find((l) => l.n === n) ?? LEVELS[0]

/** Every block with arrows leading to `id`, however long the way. */
export function upstream(arrows: Arrow[], id: BlockId): Set<BlockId> {
  const seen = new Set<BlockId>()
  const stack = [id]
  while (stack.length) {
    const t = stack.pop()!
    for (const [a, b] of arrows) {
      if (b === t && !seen.has(a)) {
        seen.add(a)
        stack.push(a)
      }
    }
  }
  return seen
}

export type Refusal = 'self' | 'twice' | 'loop'
export const REFUSALS: Record<Refusal, string> = {
  self: 'A block cannot wait for itself.',
  twice: 'That arrow is already there.',
  loop: 'That would close a loop: the blocks would wait for each other and none could start. A pipeline does not allow it.',
}

export function addArrow(arrows: Arrow[], from: BlockId, to: BlockId): { arrows: Arrow[]; refused?: Refusal } {
  if (from === to) return { arrows, refused: 'self' }
  if (arrows.some(([a, b]) => a === from && b === to)) return { arrows, refused: 'twice' }
  if (upstream(arrows, from).has(to)) return { arrows, refused: 'loop' }
  return { arrows: [...arrows, [from, to]] }
}

/** Saved or foreign arrows, kept only where the level has both blocks and the arrow could have been drawn. */
export function cleanArrows(level: Level, value: unknown): Arrow[] {
  if (!Array.isArray(value)) return []
  const has = (x: unknown): x is BlockId => level.blocks.includes(x as BlockId)
  return value.reduce<Arrow[]>((list, x) => (Array.isArray(x) && has(x[0]) && has(x[1]) ? addArrow(list, x[0], x[1]).arrows : list), [])
}

export interface Problem {
  block: BlockId
  before: BlockId
  kind: Kind
  reversed: boolean
  message: string
}

/** What is wrong with a block where it stands: the first of its needs that no arrows provide. */
function problemOf(level: Level, arrows: Arrow[], id: BlockId): Problem | null {
  const up = upstream(arrows, id)
  const miss = level.needs[id]?.find((n) => !up.has(n.before))
  if (!miss) return null
  const reversed = upstream(arrows, miss.before).has(id)
  return { block: id, before: miss.before, kind: miss.kind, reversed, message: reversed ? miss.reversed : miss.missing }
}

/** The blocks in the moments they start: a block starts one moment after the last block it waits for. */
export function moments(blocks: BlockId[], arrows: Arrow[]): BlockId[][] {
  const depth = new Map<BlockId, number>()
  const open = new Set<BlockId>()
  const at = (id: BlockId): number => {
    const known = depth.get(id)
    if (known !== undefined) return known
    // a loop cannot be drawn (addArrow); this only keeps a foreign one from recursing for ever
    if (open.has(id)) return 0
    open.add(id)
    const d = Math.max(0, ...arrows.filter((a) => a[1] === id).map((a) => at(a[0]) + 1))
    depth.set(id, d)
    return d
  }
  const out: BlockId[][] = []
  for (const id of blocks) (out[at(id)] ??= []).push(id)
  return out.filter(Boolean)
}

export type State = 'ok' | 'fail' | 'skip'
export interface Run {
  /** what each moment does to its blocks; the run ends with the moment of the first mistake */
  steps: Partial<Record<BlockId, State>>[]
  /** ok: all loaded · gated: the checks stopped a bad file, which is right · problem: the order is wrong */
  outcome: 'ok' | 'gated' | 'problem'
  problem: Problem | null
  /** no arrows at all: every block starts at once */
  unordered: boolean
}

export const GATE_MESSAGE =
  'The quality check failed: station ST-03 is twice in today’s station file, so quality_log holds a FAIL. Everything that waits for the check was skipped, and the warehouse still holds yesterday’s data.'

export function run(level: Level, arrows: Arrow[], badFile = false): Run {
  const state: Partial<Record<BlockId, State>> = {}
  const steps: Run['steps'] = []
  const order = Object.keys(level.needs)
  let problem: Problem | null = null
  for (const wave of moments(level.blocks, arrows)) {
    const step: Partial<Record<BlockId, State>> = {}
    const found: Problem[] = []
    for (const id of wave) {
      // On success: a block whose predecessor did not succeed is skipped; other branches go on
      if (arrows.some(([a, b]) => b === id && state[a] !== 'ok')) step[id] = 'skip'
      else {
        const p = problemOf(level, arrows, id)
        if (p) found.push(p)
        step[id] = p || (id === 'check' && badFile && level.gate) ? 'fail' : 'ok'
      }
      state[id] = step[id]
    }
    steps.push(step)
    if (found.length) {
      problem = found.sort((a, b) => order.indexOf(a.block) - order.indexOf(b.block))[0]
      break
    }
  }
  const gated = !problem && state.check === 'fail'
  return { steps, outcome: problem ? 'problem' : gated ? 'gated' : 'ok', problem, unordered: arrows.length === 0 }
}

export const KIND_HINTS: Record<Kind, string> = {
  clear: 'The mistake is about emptying tables: something is filled before it was emptied, or emptied after it was filled.',
  source: 'The mistake is about where data comes from: a block reads a table before the data is in it.',
  gate: 'The mistake is about the quality checks: something can happen without waiting for them.',
  keys: 'The mistake is about keys: the facts are loaded without waiting for a dimension they look up.',
}

/** The mistake the help talks about: the one a run with clean files would show. */
export const firstProblem = (level: Level, arrows: Arrow[]): Problem | null => run(level, arrows).problem

/** Remarks on a right pipeline: nothing here is wrong. */
export function remarks(level: Level, arrows: Arrow[]): string[] {
  const out: string[] = []
  const dims = level.blocks.filter((b) => b.startsWith('d'))
  if (dims.some((a) => dims.some((b) => upstream(arrows, a).has(b)))) {
    out.push('The dimensions do not need each other, so they could run side by side and save time.')
  }
  if (level.blocks.includes('wait') && !(arrows.some((a) => a[1] === 'wait') && arrows.some((a) => a[0] === 'wait'))) {
    out.push('The Wait block is not part of your chain. That is allowed: it is only a meeting point that keeps the arrows tidy.')
  }
  return out
}

// ---- progress --------------------------------------------------------------------------------------------------------

export const PIPELINE_KEY = 'stratalab.bi-pipeline.v1'

export interface PipelineProgress {
  solved: number[]
  arrows: Partial<Record<number, Arrow[]>>
  /** the lead-in was closed */
  intro: boolean
}

export const freshProgress = (): PipelineProgress => ({ solved: [], arrows: {}, intro: false })

export function parseProgress(raw: string | null): PipelineProgress {
  const out = freshProgress()
  if (!raw) return out
  try {
    const v = JSON.parse(raw) as Partial<PipelineProgress> | null
    if (!v || typeof v !== 'object') return out
    out.intro = v.intro === true
    out.solved = LEVELS.map((l) => l.n).filter((n) => Array.isArray(v.solved) && v.solved.includes(n))
    for (const l of LEVELS) {
      const a = cleanArrows(l, v.arrows?.[l.n])
      if (a.length) out.arrows[l.n] = a
    }
  } catch {
    /* a broken value is a fresh start */
  }
  return out
}
