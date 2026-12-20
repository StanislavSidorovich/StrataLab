// The Whole project chapter of the Data Mining course page, on the production build, with the real stages (src/data/dmProject):
// the card on All topics, the chapter in the rail, entering at stage 4 from its ready table (no cell of an earlier stage run),
// solving a gap with scikit-learn, the progress kept, and the notebook download with the learner's own code (and without it).
// Needs public/pyodide (`npm run python-packages`). Chromium only: the other engines run the Code tab's own specs.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { readCodeBook } from '../src/core/dmCode'
import { PROJECT_IDS } from '../src/core/dmProject'
import { stepsOf } from '../src/core/practiceSteps'
import { tasksOf } from '../src/data/practiceBook'

const DIR = 'src/data/dmProject'
const { sections } = readCodeBook(
  readdirSync(DIR).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${DIR}/${name}`, 'utf8')) })),
  PROJECT_IDS,
)
function find(id: string) {
  for (const s of sections) {
    const task = tasksOf(s).find((x) => x.id === id)
    if (task) return { stage: s.id.replace('code-', ''), t: stepsOf(s.blocks).findIndex((step) => s.blocks[step.task] === task) + 1, task }
  }
  throw new Error(`no task ${id}`)
}
const address = (id: string) => `#course=dm&project=${find(id).stage}&t=${find(id).t}`

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${test.info().project.name}-${name}.png` })
}
async function open(page: Page, hash: string) {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto(`/${hash}`)
}
const task = (page: Page) => page.locator('.ps-task:visible')
async function write(page: Page, code: string) {
  await task(page).locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
}
const check = (page: Page) => task(page).getByRole('button', { name: 'Check' }).click()
const solved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-project.v1') ?? '{}').solved ?? [])
async function notebook(page: Page) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('project-download').first().click()])
  expect(dl.suggestedFilename()).toBe('quaera-data-mining-project.ipynb')
  return JSON.parse(readFileSync((await dl.path())!, 'utf8')) as { nbformat: number; cells: { cell_type: string; source: string[] }[] }
}

test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough for the project chapter')

test('the chapter: card on All topics, six stages in the rail, the question and the ready table', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await open(page, '#course=dm')
  await expect(page.getByTestId('project-card')).toBeVisible()
  await expect(page.getByTestId('project-card').getByTestId('project-stages').locator('a')).toHaveCount(6)
  await page.getByTestId('project-start-button').click()
  await expect(page).toHaveURL(/#course=dm&project=explore&t=1$/)
  await expect(page.getByTestId('project-question')).toContainText('Which groups of customers are there, and what service does each need?')
  await expect(page.getByTestId('project-label')).toBeVisible()
  await expect(page.getByTestId('dm-rail-stage')).toHaveCount(6)
  await expect(page.getByTestId('project-strip')).toContainText('442')
  await expect(page.getByTestId('project-start')).toContainText('Start from here (ready table)')
  await expect(page.getByTestId('project-start')).toContainText('442 rows × 8 columns')
  await shot(page, 'project-1')
  // a stage from the rail
  await page.getByTestId('dm-rail-stage').nth(2).click()
  await expect(page).toHaveURL(/project=scale/)
  await expect(page.getByTestId('project-start')).toContainText('customers_clean')
  await expect(page.getByTestId('project-start')).toContainText('440 rows × 8 columns')
  // an unknown stage is said, not a blank page
  await page.evaluate(() => (location.hash = '#course=dm&project=nowhere'))
  await expect(page.getByTestId('course-unknown')).toContainText('nowhere')
  done()
})

test('enter at stage 4 from its ready table, solve a gap, keep it, and download the notebook with it', async ({ page }) => {
  test.setTimeout(500_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 1000 })
  const id = 'dm-proj-kmeans-02' // the SSE of k = 4: a gap in `km.____`
  await open(page, address(id))
  await expect(page.getByTestId('project-start')).toContainText('X_scaled')
  await expect(page.getByTestId('project-start')).toContainText('440 rows × 6 columns')
  // no cell of an earlier stage has run: the task reads X_scaled itself, from the ready table
  await write(page, find(id).task.solution)
  await check(page)
  await expect.poll(() => solved(page), { timeout: 400_000 }).toContain(id)
  await shot(page, 'project-solved')

  // the progress is kept after a reload
  await page.reload()
  await expect(page.getByTestId('project-head')).toBeVisible()
  expect(await solved(page)).toEqual([id])
  await expect(page.getByTestId('dm-rail-stage').nth(3)).toContainText('1/')

  // the notebook has the worked path and, last, the learner's own code, each loading the table it reads
  const nb = await notebook(page)
  expect(nb.nbformat).toBe(4)
  const text = nb.cells.map((c) => c.source.join('')).join('\n---\n')
  expect(text).toContain('Your own solutions')
  expect(text).toContain("X_scaled = pd.read_csv(BASE + 'datasets/dm/project/customers_scaled.csv')")
  expect(text).toContain(find(id).task.solution.split('\n')[1])
  expect(text).toContain("customers = pd.read_csv(BASE + 'datasets/dm/project/customers_raw.csv')")
  expect(text).not.toContain('lab.table')
  done()
})

test('the notebook with nothing solved is the worked path alone', async ({ page }) => {
  const done = watchErrors(page)
  await open(page, '#course=dm&project=clean')
  const nb = await notebook(page)
  const text = nb.cells.map((c) => c.source.join('')).join('\n---\n')
  expect(text).not.toContain('Your own solutions')
  expect(text).toContain("customers_clean = clean")
  expect(text).toContain('label_db = db.labels_')
  done()
})

test('a phone: the stage opens with the "easier on a laptop" note', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 390, height: 800 })
  await open(page, '#course=dm&project=explore')
  await expect(page.getByTestId('project-head')).toBeVisible()
  await expect(page.getByTestId('dm-code-phone')).toBeVisible()
  done()
})

test('localStorage that refuses to write does not break the chapter', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      if (String(k).startsWith('stratalab.dm-project')) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, k, v)
    }
  })
  await open(page, '#course=dm&project=explore')
  await expect(page.getByTestId('project-head')).toBeVisible()
  const nb = await notebook(page)
  expect(nb.cells.length).toBeGreaterThan(10)
  done()
})
