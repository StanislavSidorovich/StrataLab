// The "Whole project" chapter of the Data Mining course page: the stages and ready tables (src/core/dmProject.ts), the chapter
// files read by the Code tab's reader (src/data/dmProject/*.json), the notebook of the whole path, and then every example,
// solution, starting code and option run in real pandas / scikit-learn (Pyodide, as the page's worker). The worked examples
// must also make the ready tables (scripts/dm-project-checkpoints.py): a drift between the two fails here. The Pyodide part is
// skipped without public/pyodide (`npm run python-packages`).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Table } from 'apache-arrow'
import { loadPyodide, type PyodideInterface } from 'pyodide'
import { compareResults } from '../src/core/check'
import { readCodeBook, type DmCodeFile } from '../src/core/dmCode'
import { PROJECT_IDS, PROJECT_STAGES, PROJECT_TABLES, projectNotebookCells, tableInfo, tablesRead, withNotes } from '../src/core/dmProject'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { toNotebook } from '../src/core/ipynb'
import { notesFit } from '../src/core/annotated'
import { resultRows } from '../src/db/export'
import { arrowFromFrame } from '../src/python/columns'
import type { CellResult } from '../src/python/pythonWorker'
import { examplesOf, tasksOf } from '../src/data/practiceBook'

const DIR = 'src/data/dmProject'
const files: DmCodeFile[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ name: f, chapters: JSON.parse(readFileSync(join(DIR, f), 'utf8')) }))
const book = readCodeBook(files, PROJECT_IDS)
const csvOf = (name: string) => readFileSync(join('public', tableInfo(name)!.path), 'utf8')
const csvRows = (name: string) => csvOf(name).trim().split(/\r?\n/).map((l) => l.split(','))

describe('Whole project: the files', () => {
  it('has no errors, and one section per stage in order', () => {
    expect(book.errors).toEqual([])
    expect(book.sections.map((s) => s.id)).toEqual(PROJECT_IDS.map((id) => `code-${id}`))
  })
  it('gives every stage at least a worked example and four tasks of three kinds: written, to fix, to choose', () => {
    for (const s of book.sections) {
      expect(examplesOf(s).length, s.id).toBeGreaterThanOrEqual(1)
      const tasks = tasksOf(s)
      expect(tasks.length, s.id).toBeGreaterThanOrEqual(4)
      expect(tasks.some((t) => t.choice), `${s.id} has a choice`).toBe(true)
      expect(tasks.some((t) => t.start && !t.choice), `${s.id} has a task to fix`).toBe(true)
      expect(tasks.some((t) => !t.start && !t.choice), `${s.id} has a task to write`).toBe(true)
    }
  })
  it('puts a note on every line of the worked examples that needs one, and the notes fit the code', () => {
    for (const s of book.sections) for (const e of examplesOf(s)) expect(e.notes && notesFit(e.code, e.notes), e.id).toBeTruthy()
  })
  it('names, in the stage list, tables that exist with the rows and columns of their files', () => {
    for (const t of PROJECT_TABLES) {
      const rows = csvRows(t.name)
      expect([rows.length - 1, rows[0].length], t.name).toEqual([t.rows, t.cols])
    }
    for (const st of PROJECT_STAGES) for (const n of st.start) expect(tableInfo(n), `${st.id} starts from ${n}`).toBeTruthy()
  })
  it('lets a stage start from its ready table: the cells read only tables that table family has', () => {
    for (const s of book.sections) {
      const stage = PROJECT_STAGES.find((x) => `code-${x.id}` === s.id)!
      const ok = new Set([...stage.start, 'students'])
      // an example may also make the ready table the next stage starts from (`students_clean = clean`)
      for (const e of examplesOf(s)) for (const n of tablesRead(e.code)) expect(ok.has(n) || new RegExp(`^${n}\\s*=`, 'm').test(e.code), `${e.id} reads ${n}`).toBe(true)
      for (const t of tasksOf(s)) for (const n of tablesRead(t.solution)) expect(ok.has(n), `${t.id} reads ${n}`).toBe(true)
    }
  })
})

