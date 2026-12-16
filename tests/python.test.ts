import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Bool, Float64, Int32, Int64, Table, TimestampMicrosecond, Utf8, vectorFromArray, makeData, makeVector, DateDay, Decimal } from 'apache-arrow'
import { cellAt, callKey, insertCellAfter, insertCellBefore, joinCells, labCalls, splitCells, tableSql } from '../src/core/pyCells'
import { EXTRA_WHEELS, extraWheelsFor, hasOwnPackages, packageClosure, pyodideCdn, pythonPackageFiles, servedImports, warmFiles, type Lock } from '../src/core/python'
import { isOnDemand } from '../src/core/pwa'
import { arrowFromFrame, frameFromArrow, uniqueNames } from '../src/python/columns'

const lock: Lock = JSON.parse(readFileSync('node_modules/pyodide/pyodide-lock.json', 'utf8'))

describe('Python tabs: cells', () => {
  const tab = `import pandas as pd\n\n# %% [markdown]\n# # Title\n# Some *text*.\n\n# %% Load\ndf = lab.table("orders")\ndf.head()\n\n# %%\n\ndf.shape\n`

  it('splits a tab at # %% lines, markdown cells without their #', () => {
    const cells = splitCells(tab)
    expect(cells.map((c) => [c.kind, c.source])).toEqual([
      ['code', 'import pandas as pd'],
      ['markdown', '# Title\nSome *text*.'],
      ['code', 'df = lab.table("orders")\ndf.head()'],
      ['code', 'df.shape'],
    ])
  })

  it('knows the line where each cell starts, for tracebacks', () => {
    const lines = tab.split('\n')
    for (const c of splitCells(tab).filter((c) => c.kind === 'code')) expect(lines[c.line - 1]).toBe(c.source.split('\n')[0])
  })

  it('finds the cell at the cursor', () => {
    const cells = splitCells(tab)
    expect(cellAt(cells, 0)).toBe(0)
    expect(cellAt(cells, tab.indexOf('df.head'))).toBe(2)
    expect(cellAt(cells, tab.indexOf('# %% Load'))).toBe(2)
    expect(cellAt(cells, tab.length)).toBe(3)
    expect(cellAt([], 0)).toBe(-1)
  })

  it('a tab without # %% is one cell; a blank tab has none', () => {
    expect(splitCells('x = 1\nx')).toEqual([{ kind: 'code', source: 'x = 1\nx', from: 0, to: 7, line: 1 }])
    expect(splitCells('\n  \n')).toEqual([])
  })

  it('joins cells back into the same cells', () => {
    const cells = splitCells(tab).map(({ kind, source }) => ({ kind, source }))
    const text = joinCells(cells)
    expect(text.startsWith('# %%\nimport pandas as pd\n\n# %% [markdown]\n# # Title\n')).toBe(true)
    expect(splitCells(text).map(({ kind, source }) => ({ kind, source }))).toEqual(cells)
  })
})

