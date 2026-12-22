// The Code tab of the Data Mining course page: chapter files written in the AG-12 JSON shape (src/data/dmCode/*.json,
// one array of chapters per batch) read into the practice page's sections. Two files may hold parts of one chapter
// (batch 1 and batch 2 both add to `prep`): their blocks are joined in file order.
import type { PracticeBlock, PracticeLevel, PracticeSection, PracticeTaskCell } from '../data/practiceBook'
import type { ChoiceOption } from './examPrep'
import { hashString, mulberry32 } from './examBank'

/** The table every cell of the tab has ready, and the file it is read from (a public path: keep it stable). It is the Whole project's raw table (one file, made by scripts/dm-customers-raw.py): 2 duplicate rows, "?" and gaps, as the prep cells need. */
export const DM_TABLE = 'customers'
export const DM_TABLE_URL = 'datasets/dm/project/customers_raw.csv'
/** its columns, shown under the tab (tests/dmCode.test.ts holds them to the file) */
export const DM_COLUMNS = ['Channel', 'Region', 'Fresh', 'Milk', 'Grocery', 'Frozen', 'Detergents_Paper', 'Delicassen']
export const DM_CODE_LABEL = 'Hands-on: how it is done in Python (not asked on the exam)'

interface RawChoice {
  text?: unknown
  code?: unknown
  right?: unknown
  why?: unknown
}
type Raw = Record<string, unknown>

export interface DmCodeFile {
  name: string
  chapters: unknown
}

export interface DmCodeBook {
  /** one section per chapter that has at least one task, in `order`; `n` is the chapter's place in `order`, from 1 */
  sections: PracticeSection[]
  /** what is wrong with the files, one line each; a block with an error is left out */
  errors: string[]
}

const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const LEVELS: PracticeLevel[] = ['basic', 'core', 'exam']

/** A choice option as the practice page shows it: the code where there is one (its description would give the answer away, so it joins the reason). */
function choiceOption(o: RawChoice): ChoiceOption {
  const text = String(o.text ?? '')
  const why = String(o.why ?? '')
  return str(o.code) ? { text: o.code, code: true, right: o.right === true, why: text ? `${text.replace(/\.$/, '')}. ${why}` : why } : { text, right: o.right === true, why }
}

