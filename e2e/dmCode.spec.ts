// The Code tab of the Data Mining course page, on the production build, with the real chapters (src/data/dmCode):
// no tab for a chapter without tasks, the tab and its address, the customers table read from the site, Check on a
// written and on a broken-to-fix task, progress after a reload, every chapter run by the browser's Python (MiniSom
// and DBSCAN too), Open in Lab and a phone. Needs public/pyodide. SHOTS=<folder> keeps screenshots.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { readCodeBook } from '../src/core/dmCode'
import { stepsOf } from '../src/core/practiceSteps'
import { tasksOf } from '../src/data/practiceBook'

const DIR = 'src/data/dmCode'
const { sections } = readCodeBook(
  readdirSync(DIR).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${DIR}/${name}`, 'utf8')) })),
  ['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv'],
)
/** A task's chapter, `&t=` and content, by its id. */
function find(id: string) {
  for (const s of sections) {
    const task = tasksOf(s).find((x) => x.id === id)
    if (task) return { chapter: s.id.replace('code-', ''), t: stepsOf(s.blocks).findIndex((step) => s.blocks[step.task] === task) + 1, task }
  }
  throw new Error(`no task ${id}`)
}
const TOPIC: Record<string, string> = { vis: 'vis-01', prep: 'prep-01', clust: 'kmeans-01', som: 'som-01' }
const address = (id: string) => {
  const { chapter, t } = find(id)
  return `#course=dm&topic=${TOPIC[chapter]}&code=${chapter}&t=${t}`
}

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
const solved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-code.v1') ?? '{}').solved ?? [])

test('a chapter without tasks has no Code tab, and an address that asks for it shows the topic', async ({ page }) => {
  const done = watchErrors(page)
  await open(page, '#course=dm&topic=intro-01&code=intro') // the introduction has no code tasks
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page.getByTestId('tab-code')).toHaveCount(0)
  await expect(page.getByTestId('dm-code')).toHaveCount(0)
  done()
})

test('the Code tab: run an example, solve a written and a broken task, keep the progress', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page, '#course=dm&topic=vis-01')
  // the topic's Code tasks are chips of its own right column (In class: fix and pick; At home: write it yourself)
  await page.locator('.ps-chip[data-task="dm-code-vis-01"]').click()
  await expect(page).toHaveURL(/#course=dm&topic=vis-01&code=vis&t=1$/)
  await expect(page.getByTestId('dm-code-label')).toHaveText('Hands-on: how it is done in Python (not asked on the exam)')

  // the example reads the site's table
  await page.getByTestId('topic-card').getByRole('button', { name: 'Run', exact: true }).first().click()
  await expect(page.getByTestId('topic-card').getByText(/3 rows/).first()).toBeVisible({ timeout: 170_000 })
  await shot(page, 'code-1')

  await write(page, find('dm-code-vis-01').task.solution)
  await check(page)
  await expect.poll(() => solved(page), { timeout: 170_000 }).toContain('dm-code-vis-01')

  await page.locator('.ps-chip[data-task="dm-code-vis-02"]').click()
  await expect(page).toHaveURL(/&t=2$/)
  // the broken code is in the cell, and Check says what it does
  await check(page)
  await expect(task(page).getByText(/TypeError/).first()).toBeVisible()
  await write(page, find('dm-code-vis-02').task.solution)
  await check(page)
  await expect.poll(() => solved(page)).toContain('dm-code-vis-02')
  await shot(page, 'code-2')

  await page.reload()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page).toHaveURL(/&code=vis&t=2$/)
  expect(await solved(page)).toEqual(['dm-code-vis-01', 'dm-code-vis-02'])

  // a question chip of the same topic: back to the questions; the address follows and a reload keeps it
  await page.locator('.ps-chip[data-task^="dm-vis-01"]').first().click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page).toHaveURL(/#course=dm&topic=vis-01&q=\d+$/)
  await page.reload()
  await expect(page.getByTestId('course-question')).toBeVisible()
  // the old Code tab address of the same task still lands on it, with the solved mark kept
  await page.goto('/#course=dm&code=vis&t=2')
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page.getByTestId('step-title')).toContainText('Data Formats')
  expect(await solved(page)).toEqual(['dm-code-vis-01', 'dm-code-vis-02'])
  done()
})

// one or more written tasks of every chapter, with the libraries the browser has to fetch: seaborn, scikit-learn, SciPy, MiniSom
const RUN = ['dm-code-vis-04', 'dm-code-prep-10', 'dm-code-kmeans-04', 'dm-code-hier-04', 'dm-code-dbscan-04', 'dm-code-dbscan-06', 'dm-code-eval-04', 'dm-code-som-04', 'dm-code-som-06']
test('every chapter passes Check in the browser Python, MiniSom and DBSCAN included', async ({ page }) => {
  test.setTimeout(600_000)
  const done = watchErrors(page)
  // tall: a long question pushes the editor out of view, and it is only made once it is seen
  await page.setViewportSize({ width: 1366, height: 1100 })
  await open(page, address(RUN[0]))
  for (const id of RUN) {
    // a change of the hash only: the Python session stays
    await page.evaluate((hash) => (location.hash = hash), address(id))
    await expect(page).toHaveURL(new RegExp(`&t=${find(id).t}$`))
    await expect(page.getByTestId('dm-code')).toBeVisible()
    await write(page, find(id).task.solution)
    await check(page)
    await expect.poll(() => solved(page), { timeout: 170_000, message: id }).toContain(id)
  }
  done()
})

test('a plot example draws with the imports it has', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await open(page, address('dm-code-som-01'))
  await page.getByTestId('topic-card').getByRole('button', { name: 'Run', exact: true }).first().click()
  await expect(page.getByTestId('topic-card').locator('img').first()).toBeVisible({ timeout: 170_000 })
  await shot(page, 'plot')
  done()
})

test('Open in Lab: the example becomes a Python tab that reads the table itself', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await open(page, '#course=dm&topic=vis-01&code=vis&t=1')
  await page.getByTestId('topic-card').getByRole('button', { name: 'Open in Lab' }).first().click()
  await expect(page.getByTestId('course-page')).toHaveCount(0)
  await expect(page.locator('.cm-content').first()).toContainText('pd.read_csv(open_url(')
  await page.locator('button.btn-run', { hasText: 'Run all' }).click()
  await expect(page.getByRole('cell', { name: 'Retail' }).first()).toBeVisible({ timeout: 170_000 })
  done()
})

test('a phone: the task fits, the example is behind its button', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  for (const id of ['dm-code-vis-02', 'dm-code-kmeans-05']) {
    await open(page, address(id))
    await expect(task(page)).toBeVisible()
    await expect(page.getByTestId('dm-code-phone')).toBeVisible()
    await expect(page.getByTestId('topic-card')).toBeHidden()
    await page.getByTestId('show-example').click()
    await expect(page.getByTestId('topic-card')).toBeVisible()
    await page.getByTestId('show-example').click()
    await shot(page, `phone-${id}`)
    expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll<HTMLElement>('.dc-main, .ps-task')].map((e) => e.scrollWidth - e.clientWidth))), id).toBe(0)
  }
  done()
})
