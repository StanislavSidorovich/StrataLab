// The rail of the Data Mining page shows the structure of the section you are in (v0.163.0): chapters and topics (study), the Whole
// project's overview and stages (project), the calculation generators (calc). Chromium; run with E2E_PORT=4823.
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
  await page.screenshot({ path: `${dir}/${name}.png` })
}
const seen = (page: Page) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
const mode = (page: Page) => page.getByTestId('dm-rail')

test('desktop: study shows chapters and two plain links; project and calculation each show only their own rows; back goes to Topics', async ({ page }) => {
  const done = watchErrors(page)
  await seen(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm')
  await expect(mode(page)).toHaveAttribute('data-mode', 'study')
  await expect(page.getByTestId('dm-rail-chapter')).toHaveCount(9)
  await expect(page.getByTestId('dm-rail-calc')).toBeVisible()
  await expect(page.getByTestId('dm-rail-project')).toBeVisible()
  await expect(page.getByTestId('dm-rail-project-note')).toContainText('One dataset, six stages, end to end')
  await expect(page.getByTestId('dm-rail-stage')).toHaveCount(0)
  await expect(page.getByTestId('dm-rail-mix')).toBeVisible()
  await expect(page.getByTestId('course-verify')).toHaveAttribute('href', '/for-teachers/#verify-dm')
  await expect(page.getByTestId('course-verify')).toHaveAttribute('target', '_blank')
  await shot(page, 'rail-study-1366')

  // study -> calculation
  await page.getByTestId('dm-rail-calc').click()
  await expect(page).toHaveURL(/#course=dm&gen=all$/)
  await expect(mode(page)).toHaveAttribute('data-mode', 'calc')
  await expect(page.getByTestId('dm-rail-gen')).toHaveCount(6)
  await expect(page.getByTestId('dm-rail-chapter')).toHaveCount(0)
  await expect(page.getByTestId('dm-rail-calc-all')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('dm-rail-mock')).toBeVisible()
  await expect(page.getByTestId('dm-rail-mix')).toBeVisible()
  await shot(page, 'rail-calc-list-1366')
  // a generator from the rail is lit; the address with a seed keeps the mode
  await page.locator('[data-testid="dm-rail-gen"][data-gen="assoc-rule"]').click()
  await expect(mode(page)).toHaveAttribute('data-mode', 'calc')
  await expect(page.locator('[data-testid="dm-rail-gen"][data-gen="assoc-rule"]')).toHaveAttribute('aria-current', 'true')
  await shot(page, 'rail-calc-task-1366')
  await page.goto('/#course=dm&gen=lie-factor&seed=7')
  await page.reload()
  await expect(page.locator('[data-testid="dm-rail-gen"][data-gen="lie-factor"]')).toHaveAttribute('aria-current', 'true')
  // an unknown generator: the rail is still the calculation one
  await page.evaluate(() => (location.hash = '#course=dm&gen=nowhere'))
  await expect(mode(page)).toHaveAttribute('data-mode', 'calc')

  // calculation -> topics -> a generator inside a topic stays in study mode with the topic lit
  await page.getByTestId('dm-rail-back').click()
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(mode(page)).toHaveAttribute('data-mode', 'study')
  await page.evaluate(() => (location.hash = '#course=dm&topic=prep-08&gen=scaling'))
  await expect(mode(page)).toHaveAttribute('data-mode', 'study')
  await expect(page.locator('[data-topic-id="prep-08"]')).toHaveAttribute('aria-current', 'true')

  // topics -> project, back with the browser keeps the right mode
  await page.evaluate(() => (location.hash = '#course=dm'))
  await page.getByTestId('dm-rail-project').click()
  await expect(page).toHaveURL(/#project=dm$/)
  await expect(mode(page)).toHaveAttribute('data-mode', 'project')
  await expect(page.getByTestId('dm-rail-stage')).toHaveCount(6)
  await expect(page.getByTestId('dm-rail-chapter')).toHaveCount(0)
  await expect(page.getByTestId('dm-rail-project-home')).toHaveAttribute('aria-current', 'true')
  await shot(page, 'rail-project-home-1366')
  await page.getByTestId('dm-rail-stage').nth(1).click()
  await expect(mode(page)).toHaveAttribute('data-mode', 'project')
  await expect(page.getByTestId('dm-rail-stage').nth(1)).toHaveAttribute('aria-current', 'true')
  await shot(page, 'rail-project-stage-1366')
  await page.goBack()
  await expect(page.getByTestId('dm-rail-project-home')).toHaveAttribute('aria-current', 'true')
  await page.goBack()
  await expect(mode(page)).toHaveAttribute('data-mode', 'study')
  // an unknown stage: the warning shows and the rail is the project one
  await page.evaluate(() => (location.hash = '#course=dm&project=nowhere'))
  await expect(page.getByTestId('course-unknown')).toContainText('nowhere')
  await expect(mode(page)).toHaveAttribute('data-mode', 'project')
  // a chapter test and the several-chapter chooser are study
  await page.evaluate(() => (location.hash = '#course=dm&test=pick'))
  await expect(mode(page)).toHaveAttribute('data-mode', 'study')
  done()
})

test('phone 375 px: the select offers the mode\'s items and a switch', async ({ page }) => {
  const done = watchErrors(page)
  await seen(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/#course=dm')
  const sel = page.getByTestId('dm-select')
  await expect(mode(page)).toBeHidden()
  await expect(sel.locator('option[value="switch:calc"]')).toHaveCount(1)
  await expect(sel.locator('option[value="switch:project"]')).toHaveCount(1)
  await shot(page, 'select-study-375')
  await sel.selectOption('switch:calc')
  await expect(page).toHaveURL(/gen=all$/)
  await expect(sel).toHaveValue('gen:all')
  await expect(sel.locator('option[value^="gen:"]')).toHaveCount(7)
  await expect(sel.locator('option[value="switch:topics"]')).toHaveCount(1)
  await shot(page, 'select-calc-375')
  await sel.selectOption('gen:som-update')
  await expect(page).toHaveURL(/gen=som-update/)
  await expect(sel).toHaveValue('gen:som-update')
  await sel.selectOption('switch:project')
  await expect(page).toHaveURL(/#project=dm$/)
  await expect(sel).toHaveValue('project:')
  await expect(sel.locator('option[value^="project:"]')).toHaveCount(7)
  await shot(page, 'select-project-375')
  await sel.selectOption('switch:topics')
  await expect(page).toHaveURL(/#course=dm$/)
  await expect(sel).toHaveValue('')
  done()
})