describe('Python tabs: the tables a cell reads', () => {
  it('finds lab.table and lab.sql with a written string', () => {
    const code = `a = lab.table("orders")\nb = lab.table( 'quaera.dim_customer' )\nc = lab.sql("""\n  SELECT 1 AS "x"\n""")\nd = lab.sql('SELECT ' 'count(*) FROM orders')`
    expect(labCalls(code)).toEqual([
      { kind: 'table', arg: 'orders' },
      { kind: 'table', arg: 'quaera.dim_customer' },
      { kind: 'sql', arg: '\n  SELECT 1 AS "x"\n' },
      { kind: 'sql', arg: 'SELECT count(*) FROM orders' },
    ])
  })

  it('skips comments, other strings, names built at run time and repeats', () => {
    const code = `# lab.table("in_a_comment")\ns = "lab.table('in_a_string')"\nlab.table(name)\nlab.table(f"t_{i}")\nlab.table("x" + y)\nmylab.table("other")\nx.lab.table("attr")\nlab.table("orders")\nlab.table("orders")`
    expect(labCalls(code)).toEqual([{ kind: 'table', arg: 'orders' }])
  })

  it('reads escapes as Python does, raw strings as written', () => {
    expect(labCalls(`lab.sql("SELECT 'a\\\\b', \\"q\\"")`)).toEqual([{ kind: 'sql', arg: `SELECT 'a\\b', "q"` }])
    expect(labCalls(`lab.sql(r"SELECT '\\d'")`)).toEqual([{ kind: 'sql', arg: `SELECT '\\d'` }])
    expect(labCalls(`lab.table("caf\\u00e9")`)).toEqual([{ kind: 'table', arg: 'café' }])
  })

  it('keys a call as lab.py looks it up', () => {
    expect(callKey({ kind: 'table', arg: ' orders ' })).toBe('table:orders')
    expect(callKey({ kind: 'sql', arg: ' SELECT 1 ' })).toBe('sql: SELECT 1 ')
  })

  it('quotes a table name for DuckDB, keeping quoted parts', () => {
    expect(tableSql('orders')).toBe('SELECT * FROM "orders"')
    expect(tableSql('quaera.fact_sellout')).toBe('SELECT * FROM "quaera"."fact_sellout"')
    expect(tableSql('northwind."Order Details"')).toBe('SELECT * FROM "northwind"."Order Details"')
    expect(tableSql('Order Details')).toBe('SELECT * FROM "Order Details"')
    expect(tableSql('"a""b"')).toBe('SELECT * FROM "a""b"')
    expect(() => tableSql('')).toThrow(/not a table name/)
    expect(() => tableSql('a.b.c.d')).toThrow(/not a table name/)
    expect(() => tableSql('a..b')).toThrow(/not a table name/)
  })
})

describe('Python packages served with the site', () => {
  it('takes pandas, matplotlib and what they need from Pyodide’s build', () => {
    const names = packageClosure(lock, ['pandas', 'matplotlib']).map((p) => p.name)
    expect(names).toEqual(expect.arrayContaining(['numpy', 'pandas', 'python-dateutil', 'pytz', 'six', 'matplotlib', 'Pillow', 'fonttools', 'kiwisolver', 'contourpy', 'cycler', 'pyparsing', 'packaging']))
    expect(names).not.toContain('scipy')
    // scikit-learn and SciPy are served too, but left out of the background warm-up
    expect(packageClosure(lock, ['scikit-learn']).map((p) => p.name).sort()).toEqual(['joblib', 'numpy', 'scikit-learn', 'scipy', 'threadpoolctl'])
    expect(warmFiles(lock).filter((f) => /scikit|scipy|joblib|threadpoolctl/.test(f))).toEqual([])
    expect(warmFiles(lock).some((f) => f.startsWith('pandas'))).toBe(true)
    expect(names).not.toContain('pyarrow')
    expect(() => packageClosure(lock, ['no-such-package'])).toThrow(/not in Pyodide/)
  })

  it('serves every wheel with its hash, seaborn from PyPI', () => {
    const files = pythonPackageFiles(lock)
    expect(files.every((f) => /\.whl$/.test(f.file) && /^[0-9a-f]{64}$/.test(f.sha256))).toBe(true)
    expect(files.at(-1)).toEqual({ file: 'seaborn-0.13.2-py3-none-any.whl', sha256: EXTRA_WHEELS[0].sha256 })
    expect(new Set(files.map((f) => f.file)).size).toBe(files.length)
  })

  it('uses its own copies only when every file is there, else jsDelivr', () => {
    const all = pythonPackageFiles(lock).map((f) => f.file)
    expect(hasOwnPackages(all, lock)).toBe(true)
    expect(hasOwnPackages(all.slice(1), lock)).toBe(false)
    expect(hasOwnPackages([], lock)).toBe(false)
    expect(pyodideCdn('314.0.7')).toBe('https://cdn.jsdelivr.net/pyodide/v314.0.7/full/')
  })

  it('downloads only what the site serves when code imports it', () => {
    const served = servedImports(lock)
    expect(served.matplotlib).toBe('matplotlib')
    expect(served.PIL).toBe('Pillow')
    expect(served.dateutil).toBe('python-dateutil')
    expect(served.sklearn).toBe('scikit-learn')
    expect(served.minisom).toBeUndefined()
    expect(extraWheelsFor(['pandas', 'seaborn']).map((w) => w.module)).toEqual(['seaborn'])
  })

  it('keeps them in the service worker after first use', () => {
    for (const f of pythonPackageFiles(lock)) expect(isOnDemand(`pyodide/${f.file}`)).toBe(true)
    expect(isOnDemand('pyodide/python-packages-NOTICE.txt')).toBe(true)
  })
})

