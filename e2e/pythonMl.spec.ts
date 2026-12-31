// scikit-learn, SciPy and MiniSom in Python tabs, on the production build: nothing of the two
// packages is fetched until a cell imports them, a failed download says so and the next run gets
// them, and both libraries really work behind the worker's locks. Needs public/pyodide
// (`npm run python-packages`). Prints the WebAssembly memory before and after.
import { expect, test, type Page } from '@playwright/test'

// the site's own copy (pyodide/<file>) or, in a checkout without them, jsDelivr's (pyodide/<version>/full/<file>)
const HEAVY = /\/pyodide\/(?:[^/]+\/full\/)?(scikit_learn|scipy)-[^/]*\.whl$/

async function newNotebook(page: Page) {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await page.locator('button[title="New SQL query or New Python notebook"]').click()
  await page.getByText('New Python notebook', { exact: true }).click()
  await expect(page.locator('.cm-content').first()).toBeVisible()
}

async function run(page: Page, code: string, until: string | RegExp) {
  const editor = page.locator('.cm-content').first()
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
  await page.locator('button.btn-run', { hasText: 'Run all' }).click()
  await expect(page.getByText(until).first()).toBeVisible({ timeout: 170_000 })
}

/** The Python worker's WebAssembly memory, in MB. */
const HEAP = 'import pyodide_js; print("HEAP", pyodide_js._module.HEAPU8.length // 1_000_000)'

test('Python: scikit-learn, SciPy and MiniSom', async ({ page }) => {
  test.setTimeout(500_000)
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  const heavy: string[] = []
  page.on('request', (r) => HEAVY.test(r.url()) && heavy.push(r.url()))
  const heap = async () => {
    // the line may share its block with the ones printed before it
    const text = (await page.getByText(/HEAP \d+/).first().textContent()) ?? ''
    return Number(/HEAP (\d+)/.exec(text)![1])
  }
  await newNotebook(page)

  await run(page, `# %%\nimport pandas as pd\n${HEAP}`, /HEAP \d+/)
  const before = await heap()
  await page.waitForTimeout(8000) // past the background warm-up's start: it must leave the two alone
  expect(heavy, 'fetched before any import').toEqual([])

  // MiniSom ships with Lab: nothing to download
  await run(
    page,
    [
      '# %%',
      'from minisom import MiniSom',
      'import numpy as np',
      'data = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)',
      'som = MiniSom(2, 2, 2, random_seed=42)',
      'som.train(data, 100)',
      'print("SOM", som.get_weights().shape, len({som.winner(x) for x in data}) > 1)',
    ].join('\n'),
    /SOM \(2, 2, 2\) True/,
  )
  expect(heavy).toEqual([])

  const kmeans = [
    '# %%',
    'from sklearn.cluster import KMeans, DBSCAN, AgglomerativeClustering',
    'from sklearn.preprocessing import MinMaxScaler',
    'from sklearn.metrics import silhouette_score, adjusted_rand_score',
    'from sklearn.neighbors import NearestNeighbors',
    'from sklearn.datasets import make_moons',
    'from scipy.cluster.hierarchy import linkage, dendrogram',
    'import matplotlib.pyplot as plt, numpy as np',
    'X = MinMaxScaler().fit_transform(np.array([[0, 0], [0, 1], [9, 9], [9, 8]], dtype=float))',
    'a = KMeans(n_clusters=2, random_state=42, n_init=10).fit_predict(X)',
    'b = AgglomerativeClustering(n_clusters=2).fit_predict(X)',
    'M, _ = make_moons(100, noise=0.05, random_state=42)',
    'NearestNeighbors(n_neighbors=3).fit(M).kneighbors(M)',
    'DBSCAN(eps=0.3).fit(M)',
    'dendrogram(linkage(X, "ward")); plt.show()',
    'print("ML", sorted(set(a.tolist())), adjusted_rand_score(a, b), round(float(silhouette_score(X, a)), 1))',
    HEAP,
  ].join('\n')

  // the wheel fails to arrive: said in words, nothing hangs, the next run gets it
  await page.route(HEAVY, (route) => route.abort())
  await run(page, kmeans, /DownloadError: scikit-learn could not be downloaded/)
  await page.unroute(HEAVY)
  await run(page, kmeans, /ML \[0, 1\] 1\.0 0\.9/)
  await expect(page.locator('img[src^="data:image/png"]').first()).toBeVisible()
  await expect(page.getByText('as_object_map')).toHaveCount(0) // Pyodide's own warning on import is kept quiet
  const after = await heap()
  console.log(`Python WebAssembly memory: ${before} MB with pandas, ${after} MB after scikit-learn and SciPy (+${after - before} MB)`)
  expect(heavy.length).toBeGreaterThan(0)
  expect(pageErrors).toEqual([])
})
