// The direct link to the guide "Load your course script into the T-SQL tab" (src/core/guideLink.ts): a first visit
// opens the workbench with the guide on top (no welcome), the address loses its #guide= so a reload doesn't reopen it,
// a link followed in an open Lab (hashchange) opens it too, and an unknown guide is ignored. Fails on any page error.
import { expect, test } from '@playwright/test'

const GUIDE = '[role="dialog"][aria-label="Load your course script into the T-SQL tab"]'

test('#guide=course-script opens the guide, once', async ({ page, browserName }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await page.goto('/#guide=course-script')
  const guide = page.locator(GUIDE)
  await expect(guide).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Welcome to Quaera Lab' })).toHaveCount(0)
  await guide.getByText('More details').click()
  await expect(guide.getByText('https://lab.quaera.app/#guide=course-script')).toBeVisible()
  await expect(guide.getByTestId('course-script-copy')).toBeVisible()
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('')
  if (browserName === 'chromium') {
    // the copy button puts the live address on the clipboard
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await guide.getByTestId('course-script-copy').click()
    await expect(guide.getByTestId('course-script-copy')).toHaveText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://lab.quaera.app/#guide=course-script')
    if (process.env.GUIDE_SHOT) await guide.screenshot({ path: process.env.GUIDE_SHOT })
  }

  // a reload doesn't reopen it
  await page.reload()
  await expect(page.locator('.cm-content').first()).toBeVisible()
  await expect(guide).toHaveCount(0)

  // a link followed while Lab is open
  await page.evaluate(() => (location.hash = '#guide=course-script'))
  await expect(guide).toBeVisible()
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('')
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await expect(guide).toHaveCount(0)

  // an unknown guide: nothing opens, the part is dropped
  await page.evaluate(() => (location.hash = '#guide=xyz'))
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('')
  await expect(guide).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