describe('Python tabs: tables to pandas and back', () => {
  const table = new Table({
    a: vectorFromArray([1, null, 3], new Int32()),
    big: vectorFromArray([1n, 2n, null], new Int64()),
    f: vectorFromArray([1.5, NaN, null], new Float64()),
    b: vectorFromArray([true, null, false], new Bool()),
    s: vectorFromArray(['x', null, 'zé'], new Utf8()),
    d: vectorFromArray([new Date('2024-01-02'), null, new Date('1999-12-31')], new DateDay()),
    ts: makeVector(makeData({ type: new TimestampMicrosecond(), length: 3, data: new BigInt64Array([1700000000123456n, 0n, -1000n]) } as never)),
    dec: makeVector(makeData({ type: new Decimal(2, 10, 128), length: 3, data: new Uint32Array([12345, 0, 0, 0, 4294967295, 4294967295, 4294967295, 4294967295, 0, 0, 0, 0]) } as never)),
  })

  it('sends numbers as their bytes, dates as microseconds, text as strings, with a null mask', () => {
    const f = frameFromArrow(table)
    expect(f.rows).toBe(3)
    const col = (n: string) => f.columns.find((c) => c.name === n)!
    expect(col('a').dtype).toBe('int32')
    expect([...new Int32Array(col('a').data!.slice().buffer)].filter((_, i) => i !== 1)).toEqual([1, 3])
    expect([...col('a').nulls!]).toEqual([0, 1, 0])
    expect(col('big').dtype).toBe('int64')
    expect(col('f').dtype).toBe('float64')
    expect(col('b')).toMatchObject({ dtype: 'bool', data: new Uint8Array([1, 0, 0]), nulls: new Uint8Array([0, 1, 0]) })
    expect(col('s')).toMatchObject({ dtype: 'str', values: ['x', null, 'zé'] })
    expect(col('d').dtype).toBe('datetime64[us]')
    expect(new BigInt64Array(col('d').data!.slice().buffer)[0]).toBe(BigInt(Date.UTC(2024, 0, 2)) * 1000n)
    expect(new BigInt64Array(col('ts').data!.slice().buffer)[0]).toBe(1700000000123456n)
    expect(col('dec').dtype).toBe('float64')
    expect([...new Float64Array(col('dec').data!.slice().buffer)]).toEqual([123.45, -0.01, 0])
  })

  it('makes an Arrow table of a DataFrame with the same values', () => {
    const back = arrowFromFrame(frameFromArrow(table))
    expect(back.schema.fields.map((f) => f.name)).toEqual(['a', 'big', 'f', 'b', 's', 'd', 'ts', 'dec'])
    const row = (i: number) => Object.fromEntries(back.schema.fields.map((f, j) => [f.name, back.getChildAt(j)!.get(i)]))
    expect(row(0)).toMatchObject({ a: 1, big: 1n, f: 1.5, b: true, s: 'x', d: Date.UTC(2024, 0, 2), dec: 123.45 })
    expect(row(1)).toMatchObject({ a: null, b: null, s: null, d: null })
    expect(row(2)).toMatchObject({ big: null, b: false, s: 'zé', f: null })
    expect(Number.isNaN(row(1).f)).toBe(true)
    expect(row(0).ts).toBeCloseTo(1700000000123.456, 3)
  })

  it('gives repeated column names a number', () => {
    expect(uniqueNames(['x', 'X', 'x', '', ''])).toEqual(['x', 'X_1', 'x_2', 'column', 'column_1'])
  })
})

