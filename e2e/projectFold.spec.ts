// Stages 1 to 4 of a step fold to a line each (src/ui/project/Stages.tsx), on the invented bike stand.
import { expect, test, type Page } from '@playwright/test'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const open = async (page: Page) => {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
}
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const line = (page: Page, n: number) => page.getByTestId(`fold-${n}`)

for (const [width, scheme] of [[1500, 'light'], [375, 'dark']] as const)
  test(`stages fold, stay folded after a reload, and the map opens them: ${width} px, ${scheme}`, async ({ page }) => {
    const done = watchErrors(page)
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    for (const n of [1, 2, 3, 4]) await expect(line(page, n)).toHaveAttribute('aria-expanded', 'true')

    // the ticks of Guess first survive a fold
    await page.getByTestId('project-guess').locator('.tp-quizfold > summary').click()
    await page.getByTestId('project-guess').getByRole('checkbox').first().check()
    await line(page, 3).press('Enter')
    await expect(line(page, 3)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('project-guess')).toBeHidden()
    await line(page, 3).press('Space')
    await expect(page.getByTestId('project-guess').getByRole('checkbox').first()).toBeChecked()

    await page.getByTestId('fold-all').click()
    await expect(page.getByTestId('fold-all')).toHaveText('Unfold all')
    for (const n of [1, 2, 3, 4]) await expect(line(page, n)).toHaveAttribute('aria-expanded', 'false')
    await expect(line(page, 3)).toContainText('1 case')
    await expect(page.getByRole('region', { name: 'Your trigger' })).toBeVisible()
    await page.reload()
    await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
    for (const n of [1, 2, 3, 4]) await expect(line(page, n)).toHaveAttribute('aria-expanded', 'false')

    await page.getByTestId('stage-2').click()
    await expect(line(page, 2)).toHaveAttribute('aria-expanded', 'true')
    await expect(line(page, 2)).toBeInViewport()
    await expect(line(page, 1)).toHaveAttribute('aria-expanded', 'false')
    await page.getByTestId('fold-all').click()
    await expect(line(page, 1)).toHaveAttribute('aria-expanded', 'false')
    await page.getByTestId('fold-all').click()
    await expect(line(page, 1)).toHaveAttribute('aria-expanded', 'true')
    expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    done()
  })

test('a failed Check is said on the folded line of the cases, which stays folded and leads to the first failed one', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await open(page)
  await line(page, 3).click()
  await page.getByTestId('level-blank').click()
  const editor = page.locator('.tp-editor .cm-content')
  await editor.click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(tinyLevels().project.steps[1].wrong![0].sql[0])
  await page.keyboard.press('Escape')
  await page.getByTestId('project-check').click()
  await expect(line(page, 3)).toContainText('0 of 1 pass, failed:')
  await expect(line(page, 3)).toHaveAttribute('aria-expanded', 'false')
  await line(page, 3).click()
  await expect(line(page, 3)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.tp-case[data-result="fail"]').first()).toBeInViewport()
  done()
})