describe('Whole project: the address', () => {
  it('reads and writes #course=dm&project=<stage>&t=<n>', () => {
    expect(courseFromHash('#course=dm&project=kmeans&t=3')).toMatchObject({ course: 'dm', project: 'kmeans', t: 3 })
    expect(courseFromHash('#course=dm&project=Bad!')).toMatchObject({ course: 'dm', topic: null })
    expect(courseFromHash('#course=dm&project=Bad!')?.project).toBeUndefined()
    expect(courseHash({ course: 'dm', project: 'clean', t: 2 })).toBe('#course=dm&project=clean&t=2')
    expect(courseHash({ course: 'dm', project: 'clean' })).toBe('#course=dm&project=clean')
  })
})

describe('Whole project: the notebook', () => {
  const sections = book.sections
  const mine = { 'dm-proj-clean-02': 'students.drop_duplicates().shape[0]', 'dm-proj-kmeans-04': 'from sklearn.cluster import KMeans\nX_scaled.shape' }
  it('is the worked path alone when nothing is solved', () => {
    const cells = projectNotebookCells(sections, {})
    expect(cells[0].kind).toBe('markdown')
    expect(cells.some((c) => c.source.includes('Your own solutions'))).toBe(false)
    expect(cells.filter((c) => c.kind === 'code').length).toBe(2 + sections.reduce((n, s) => n + examplesOf(s).length, 0))
    expect(cells.every((c) => c.source.trim() !== '')).toBe(true)
  })
  it('adds the solved tasks last, each after loading the ready tables it reads, and ignores an empty answer', () => {
    const cells = projectNotebookCells(sections, { ...mine, 'dm-proj-clean-01': '   ' })
    const at = cells.findIndex((c) => c.source.startsWith('## Your own solutions'))
    expect(at).toBeGreaterThan(0)
    const after = cells.slice(at)
    expect(after.filter((c) => c.kind === 'code').map((c) => c.source)).toEqual([mine['dm-proj-clean-02'], `X_scaled = pd.read_csv(BASE + 'datasets/dm/project/X_scaled.csv')\n\n${mine['dm-proj-kmeans-04']}`])
  })
  it('reads the public paths, has no Lab setup cell, and is a valid notebook', () => {
    const json = toNotebook({ cells: projectNotebookCells(sections, mine), runs: [], datasets: [], setup: false })
    const nb = JSON.parse(json)
    expect(nb.nbformat).toBe(4)
    expect(json).not.toContain('quaera-lab-setup')
    expect(json).toContain("BASE = 'https://lab.quaera.app/'")
    expect(json).toContain('datasets/dm/student_por_study.csv')
    expect(json).not.toContain('lab.table')
  })
  it('turns notes into trailing comments, line for line', () => {
    expect(withNotes('a = 1\nb = 22', ['one', null])).toBe('a = 1  # one\nb = 22')
    expect(withNotes('a\nb', ['x'])).toBe('a\nb')
  })
})

const HAS = existsSync('public/pyodide') && readdirSync('public/pyodide').some((f) => f.startsWith('scikit_learn-'))

