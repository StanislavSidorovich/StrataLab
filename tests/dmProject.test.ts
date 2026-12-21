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
import bank from '../src/data/examBanks/dm.bank.json'
import { PROJECT_IDS, PROJECT_RAW, PROJECT_STAGES, PROJECT_TABLES, PROJECT_TASK_TOPIC, projectNotebookCells, projectTasksOfTopic, tableInfo, tablesRead, withNotes } from '../src/core/dmProject'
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
      const ok = new Set([...stage.start, PROJECT_RAW])
      // an example may also make the ready table the next stage starts from (`customers_clean = clean`)
      for (const e of examplesOf(s)) for (const n of tablesRead(e.code)) expect(ok.has(n) || new RegExp(`^${n}\\s*=`, 'm').test(e.code), `${e.id} reads ${n}`).toBe(true)
      for (const t of tasksOf(s)) for (const n of tablesRead(t.solution)) expect(ok.has(n), `${t.id} reads ${n}`).toBe(true)
    }
  })
})

describe('Whole project: the numbers the page quotes', () => {
  const rows = csvRows('customers_labeled')
  const col = (name: string) => rows.slice(1).map((r) => r[rows[0].indexOf(name)])
  const sizes = (name: string) => Object.entries(col(name).reduce<Record<string, number>>((a, v) => ({ ...a, [v]: (a[v] ?? 0) + 1 }), {})).sort(([a], [b]) => Number(a) - Number(b)).map(([, n]) => n)
  const text = JSON.stringify(book.sections)
  it('k-means, Ward and DBSCAN groups are the sizes the tasks and the answer say', () => {
    expect(sizes('label_km')).toEqual([83, 221, 136])
    expect(sizes('label_ward')).toEqual([200, 119, 121])
    for (const n of ['83, 221 and 136', '200, 119 and 121', '423 customers', '17 noise']) expect(text, n).toContain(n)
  })
  it('DBSCAN with the project radius is neither all noise nor one blob with no outsiders', () => {
    const noise = col('label_db').filter((v) => v === '-1').length
    expect(noise).toBeGreaterThan(0)
    expect(noise).toBeLessThan(rows.length * 0.1)
    expect(new Set(col('label_db')).size).toBeGreaterThanOrEqual(2)
  })
  it('the old student files of the project are gone and nothing in the chapter names students', () => {
    for (const f of ['students_clean.csv', 'X_scaled.csv', 'students_labeled.csv']) expect(existsSync(join('public/datasets/dm/project', f)), f).toBe(false)
    expect(text.toLowerCase()).not.toContain('student')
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
  const mine = { 'dm-proj-clean-02': 'customers.drop_duplicates().shape[0]', 'dm-proj-kmeans-04': 'from sklearn.cluster import KMeans\nX_scaled.shape' }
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
    expect(after.filter((c) => c.kind === 'code').map((c) => c.source)).toEqual([mine['dm-proj-clean-02'], `X_scaled = pd.read_csv(BASE + 'datasets/dm/project/customers_scaled.csv')\n\n${mine['dm-proj-kmeans-04']}`])
  })
  it('reads the public paths, has no Lab setup cell, and is a valid notebook', () => {
    const json = toNotebook({ cells: projectNotebookCells(sections, mine), runs: [], datasets: [], setup: false })
    const nb = JSON.parse(json)
    expect(nb.nbformat).toBe(4)
    expect(json).not.toContain('quaera-lab-setup')
    expect(json).toContain("BASE = 'https://lab.quaera.app/'")
    expect(json).toContain('datasets/dm/project/customers_raw.csv')
    expect(json).not.toContain('student')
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
  it('the clean example makes customers_clean.csv', () => same('clean', 'dm-proj-clean-ex1', 'customers_clean'), 120_000)
  it('the scale example makes customers_scaled.csv', () => same('scale', 'dm-proj-scale-ex1', 'X_scaled'), 120_000)
  it('the k-means / Ward examples make label_km and label_ward of customers_labeled.csv', async () => {
    const ex = examplesOf(book.sections.find((s) => s.id === 'code-kmeans')!).find((e) => e.id === 'dm-proj-kmeans-ex2')!
    const r = await cell(`${ex.code}\npd.DataFrame({'label_km': label_km, 'label_ward': label_ward})`)
    expect(r.error).toBeNull()
    const want = csvRows('customers_labeled')
    const km = want[0].indexOf('label_km')
    const ward = want[0].indexOf('label_ward')
    expect(r.rows!.rows.map((x) => [String(x[0]), String(x[1])])).toEqual(want.slice(1).map((x) => [x[km], x[ward]]))
  }, 120_000)
  it('the DBSCAN example makes label_db of customers_labeled.csv', async () => {
    const ex = examplesOf(book.sections.find((s) => s.id === 'code-alt')!).find((e) => e.id === 'dm-proj-alt-ex2')!
    const r = await cell(`${ex.code}\npd.DataFrame({'label_db': label_db})`)
    expect(r.error).toBeNull()
    const want = csvRows('customers_labeled')
    const db = want[0].indexOf('label_db')
    expect(r.rows!.rows.map((x) => String(x[0]))).toEqual(want.slice(1).map((x) => x[db]))
  }, 120_000)
})

describe('Project tasks on the topic pages', () => {
  const ids = book.sections.flatMap((s) => tasksOf(s).map((t) => t.id))
  const topics = new Set(bank.topics.map((t) => t.id))
  it('the map lists every project task and no other, and names only bank topics that have questions', () => {
    expect(Object.keys(PROJECT_TASK_TOPIC).sort()).toEqual([...ids].sort())
    for (const [task, topic] of Object.entries(PROJECT_TASK_TOPIC)) {
      if (topic === null) continue
      expect(topics.has(topic), `${task} -> ${topic}`).toBe(true)
      // the row lives in the step header, which a topic without questions, code or calculations does not draw
      expect(bank.questions.some((q) => q.topic === topic), `${topic} has no question`).toBe(true)
    }
  })
  it('gives a topic its tasks with the stage and the place in it', () => {
    const found = projectTasksOfTopic(book.sections, 'prep-05')
    expect(found.map((t) => t.id)).toEqual(['dm-proj-clean-03', 'dm-proj-clean-04', 'dm-proj-clean-05'])
    for (const t of found) expect(tasksOf(book.sections.find((s) => s.id === `code-${t.stage.id}`)!)[t.t - 1].id).toBe(t.id)
    expect(projectTasksOfTopic(book.sections, 'assoc-02')).toEqual([])
    expect(projectTasksOfTopic([], 'prep-05')).toEqual([])
  })
  it('keeps the topic the learner came from in the address, and ignores a malformed one', () => {
    const hash = courseHash({ course: 'dm', project: 'clean', t: 3, from: 'prep-05' })
    expect(hash).toBe('#course=dm&project=clean&t=3&from=prep-05')
    expect(courseFromHash(hash)).toMatchObject({ project: 'clean', t: 3, from: 'prep-05' })
    expect(courseFromHash('#course=dm&project=clean&from=%3Cx')!.from).toBeUndefined()
  })
})