describe('Python tabs: example, download bar, switching', () => {
  it('uses the demo shop starter only when the demo is loaded', async () => {
    const { pythonStarter } = await import('../src/core/pyStarter')
    expect(pythonStarter([], true)).toContain('lab.table("demo.orders")')
    const none = pythonStarter([], false)
    expect(none).toContain('lab.sql("SELECT 42 AS answer")')
    expect(none).toContain('Sample datasets')
    expect(none).not.toContain('"orders"')
  })

  it('reads the first table that is loaded: mine before a dataset, tables before views', async () => {
    const { pythonStarter } = await import('../src/core/pyStarter')
    const t = (schema: string, name: string, kind = 'table') => ({ schema, name, kind })
    expect(pythonStarter([t('chinook', 'Album'), t('main', 'v', 'view'), t('main', 'sales')], false)).toContain('lab.table("sales")')
    expect(pythonStarter([t('chinook', 'Album'), t('northwind', 'Order Details')], false)).toContain('lab.table("chinook.Album")')
  })

  it('opens a table or a dataset in Python: lab.table with its name, the first rows, a summary', async () => {
    const { pythonTableStarter } = await import('../src/core/pyStarter')
    const { splitCells } = await import('../src/core/pyCells')
    const code = pythonTableStarter('chinook.Track', 'Chinook')
    const cells = splitCells(code)
    expect(cells[0].kind).toBe('markdown')
    expect(cells[1]).toMatchObject({ kind: 'code', source: 'df = lab.table("chinook.Track")\ndf.head()' })
    expect(cells.filter((c) => c.kind === 'code').length).toBe(3)
    expect(code).toContain('Chinook in Python')
    // a name with a space or a quote stays one Python string
    expect(pythonTableStarter('northwind.Order Details')).toContain('lab.table("northwind.Order Details")')
    expect(pythonTableStarter('a"b')).toContain('lab.table("a\\"b")')
  })

  it('shows a DataFrame inline as pandas would: first rows, short floats, the shape', async () => {
    const { inlineRows, inlineNumber, frameShape } = await import('../src/core/pyOutput')
    expect(inlineRows(5)).toBe(5)
    expect(inlineRows(20)).toBe(20)
    expect(inlineRows(21)).toBe(10)
    expect(inlineRows(10_000)).toBe(10)
    expect(inlineNumber(0.1 + 0.2)).toBe('0.3')
    expect(inlineNumber(2)).toBe('2')
    expect(inlineNumber(1234.56789012)).toBe('1234.56789')
    expect(inlineNumber(NaN)).toBe('NaN')
    expect(inlineNumber(-Infinity)).toBe('-inf')
    expect(inlineNumber(1e-9)).toBe('1e-9')
    expect(frameShape(118449, 7)).toBe('118,449 × 7')
  })

  it('names a heavy download with its size, and words a failed one', async () => {
    const { loadingText, loadFailedText } = await import('../src/core/python')
    const { pythonProgressLabel } = await import('../src/core/progress')
    expect(loadingText(['scikit-learn'], 18_700_000)).toBe('Loading scikit-learn (≈19 MB, first time only)…')
    expect(loadingText(['scipy'], null)).toBe('Loading SciPy (first time only)…')
    expect(loadingText(['matplotlib'], 5)).toBe('Downloading matplotlib')
    expect(pythonProgressLabel('Loading SciPy (≈14 MB, first time only)…', { loaded: 7, total: 14 })).toBe('Loading SciPy (≈14 MB, first time only) · 50 %')
    expect(loadFailedText(['scikit-learn'], true)).toMatch(/scikit-learn is not on this device yet. Connect to the internet/)
    expect(loadFailedText(['scikit-learn'], false)).toMatch(/could not be downloaded/)
  })

  it('works out the bytes of a download from the package sizes, and is unsure without them', async () => {
    const { bytesToLoad } = await import('../src/core/python')
    const sizes = { pandas: { size: 5, depends: ['numpy'] }, numpy: { size: 7, depends: [] }, seaborn: { size: 0, depends: [] } }
    expect(bytesToLoad(sizes, ['pandas'], new Set())).toBe(12)
    expect(bytesToLoad(sizes, ['pandas'], new Set(['numpy']))).toBe(5)
    expect(bytesToLoad(sizes, ['seaborn'], new Set())).toBeNull()
    expect(bytesToLoad(sizes, ['scipy'], new Set())).toBeNull()
  })

  it('words the download: megabytes and percent, never 100 %', async () => {
    const { pythonProgressLabel, pythonProgressShare } = await import('../src/core/progress')
    expect(pythonProgressLabel('Downloading Python', { loaded: 7_400_000, total: 17_700_000 })).toBe('Python 7.4 / 17.7 MB · 41 %')
    expect(pythonProgressLabel('Downloading Python', { loaded: 20_000_000, total: 17_700_000 })).toBe('Python 17.7 / 17.7 MB · 99 %')
    expect(pythonProgressLabel('Downloading seaborn', { loaded: 1_000_000, total: null })).toBe('seaborn 1.0 MB')
    expect(pythonProgressShare({ loaded: 5, total: 10 })).toBe(0.5)
    expect(pythonProgressShare({ loaded: 5, total: null })).toBeNull()
  })

  it('opens a new tab when text would cross between SQL and Python, else switches in place', async () => {
    const { dialectSwitch } = await import('../src/core/tabs')
    expect(dialectSwitch('duckdb', 'python', 'SELECT 1')).toBe('new-tab')
    expect(dialectSwitch('python', 'tsql', 'df = 1')).toBe('new-tab')
    expect(dialectSwitch('duckdb', 'python', '  \n')).toBe('in-place')
    expect(dialectSwitch('duckdb', 'tsql', 'SELECT 1')).toBe('in-place')
    expect(dialectSwitch('python', 'python', 'x')).toBe('in-place')
  })
})