describe.skipIf(!HAS)('Whole project: every cell runs', () => {
  let py: PyodideInterface
  let count = 0

  async function cell(code: string) {
    const imports = (py.globals.get('imports')(code).toJs() as string[]).flatMap((m) => ({ sklearn: ['scikit-learn'], scipy: ['scipy'], seaborn: [], matplotlib: ['matplotlib'] })[m] ?? [])
    if (imports.length) await py.loadPackage(imports, { messageCallback: () => {} })
    py.globals.set('_code', code)
    py.globals.set('_given', py.toPy({}))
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
    // all four tables of the page, as the page hands them to a cell that names them
    const given = Object.fromEntries(PROJECT_TABLES.map((t) => [t.name, { csv: csvOf(t.name) }]))
    py.globals.set('_given', py.toPy(given))
    py.globals.set('_count', ++count)
    await (await py.runPythonAsync('await run_cell("1", 1, _count, _given, [], None, True)')).destroy?.()
  }, 180_000)

  it('every example, solution, starting code and option', async () => {
    const problems: string[] = []
    for (const s of book.sections) {
      for (const e of examplesOf(s)) {
        const r = await cell(e.code)
        if (r.error) problems.push(`${e.id}: ${r.error}`)
      }
      for (const t of tasksOf(s)) {
        if (t.choice) {
          const right = t.choice.find((o) => o.right)!
          const r = right.code ? await cell(right.text) : null
          if (r?.error && !/NameError/.test(r.error)) problems.push(`${t.id}: the right option fails: ${r.error}`)
          continue
        }
        const answer = await cell(t.solution)
        if (answer.error || !answer.rows) {
          problems.push(`${t.id}: the solution ${answer.error ? `fails: ${answer.error}` : 'gives no answer (end it with the answer itself)'}`)
          continue
        }
        console.log(`${t.id}  ${t.start ? 'fix   ' : 'write '}  ${answer.rows.rows.length} × ${answer.rows.header.length}  ${JSON.stringify(answer.rows.rows.slice(0, 3), (_, v) => (typeof v === 'bigint' ? Number(v) : v)).slice(0, 110)}`)
        if (t.start) {
          const wrong = await cell(t.start)
          if (!wrong.error && wrong.rows && compareResults(wrong.rows, answer.rows, t.ordered).ok) problems.push(`${t.id}: \`start\` gives the same result as the solution`)
        }
      }
    }
    expect(problems).toEqual([])
  }, 900_000)

  /** the table a worked example leaves behind (its name on a last line), against the ready table file */
  async function same(stage: string, example: string, name: string) {
    const ex = examplesOf(book.sections.find((s) => s.id === `code-${stage}`)!).find((e) => e.id === example)!
    const r = await cell(`${ex.code}\n${name}`)
    expect(r.error, example).toBeNull()
    const want = csvRows(name)
    const header = want[0]
    const cols = header.map((_, i) => i)
    expect(r.rows!.rows.length, `${example}: rows`).toBe(want.length - 1)
    for (let i = 0; i < want.length - 1; i++) {
      cols.forEach((c) => {
        const got = String(r.rows!.rows[i][c])
        const exp = want[i + 1][c]
        const a = Number(got)
        const b = Number(exp)
        if (!Number.isNaN(a) && !Number.isNaN(b) && got !== '' && exp !== '') expect(Math.abs(a - b), `${example} row ${i} col ${header[c]}`).toBeLessThan(1e-8)
        else expect(got, `${example} row ${i} col ${header[c]}`).toBe(exp)
      })
    }
  }
  it('the clean example makes students_clean.csv', () => same('clean', 'dm-proj-clean-ex1', 'students_clean'), 120_000)
  it('the scale example makes X_scaled.csv', () => same('scale', 'dm-proj-scale-ex1', 'X_scaled'), 120_000)
  it('the k-means / Ward examples make label_km and label_ward of students_labeled.csv', async () => {
    const ex = examplesOf(book.sections.find((s) => s.id === 'code-kmeans')!).find((e) => e.id === 'dm-proj-kmeans-ex2')!
    const r = await cell(`${ex.code}\npd.DataFrame({'label_km': label_km, 'label_ward': label_ward})`)
    expect(r.error).toBeNull()
    const want = csvRows('students_labeled')
    const km = want[0].indexOf('label_km')
    const ward = want[0].indexOf('label_ward')
    expect(r.rows!.rows.map((x) => [String(x[0]), String(x[1])])).toEqual(want.slice(1).map((x) => [x[km], x[ward]]))
  }, 120_000)
  it('the DBSCAN example makes label_db of students_labeled.csv', async () => {
    const ex = examplesOf(book.sections.find((s) => s.id === 'code-alt')!).find((e) => e.id === 'dm-proj-alt-ex2')!
    const r = await cell(`${ex.code}\npd.DataFrame({'label_db': label_db})`)
    expect(r.error).toBeNull()
    const want = csvRows('students_labeled')
    const db = want[0].indexOf('label_db')
    expect(r.rows!.rows.map((x) => String(x[0]))).toEqual(want.slice(1).map((x) => x[db]))
  }, 120_000)
})
