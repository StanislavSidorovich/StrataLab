// The Code tab of the Data Mining course page, on the production build, with the sample chapter (the flag
// `stratalab.dm-code-sample`): no tab without tasks, the tab and its address, the students table read from the site,
// Check on a written and on a broken-to-fix task, progress after a reload, and a phone. Needs public/pyodide.
// SHOTS=<folder> keeps screenshots.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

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
async function open(page: Page, hash: string, sample: boolean) {
  await page.addInitScript((on) => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    if (on) localStorage.setItem('stratalab.dm-code-sample', '1')
  }, sample)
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

test('without tasks there is no Code tab, and an address that asks for it shows the topic', async ({ page }) => {
  const done = watchErrors(page)
  await open(page, '#course=dm&topic=intro-01&code=intro', false) // the introduction has no code tasks
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await expect(page.getByTestId('tab-code')).toHaveCount(0)
  await expect(page.getByTestId('dm-code')).toHaveCount(0)
  done()
})

test('the Code tab: run an example, solve both tasks, keep the progress', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page, '#course=dm&topic=vis-01', true)
  await page.getByTestId('tab-code').click()
  await expect(page).toHaveURL(/#course=dm&topic=vis-01&code=vis&t=1$/)
  await expect(page.getByTestId('dm-code-label')).toHaveText('Hands-on: how it is done in Python (not asked on the exam)')

  // the example reads the site's table
  const card = page.getByTestId('topic-card')
  await card.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(card.getByText('(651, 33)')).toBeVisible({ timeout: 170_000 })
  await shot(page, 'code-1')

  await write(page, 't = pd.DataFrame({"age": [15, 16, 17], "grade": [10, 12, 8]})\nt.shape')
  await check(page)
  await expect(task(page).getByText(/Correct|Right/i).first()).toBeVisible({ timeout: 170_000 })

  await page.keyboard.press('Alt+ArrowRight')
  await expect(page).toHaveURL(/&t=2$/)
  // the broken code is in the cell, and Check says what it does
  await expect(task(page).locator('.cm-content')).toContainText('> 15 and t')
  await check(page)
  await expect(task(page).getByText(/ValueError/).first()).toBeVisible()
  await write(page, 't = pd.DataFrame({"age": [15, 16, 17], "grade": [10, 12, 8]})\nt[(t["age"] > 15) & (t["grade"] >= 10)]')
  await check(page)
  await expect(task(page).getByText(/Why|binds tighter/i).first()).toBeVisible()
  await shot(page, 'code-2')

  await page.reload()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page).toHaveURL(/&code=vis&t=2$/)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-code.v1') ?? '{}').solved)).toEqual(['dm-code-sample-01', 'dm-code-sample-02'])

  await page.getByTestId('tab-questions').click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  done()
})

test('Open in Lab: the example becomes a Python tab that reads the table itself', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await open(page, '#course=dm&topic=vis-01&code=vis&t=1', true)
  await page.getByTestId('topic-card').getByRole('button', { name: 'Open in Lab' }).click()
  await expect(page.getByTestId('course-page')).toHaveCount(0)
  await expect(page.locator('.cm-content').first()).toContainText('pd.read_csv(open_url(')
  await page.locator('button.btn-run', { hasText: 'Run all' }).click()
  await expect(page.getByText('(651, 33)').first()).toBeVisible({ timeout: 170_000 })
  done()
})

test('a phone: the task fits, the example is behind its button', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await open(page, '#course=dm&topic=vis-01&code=vis&t=2', true)
  await expect(task(page).locator('.cm-content')).toBeVisible()
  await expect(page.getByTestId('topic-card')).toBeHidden()
  await page.getByTestId('show-example').click()
  await expect(page.getByTestId('topic-card')).toBeVisible()
  await page.getByTestId('show-example').click()
  await shot(page, 'phone')
  expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll<HTMLElement>('.dc-main, .ps-task')].map((e) => e.scrollWidth - e.clientWidth)))).toBe(0)
  done()
})
