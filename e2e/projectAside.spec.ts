import { expect, test } from '@playwright/test'

// Beside the code of a rule: the skeleton and the picture of the tables (src/ui/project/TableMap.tsx), and the tabs in groups.
test('the tables of a rule beside the code: the alias at the cursor is marked, the choice is kept, Model gets a link', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1500, height: 900 })
  await page.goto('/#project=kayaks&step=price')
  await page.getByTestId('level-blank').click()
  await expect(page.getByTestId('table-map')).toHaveCount(0)
  await page.getByTestId('tables-toggle').click()
  const map = page.getByTestId('project-side').getByTestId('table-map')
  await expect(map.locator('[data-box="inserted"]')).toBeVisible()
  await expect(map.locator('[data-box="rentals"]')).toContainText('kayak_id FK')
  await expect(map.getByTestId('open-in-model')).toHaveAttribute('href', /^https:\/\/model\.quaera\.app\/#sql=/)

  const editor = page.locator('.tp-editor .cm-content')
  await editor.click()
  await editor.fill('SELECT 1 FROM inserted i JOIN kayaks k ON k.kayak_id = i.kayak_id')
  await page.keyboard.press('End')
  await expect(map.locator('[data-box="inserted"]')).toHaveAttribute('data-lit', 'true')
  await expect(map.locator('[data-box="inserted"] li[data-lit]')).toContainText('kayak_id')

  // Enter goes one level in after BEGIN and "("
  await editor.fill('')
  await page.keyboard.type('BEGIN')
  // the list of names offers the very word just typed: Enter still starts a line (the list takes keys only 75 ms after it opens)
  await expect(page.locator('.cm-tooltip-autocomplete')).toBeVisible()
  await page.waitForTimeout(200)
  await page.keyboard.press('Enter')
  await page.keyboard.type('IF (')
  await page.keyboard.press('Enter')
  await page.keyboard.type('1')
  expect((await editor.locator('.cm-line').allTextContents()).slice(0, 3)).toEqual(['BEGIN', '  IF (', '    1'])
  await expect(editor.locator('.tp-guides')).not.toHaveCount(0)

  await page.reload()
  await expect(page.getByTestId('tables-toggle')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('skeleton-toggle').click()
  await expect(page.getByTestId('project-outline')).toBeVisible()
  await expect(page.getByTestId('table-map')).toHaveCount(0)
  await page.getByTestId('skeleton-toggle').click()
  await expect(page.getByTestId('project-outline')).toHaveCount(0)

  // a phone: one column, over the code
  await page.setViewportSize({ width: 375, height: 800 })
  await page.getByTestId('tables-toggle').click()
  await expect(page.getByTestId('table-map').getByTestId('diagram')).toHaveAttribute('data-layout', 'stack')
  expect(await page.locator('.tp-root').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

test('the tabs: three kinds of step, the last introduction leads into rule 1', async ({ page }) => {
  await page.goto('/#project=kayaks&step=data')
  await expect(page.getByTestId('project-steps').locator('[data-group="start"] li')).toHaveCount(2)
  await expect(page.getByTestId('rules-done')).toHaveText('0 of 6 done')
  await expect(page.locator('[data-group="finish"]')).toHaveCount(0)
  await page.getByRole('link', { name: /^Start rule 1:/ }).click()
  await expect(page.locator('.tp-h')).toContainText('Rule 1 of 6')
})

test('progress kept by the version before opens with its draft and level, on that rule', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('stratalab.project-kayaks.v1', JSON.stringify({ price: { level: 'blank', draft: '-- my own draft' } })))
  await page.goto('/#project=kayaks')
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', 'price')
  await expect(page.getByTestId('level-blank')).toHaveAttribute('aria-pressed', 'true')
  // below the fold the editor is not made yet: the draft stands there as plain text until the card is scrolled to
  await page.locator('.tp-editor').scrollIntoViewIfNeeded()
  await expect(page.locator('.tp-editor .cm-content')).toContainText('-- my own draft')
})
