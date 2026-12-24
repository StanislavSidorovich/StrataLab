// EN / RU on the project page (a file that carries its translation) and the short answer of the defence, on the invented bike
// stand: switching keeps the code, the level, the answers and the result of Check. PROJECT_OUT=<folder> keeps the pictures.
import { expect, test, type Page } from '@playwright/test'
import { tinyBilingual } from '../tests/helpers/tinyBilingual'
import { LEVEL_TRIGGER, tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const open = async (page: Page, file: unknown) => {
  if (!page.url().includes('#project=file')) await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'stand.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
}
const heading = (page: Page) => page.getByTestId('project-page').getByRole('heading', { level: 2 })
const editor = (page: Page) => page.getByTestId('project-page').locator('.tp-editor .cm-content')
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test('English first, Russian on the switch: the work and the answers stay, also after a reload', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  const file = tinyBilingual()
  // an answer written before there was a translation is kept by the Russian question
  await page.goto('/#project=file')
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ 'loan-1': { defence: { 'Почему `INSTEAD OF`?': { text: 'written before' } } } })), `stratalab.project-file.${file.project.id}.v1`)
  await page.reload()
  await open(page, file)

  await expect(page.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.tp-intro')).toHaveText('A bike stand in two steps.')
  await page.getByTestId('project-steps').getByRole('link', { name: /Lend a bike/ }).click()
  await expect(heading(page)).toContainText('Lend a bike')

  await page.getByTestId('level-blank').click()
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(LEVEL_TRIGGER)
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-passed')).toContainText('1 of 1 cases pass')

  const defence = page.getByTestId('project-defence')
  await defence.locator('summary').click()
  const answer = defence.getByRole('textbox')
  await expect(answer).toHaveValue('written before')
  await answer.fill('Because the bad rows never get in.')
  await defence.getByRole('button', { name: 'Show the sample answer' }).click()
  await expect(page.getByTestId('defence-short')).toContainText('The trigger writes the good rows itself.')
  await expect(page.getByTestId('defence-full')).toHaveCount(0)
  await defence.getByRole('button', { name: 'More' }).click()
  await expect(page.getByTestId('defence-full')).toContainText('Only the good rows are written.')

  const address = page.url()
  await page.getByTestId('lang-ru').click()
  await expect(heading(page)).toContainText('Выдача велосипеда')
  await expect(heading(page).locator('[lang="ru"]')).toHaveCount(1)
  expect(page.url()).toBe(address)
  await expect(page.getByTestId('level-blank')).toHaveAttribute('aria-pressed', 'true')
  await expect(editor(page)).toContainText('WHERE b.broken = 0')
  await expect(page.getByTestId('project-passed')).toContainText('1 of 1 cases pass')
  await expect(page.getByTestId('project-cases')).toContainText('две хорошие строки')
  await expect(answer).toHaveValue('Because the bad rows never get in.')
  await expect(page.getByTestId('defence-short')).toContainText('Триггер сам записывает хорошие строки.')
  await expect(page.getByTestId('defence-full')).toContainText('Записываются только хорошие строки.')
  await expect(defence.locator('label')).toContainText('Почему')
  // the names of the parts in the review follow too
  await page.getByTestId('project-review').click()
  await expect(page.getByTestId('review-parts')).toContainText('Когда выполняется код?')
  await page.getByTestId('lang-en').click()
  await expect(page.getByTestId('review-parts')).toContainText('When does the code run?')
  await expect(heading(page)).toContainText('Lend a bike')
  await expect(page.locator('[data-testid="project-page"] [lang="ru"]')).toHaveCount(0)
  await expect(answer).toHaveValue('Because the bad rows never get in.')

  await page.getByTestId('lang-ru').click()
  await page.reload()
  await expect(page.getByTestId('lang-ru')).toHaveAttribute('aria-pressed', 'true')
  await expect(heading(page)).toContainText('Выдача велосипеда')
  // the editor is made when it comes near the screen
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await expect(editor(page)).toContainText('WHERE b.broken = 0')
  await defence.locator('summary').click()
  await expect(answer).toHaveValue('Because the bad rows never get in.')
  await expect(page.getByTestId('defence-full')).toBeVisible()

  await page.setViewportSize({ width: 375, height: 800 })
  await expect(page.getByTestId('project-lang')).toBeInViewport()
  expect(await page.locator('.tp-root').evaluate((e) => e.scrollWidth - e.clientWidth), 'nothing sticks out to the side').toBeLessThanOrEqual(1)
  await page.screenshot({ path: `${OUT}/lang-375.png` })
  done()
})

test('a file without a translation and River Kayaks have no switch', async ({ page }) => {
  const done = watchErrors(page)
  await open(page, tinyLevels())
  await expect(heading(page)).toContainText('The bike stand')
  await expect(page.getByTestId('project-lang')).toHaveCount(0)
  await page.goto('/#project=kayaks')
  await expect(page.getByTestId('project-page')).toBeVisible()
  await expect(page.getByTestId('project-lang')).toHaveCount(0)
  done()
})

test('blocked storage: English, the switch still works', async ({ page }) => {
  await page.addInitScript(() => {
    for (const m of ['getItem', 'setItem', 'removeItem'] as const) Storage.prototype[m] = () => { throw new DOMException('blocked', 'SecurityError') }
  })
  await open(page, tinyBilingual())
  await expect(page.locator('.tp-intro')).toHaveText('A bike stand in two steps.')
  await page.getByTestId('lang-ru').click()
  await expect(page.locator('.tp-intro')).toHaveText('Стоянка велосипедов в два шага.')
})

test('no room for the file: it says so and stays open', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'stratalab.project-file.v1') throw new DOMException('full', 'QuotaExceededError')
      set.call(this, key, value)
    }
  })
  await open(page, tinyBilingual())
  await expect(page.getByTestId('project-memory')).toContainText('not enough room')
  await expect(page.locator('.tp-intro')).toHaveText('A bike stand in two steps.')
})