describe('name hints', () => {
  const tables = [{ schema: 'adventureworks', name: 'Product' }, { schema: 'adventureworks', name: 'Address' }, { schema: 'quaera', name: 'fact_sellout' }, { schema: 'main', name: 'orders' }]
  it('Python: a dataset name or a table name that is not a variable', async () => {
    const { pythonNameHint } = await import('../src/core/dialect')
    expect(pythonNameHint("name 'adventureworks' is not defined", tables)).toContain('lab.table("adventureworks.Product"), lab.table("adventureworks.Address")')
    expect(pythonNameHint("name 'Product' is not defined", tables)).toContain('Did you mean lab.table("adventureworks.Product")?')
    expect(pythonNameHint("name 'fact_sellout' is not defined", tables)).toContain('lab.table("quaera.fact_sellout")')
    expect(pythonNameHint("name 'orders' is not defined", tables)).toContain('lab.table("orders")')
    expect(pythonNameHint("name 'order_items' is not defined", [...tables, { schema: 'demo', name: 'order_items' }])).toContain('lab.table("demo.order_items")')
    expect(pythonNameHint("name 'x' is not defined", tables)).toBeNull()
  })
  it('Python: a table name written another way, with the line to write', async () => {
    const { pythonNameHint } = await import('../src/core/dialect')
    const mine = [{ schema: 'main', name: 'student_data' }]
    expect(pythonNameHint("name 'StudentData' is not defined", mine)).toContain('StudentData = lab.table("student_data")')
    expect(pythonNameHint("name 'data' is not defined", mine)).toBeNull()
  })
  it('Python: reading a file that is only on the computer', async () => {
    const { pythonFileHint } = await import('../src/core/dialect')
    const mine = [...tables, { schema: 'main', name: 'student_data' }]
    const missing = (path: string) => `[Errno 44] No such file or directory: '${path}'`
    for (const path of ['Student Data.xlsx', 'student_data.csv', '../data/StudentData.XLS', 'C:\\Users\\me\\student data.csv'])
      expect(pythonFileHint(missing(path), mine), path).toContain('df = lab.table("student_data")')
    expect(pythonFileHint(missing('other.csv'), mine)).toContain('lab.table("orders")')
    expect(pythonFileHint(missing('other.csv'), [])).toContain('Drop the file onto the page')
    expect(pythonFileHint(missing('model.pkl'), mine)).toBeNull()
    expect(pythonFileHint("name 'x' is not defined", mine)).toBeNull()
  })
  it('SQL: names the schema-qualified table unless DuckDB already did', async () => {
    const { sqlNameHint } = await import('../src/core/dialect')
    expect(sqlNameHint('Catalog Error: Table with name Product does not exist!\nDid you mean "Products"?', tables)).toContain('adventureworks.Product')
    expect(sqlNameHint('Catalog Error: Table with name Product does not exist!\nDid you mean "adventureworks.Product"?', tables)).toBeNull()
    expect(sqlNameHint('Catalog Error: Table with name nothing does not exist!', tables)).toBeNull()
  })
})

