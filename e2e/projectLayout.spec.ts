// Layout and understanding (part 1) on the invented bike stand: stages fold on a move and what was opened by hand stays, the
// colour of the stages is chosen under "Aa" and kept, the pages fit 1920 to 375 px in light and dark. PROJECT_OUT keeps pictures.
import { expect, test, type Page } from '@playwright/test'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const open = async (page: Page) => {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await expect(page.getByTestId('project-origin')).toBeVisible()
}
const rule = (page: Page) => page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
const fold = (page: Page, n: number) => page.getByTestId(`fold-${n}`)
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test('a move folds the stages before it, what was opened by hand stays open', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await rule(page)
  for (const n of [1, 2, 3, 4]) await expect(fold(page, n)).toHaveAttribute('aria-expanded', 'true')
  await page.mouse.wheel(0, 1500) // scrolling folds nothing
  await expect(fold(page, 1)).toHaveAttribute('aria-expanded', 'true')
  await page.getByTestId('stage-3').click()
  await expect(fold(page, 1)).toHaveAttribute('aria-expanded', 'false')
  await expect(fold(page, 2)).toHaveAttribute('aria-expanded', 'false')
  await expect(fold(page, 3)).toHaveAttribute('aria-expanded', 'true')
  await fold(page, 1).click() // opened by hand
  await page.getByTestId('stage-5').click()
  await expect(fold(page, 3)).toHaveAttribute('aria-expanded', 'false')
  await expect(fold(page, 1)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('export-more')).not.toHaveAttribute('open')
  done()
})

test('the colour of the stages is chosen under Aa and kept', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await rule(page)
  const colour = () => page.locator('.tp-root').evaluate((e) => e.style.getPropertyValue('--tp-stage-hex'))
  expect((await colour()).toLowerCase()).toBe('#3f5b8c')
  await page.getByRole('button', { name: 'Appearance' }).click()
  await page.getByTestId('stage-color-sea').click()
  await page.getByTestId('stage-strength-22').click()
  await expect(page.getByTestId('focus-step5')).toBeChecked()
  await page.getByTestId('focus-step5').uncheck()
  expect((await colour()).toLowerCase()).toBe('#0f6e7c')
  await page.reload()
  await expect(page.locator('.tp-root')).toHaveAttribute('data-strength', '22')
  await page.getByRole('button', { name: 'Appearance' }).click()
  await expect(page.getByTestId('focus-step5')).not.toBeChecked()
  expect((await colour()).toLowerCase()).toBe('#0f6e7c')
  done()
})

for (const width of [1920, 1440, 1280, 375] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`the first page and a rule fit: ${width} px, ${scheme}`, async ({ page }) => {
      const done = watchErrors(page)
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/#project=kayaks&step=tables')
      await expect(page.getByTestId('project-origin')).toBeVisible()
      const fits = () => page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)
      await expect(page.getByTestId('all-links')).toBeVisible()
      expect(await fits()).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${OUT}/layout-start-${width}-${scheme}.png` })
      await page.goto('/#project=kayaks&step=status')
      await page.getByTestId('project-guess').locator('.tp-quizfold > summary').click()
      await expect(page.getByTestId('command-rows').or(page.getByTestId('command-show'))).toBeVisible()
      expect(await fits()).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${OUT}/layout-rule-${width}-${scheme}.png` })
      done()
    })
