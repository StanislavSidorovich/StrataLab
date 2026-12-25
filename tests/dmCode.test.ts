// The Code tab of the Data Mining course page: the reader of the chapter files, then every example, solution,
// starting code and option of the files in src/data/dmCode run in real pandas / scikit-learn (Pyodide, as the
// page's worker). `DMCODE_FILE=<batch.json>` checks a batch that is not in the folder yet, together with what is
// (scripts/dm-code.mjs). The run is skipped without public/pyodide (`npm run python-packages`).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Table } from 'apache-arrow'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { compareResults } from '../src/core/check'
import { DM_COLUMNS, DM_TABLE, DM_TABLE_URL, readCodeBook, type DmCodeFile } from '../src/core/dmCode'
import { PROJECT_RAW, PROJECT_TABLES } from '../src/core/dmProject'
import { resultRows } from '../src/db/export'
import { arrowFromFrame } from '../src/python/columns'
import type { CellResult } from '../src/python/pythonWorker'
import bank from '../src/data/examBanks/dm.bank.json'
import { examplesOf, tasksOf } from '../src/data/practiceBook'

const DIR = 'src/data/dmCode'
const order = [...new Set(bank.topics.map((t) => t.part))]
const extra = process.env.DMCODE_FILE
const read = (path: string, name = basename(path)): DmCodeFile => ({ name, chapters: JSON.parse(readFileSync(path, 'utf8')) })
// a batch being checked replaces the file of its name
const own = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== (extra && basename(extra)))
const files = [...own.map((f) => read(join(DIR, f))), ...(extra ? [read(extra)] : [])]
const tableFile = join('public', DM_TABLE_URL)

describe('DM Code tab: reading the files', () => {
  const note = { kind: 'note', text: 'A sentence.' }
  const task = { kind: 'task', id: 'a-1', title: 'T', level: 'basic', question: 'Q', ordered: false, hints: ['h'], solution: '1' }
  const one = (blocks: unknown[], chapter = 'vis') => readCodeBook([{ name: 'x.json', chapters: [{ chapter, title: 'C', blocks }] }], order)

  it('names the columns of the table', () => {
    expect(readFileSync(tableFile, 'utf8').split(/\r?\n/)[0].split(',')).toEqual(DM_COLUMNS)
  })
  it('reads the Whole project\'s raw table: one file, one name', () => {
    expect(DM_TABLE).toBe(PROJECT_RAW)
    expect(DM_TABLE_URL).toBe(PROJECT_TABLES.find((t) => t.name === PROJECT_RAW)!.path)
  })
  it('has no errors in the files of the folder', () => {
    expect(readCodeBook(files, order).errors).toEqual([])
  })
  it('joins the parts of one chapter from two files, in the chapter order of the course', () => {
    const book = readCodeBook(
      [
        { name: 'a.json', chapters: [{ chapter: 'prep', title: 'Preprocessing', blocks: [note, task] }] },
        { name: 'b.json', chapters: [{ chapter: 'vis', title: 'Vis', blocks: [{ ...task, id: 'v-1' }] }, { chapter: 'prep', title: 'ignored', blocks: [{ ...task, id: 'a-2' }] }] },
      ],
      order,
    )
    expect(book.errors).toEqual([])
    expect(book.sections.map((s) => [s.id, s.title, s.n, tasksOf(s).length])).toEqual([['code-vis', 'Vis', order.indexOf('vis') + 1, 1], ['code-prep', 'Preprocessing', order.indexOf('prep') + 1, 2]])
  })
  it('gives no section to a chapter without tasks', () => {
    expect(one([note]).sections).toEqual([])
  })
  it('shows a choice option by its code, with its description in the reason', () => {
    const choice = [{ text: 'Keep the gaps', code: 'x.value_counts(dropna=False)', right: true, why: 'Counts NaN.' }, { text: 'No', right: false, why: 'No.' }]
    const t = tasksOf(one([{ ...task, solution: '', choice }]).sections[0])[0]
    expect(t.choice!.find((o) => o.right)).toEqual({ text: 'x.value_counts(dropna=False)', code: true, right: true, why: 'Keep the gaps. Counts NaN.' })
  })
  it('says what is wrong and leaves the block out', () => {
    for (const [blocks, what] of [
      [[task, task], /used twice/],
      [[{ ...task, level: 'hard' }], /level/],
      [[{ ...task, solution: '' }], /solution/],
      [[{ ...task, start: '1' }], /same as/],
      [[{ kind: 'video' }], /unknown kind/],
      [[{ ...task, solution: '', choice: [{ text: 'a', right: true, why: 'w' }, { text: 'b', right: true, why: 'w' }] }], /exactly one/],
    ] as const)
      expect(one([...blocks]).errors.join('\n')).toMatch(what)
    expect(one([task], 'nowhere').errors[0]).toMatch(/unknown chapter/)
  })
})