/** The files write the right option first: shown in an order seeded by the task id, the same on every visit. No text may name an option by letter or place. */
function shuffledOptions(list: ChoiceOption[], id: string): ChoiceOption[] {
  const rnd = mulberry32(hashString(id))
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function block(raw: Raw, at: string, ids: Set<string>, errors: string[]): PracticeBlock | null {
  const bad = (what: string) => (errors.push(`${at}: ${what}`), null)
  if (raw.kind === 'note') {
    if (!str(raw.text)) return bad('a note needs `text`')
    return { kind: 'note', text: raw.text, ...(str(raw.topic) ? { topic: raw.topic } : {}), ...(str(raw.trap) ? { trap: raw.trap } : {}) }
  }
  if (raw.kind !== 'example' && raw.kind !== 'task') return bad(`unknown kind ${JSON.stringify(raw.kind)}`)
  const { id } = raw
  if (!str(id) || !/^[a-z0-9-]{1,60}$/.test(id)) return bad('`id` must be lower-case letters, digits and hyphens')
  at = id
  if (ids.has(id)) return bad('the id is used twice')
  ids.add(id)
  if (!str(raw.title)) return bad('`title` is missing')
  if (raw.kind === 'example') {
    if (!str(raw.code)) return bad('an example needs `code`')
    const notes = raw.notes
    if (notes !== undefined && (!Array.isArray(notes) || notes.length !== raw.code.split('\n').length || !notes.every((n) => n === null || str(n)) || !notes.some(str))) return bad('`notes` must have one entry (text or null) per line of `code`, and at least one text')
    return { kind: 'example', id, title: raw.title, ...(str(raw.topic) ? { topic: raw.topic } : {}), code: raw.code, ...(Array.isArray(notes) ? { notes: notes as (string | null)[] } : {}), ...(str(raw.sees) ? { sees: raw.sees } : {}) }
  }
  if (!str(raw.question)) return bad('`question` is missing')
  if (!LEVELS.includes(raw.level as PracticeLevel)) return bad('`level` must be basic, core or exam')
  if (typeof raw.ordered !== 'boolean') return bad('`ordered` must be true or false')
  const hints = raw.hints
  if (!Array.isArray(hints) || !hints.every(str) || hints.length === 0) return bad('`hints` must be a list of sentences')
  const task: PracticeTaskCell = {
    kind: 'task',
    id,
    title: raw.title,
    ...(str(raw.topic) ? { topic: raw.topic } : {}),
    level: raw.level as PracticeLevel,
    question: raw.question,
    ordered: raw.ordered,
    hints: hints as string[],
    solution: typeof raw.solution === 'string' ? raw.solution : '',
    ...(str(raw.trap) ? { trap: raw.trap } : {}),
    ...(str(raw.why) ? { why: raw.why } : {}),
  }
  if (task.trap && task.trap.length > 40) return bad('`trap` is over 40 characters')
  if (raw.choice !== undefined) {
    const list = raw.choice
    if (!Array.isArray(list) || list.length < 2) return bad('`choice` needs at least two options')
    const options = (list as RawChoice[]).map(choiceOption)
    if (options.filter((o) => o.right).length !== 1) return bad('`choice` needs exactly one right option')
    if (options.some((o) => !str(o.text) || !str(o.why))) return bad('every option needs `text` and `why`')
    if (str(raw.start)) return bad('a task cannot have both `choice` and `start`')
    return { ...task, solution: '', choice: shuffledOptions(options, id) }
  }
  if (!str(task.solution)) return bad('`solution` is missing')
  if (str(raw.start)) {
    if (raw.start.trim() === task.solution.trim()) return bad('`start` is the same as `solution`')
    task.start = raw.start
  }
  return task
}

export function readCodeBook(files: readonly DmCodeFile[], order: readonly string[]): DmCodeBook {
  const errors: string[] = []
  const ids = new Set<string>()
  const chapters = new Map<string, { title: string; blocks: PracticeBlock[] }>()
  for (const f of files) {
    if (!Array.isArray(f.chapters)) {
      errors.push(`${f.name}: the file must hold a list of chapters`)
      continue
    }
    for (const c of f.chapters as Raw[]) {
      const id = c?.chapter
      if (!str(id) || !order.includes(id)) {
        errors.push(`${f.name}: unknown chapter ${JSON.stringify(id)} (one of ${order.join(', ')})`)
        continue
      }
      if (!str(c.title) || !Array.isArray(c.blocks)) {
        errors.push(`${f.name}: chapter ${id} needs \`title\` and \`blocks\``)
        continue
      }
      const chapter = chapters.get(id) ?? { title: c.title, blocks: [] }
      chapters.set(id, chapter)
      ;(c.blocks as Raw[]).forEach((raw, i) => {
        const b = block(raw ?? {}, `${f.name}: ${id} block ${i + 1}`, ids, errors)
        if (b) chapter.blocks.push(b)
      })
    }
  }
  const sections = order.flatMap((id, i) => {
    const c = chapters.get(id)
    return c && c.blocks.some((b) => b.kind === 'task') ? [{ id: `code-${id}`, n: i + 1, title: c.title, blocks: c.blocks }] : []
  })
  return { sections, errors }
}

/** The chapter a section of the Code tab belongs to. */
export const chapterOfSection = (sectionId: string) => sectionId.replace(/^code-/, '')

/** Whether a cell reads the table: only then is the file fetched. */
export const readsName = (code: string, name: string) => new RegExp(`\\b${name}\\b`).test(code)
export const readsTable = (code: string) => readsName(code, DM_TABLE)
