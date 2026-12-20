// The Whole project path as its own entry point (`#project=dm`): the address, the Courses menu item, the project's home (head and
// stage list first), the old long address still working, odd addresses, no storage, a phone width; and a deep link on a first
// visit that is not covered by the Welcome dialog. Chromium; run with E2E_PORT=4822 so other sessions' servers stay alone.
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
const welcome = (page: Page) => page.getByRole('dialog', { name: /Welcome to Quaera Lab/ })
const seen = (page: Page) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))

test('the menu item opens the project home: head and stages first, a second click adds no history entry', async ({ page }) => {
  const done = watchErrors(page)
  await seen(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  const item = page.getByRole('menuitem', { name: /^Whole project: from raw data to an answer/ })
  await expect(item).toBeVisible()
  await expect(page.getByRole('menuitem', { name: /^Study cards and questions: Data Mining/ })).toBeVisible()
  await item.click()
  await expect(page).toHaveURL(/#project=dm$/)
  await expect(page.getByTestId('project-home')).toBeVisible()
  await expect(page.getByTestId('project-question')).toContainText('Which groups of customers are there')
  await expect(page.getByTestId('project-strip')).toContainText('what we get')
  await expect(page.getByTestId('project-stage-list').locator('a')).toHaveCount(6)
  // the rail shows the project's own structure (v0.163.0); the theory chapters are one click away behind "Topics"
  await expect(page.getByTestId('dm-rail')).toHaveAttribute('data-mode', 'project')
  await expect(page.getByTestId('dm-rail-stage')).toHaveCount(6)
  await expect(page.getByTestId('dm-rail-back')).toBeVisible()
  await expect(page.getByTestId('project-head')).toHaveCount(0)
  await shot(page, 'project-home-1366')
  const before = await page.evaluate(() => history.length)
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Whole project: from raw data to an answer/ }).click()
  expect(await page.evaluate(() => history.length)).toBe(before)
  // a stage from the list: the old long address, the project head
  await page.keyboard.press('Escape')
  await page.getByTestId('project-stage-list').locator('a[data-stage="clean"]').click()
  await expect(page).toHaveURL(/#course=dm&project=clean/)
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'clean')
  // the rail goes back to the home
  await page.getByTestId('dm-rail-project-home').click()
  await expect(page).toHaveURL(/#project=dm$/)
  await expect(page.getByTestId('project-home')).toBeVisible()
  done()
})

test('addresses: a stage and a task, an unknown stage, a task out of range, and the old address', async ({ page }) => {
  const done = watchErrors(page)
  await seen(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#project=dm&stage=scale&t=2')
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'scale')
  await page.goto('/#project=dm&stage=nowhere&t=999')
  await page.reload()
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'explore')
  await page.goto('/#project=dm&stage=clean&t=999')
  await page.reload()
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'clean')
  await page.goto('/#project=dm&stage=%00%20bad')
  await page.reload()
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'explore')
  // the long address of the chapter keeps working
  await page.goto('/#course=dm&project=kmeans&t=1')
  await page.reload()
  await expect(page.getByTestId('project-head')).toHaveAttribute('data-stage', 'kmeans')
  // a course that does not exist is no page
  await page.goto('/#project=nope')
  await expect(page.getByTestId('course-page')).toHaveCount(0)
  done()
})

test('storage that throws: the project home still opens', async ({ page }) => {
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    Storage.prototype.getItem = boom
    Storage.prototype.setItem = boom
    Storage.prototype.removeItem = boom
  })
  await page.goto('/#project=dm')
  await expect(page.getByTestId('project-home')).toBeVisible()
  await expect(page.getByTestId('project-stage-list').locator('a')).toHaveCount(6)
  await expect(welcome(page)).toHaveCount(0)
})

test('a phone: the stage list is readable and nothing runs off the screen', async ({ page }) => {
  const done = watchErrors(page)
  await seen(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#project=dm')
  await expect(page.getByTestId('project-home')).toBeVisible()
  const list = page.getByTestId('project-stage-list')
  await expect(list.locator('a')).toHaveCount(6)
  await expect(list.locator('a').nth(5)).toContainText('Profiles and the answer')
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(over).toBeLessThanOrEqual(0)
  const box = await list.locator('a').first().boundingBox()
  expect(box!.width).toBeGreaterThan(300)
  await shot(page, 'project-home-390')
  done()
})

test('a deep link on a first visit has no Welcome over it', async ({ page }) => {
  // no welcome-seen key: a first visit
  for (const hash of ['#project=dm', '#course=dm', '#course=dm&project=clean&t=1']) {
    await page.goto('/' + hash)
    await page.reload()
    await expect(page.getByTestId('course-page')).toBeVisible()
    await expect(welcome(page)).toHaveCount(0)
  }
  // and the bare address still gets its Welcome on a first visit
  await page.goto('/')
  await page.evaluate(() => localStorage.removeItem('stratalab.welcome-seen'))
  await page.reload()
  await expect(welcome(page)).toBeVisible()
})