const sections = readCodeBook(files, order).sections
const HAS = existsSync('public/pyodide') && readdirSync('public/pyodide').some((f) => f.startsWith('scikit_learn-'))

describe.skipIf(!HAS)('DM Code tab: every cell runs', () => {
  let py: PyodideInterface
  let count = 0

  async function cell(code: string, given: Record<string, unknown> = {}) {
    const imports = (py.globals.get('imports')(code).toJs() as string[]).flatMap((m) => ({ sklearn: ['scikit-learn'], scipy: ['scipy'], seaborn: [], matplotlib: ['matplotlib'] })[m] ?? [])
    if (imports.length) await py.loadPackage(imports, { messageCallback: () => {} })
    py.globals.set('_code', code)
    py.globals.set('_given', py.toPy(given))
    py.globals.set('_count', ++count)
    const proxy = await py.runPythonAsync('await run_cell(_code, 1, _count, _given, [], None, True)')
    const result = proxy.toJs({ dict_converter: Object.fromEntries, create_pyproxies: false }) as CellResult
    proxy.destroy()
    const failed = result.outputs.find((o) => o.output_type === 'error')
    const table: Table | null = result.answer ? arrowFromFrame(result.answer) : null
    return { error: failed && failed.output_type === 'error' ? `${failed.ename}: ${failed.evalue}` : null, rows: table ? resultRows(table) : null }
  }

  beforeAll(async () => {
    py = await loadPyodide({ packageBaseUrl: resolve('public/pyodide') + '/' })
    await py.loadPackage(['pandas', 'matplotlib'], { messageCallback: () => {} })
    const seaborn = readdirSync('public/pyodide').find((f) => f.startsWith('seaborn-'))
    if (seaborn) await py.loadPackage(resolve('public/pyodide', seaborn).replace(/\\/g, '/'), { messageCallback: () => {} })
    py.FS.writeFile('/home/pyodide/lab_backend.py', readFileSync('src/python/lab_backend.py', 'utf8'))
    py.FS.writeFile('/home/pyodide/minisom.py', readFileSync('src/python/vendor/minisom.py', 'utf8'))
    py.runPython(readFileSync('src/python/lab.py', 'utf8'))
    await cell('1', tableFile ? { [DM_TABLE]: { csv: readFileSync(tableFile, 'utf8') } } : {})
  }, 180_000)

  it('every example, solution, starting code and option', async () => {
    const problems: string[] = []
    for (const s of sections) {
      for (const e of examplesOf(s)) {
        const r = await cell(e.code)
        if (r.error) problems.push(`${e.id}: ${r.error}`)
      }
      for (const t of tasksOf(s)) {
        if (t.choice) {
          const right = t.choice.find((o) => o.right)!
          const r = right.code ? await cell(right.text) : null
          if (r?.error) problems.push(`${t.id}: the right option fails: ${r.error}`)
          console.log(`${t.id}  choice  ${right.text.split('\n')[0].slice(0, 80)}`)
          continue
        }
        const answer = await cell(t.solution)
        if (answer.error || !answer.rows) {
          problems.push(`${t.id}: the solution ${answer.error ? `fails: ${answer.error}` : 'gives no answer (end it with the answer itself)'}`)
          continue
        }
        console.log(`${t.id}  ${t.start ? 'fix   ' : 'write '}  ${answer.rows.rows.length} × ${answer.rows.header.length}  ${JSON.stringify(answer.rows.rows.slice(0, 3), (_, v) => (typeof v === 'bigint' ? Number(v) : v)).slice(0, 100)}`)
        if (t.start) {
          const wrong = await cell(t.start)
          if (!wrong.error && wrong.rows && compareResults(wrong.rows, answer.rows, t.ordered).ok) problems.push(`${t.id}: \`start\` gives the same result as the solution`)
        }
      }
    }
    expect(problems).toEqual([])
  }, 600_000)
})