describe('insertCellAfter (+ Cell)', () => {
  const apply = (text: string, pos: number) => {
    const { at, insert, cursor } = insertCellAfter(text, pos)
    return { out: text.slice(0, at) + insert + text.slice(at), cursor }
  }
  it('adds a marker after the cell at the cursor and puts the cursor under it', () => {
    const text = '# %%\na = 1\n\n# %%\nb = 2\n'
    const r = apply(text, 2)
    expect(r.out).toBe('# %%\na = 1\n\n# %%\n\n# %%\nb = 2\n')
    expect(r.out.slice(r.cursor, r.cursor + 1)).toBe('\n')
    expect(splitCells(r.out).length).toBe(3)
  })
  it('after the last cell, at the end, with a blank line between', () => {
    const r = apply('# %%\na = 1', 3)
    expect(r.out).toBe('# %%\na = 1\n\n# %%\n')
    expect(r.cursor).toBe(r.out.length)
  })
  it('in an empty tab, starts the first cell', () => {
    expect(apply('', 0).out).toBe('# %%\n')
  })
})

describe('insertCellBefore (Ctrl+M A)', () => {
  const apply = (text: string, pos: number) => {
    const { at, insert, cursor } = insertCellBefore(text, pos)
    return { out: text.slice(0, at) + insert + text.slice(at), cursor }
  }
  it('puts an empty cell before the one at the cursor, cursor inside it, the others untouched', () => {
    const text = '# %%\na = 1\n\n# %%\nb = 2\n'
    const r = apply(text, 15)
    expect(r.out).toBe('# %%\na = 1\n\n# %%\n\n# %%\nb = 2\n')
    expect(r.cursor).toBe(text.indexOf('# %%\nb') + 5)
    expect(splitCells(r.out).map((c) => c.source)).toEqual(['a = 1', '', 'b = 2'])
  })
  it('above the first cell', () => {
    const r = apply('# %%\na = 1\n', 2)
    expect(r.out).toBe('# %%\n\n# %%\na = 1\n')
    expect(r.cursor).toBe(5)
  })
  it('text before any marker is not swallowed by the new cell', () => {
    const r = apply('a = 1\nb = 2\n', 3)
    expect(r.out).toBe('# %%\n\n# %%\na = 1\nb = 2\n')
    expect(splitCells(r.out).map((c) => c.source)).toEqual(['', 'a = 1\nb = 2'])
  })
  it('in an empty tab, starts the first cell', () => {
    expect(apply('', 0).out).toBe('# %%\n')
  })
})
