// A stage is a card with a head; a press on the map glides to it and the page is never moved on its own. River Kayaks.
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width = 1920) => {
  await page.setViewportSize({ width, height: 950 })
  await page.goto('/#project=kayaks')
  await page.getByTestId('project-steps').getByRole('link').nth(2).click()
  await expect(page.getByTestId('fold-1')).toBeVisible()
}
const root = (page: Page) => page.getByTestId('project-page')
const scrolled = (page: Page) => root(page).evaluate((e) => e.scrollTop)
/** how far the start of a stage stands from its place under what stays at the top */
const off = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => {
  const top = el.getBoundingClientRect().top - el.closest('.tp-root')!.getBoundingClientRect().top
  return Math.abs(top - parseFloat(getComputedStyle(el).scrollMarginTop) * (el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth))
})
const current = (page: Page) => page.getByTestId('project-stages')

for (const [width, scheme] of [[1920, 'light'], [1366, 'dark'], [375, 'light']] as const)
  test(`one stage is one card with its head: ${width} px, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await open(page, width)
    for (const [n, name] of [[1, 'Read the rule'], [2, 'Find the place'], [3, 'List the cases'], [4, 'Choose the tool']] as const) {
      await expect(page.getByTestId(`fold-${n}`)).toContainText(name)
      await expect(page.locator(`[data-fold="${n}"]`)).toHaveCSS('border-top-style', 'solid')
    }
    await expect(page.locator('[data-fold="1"] .tp-place')).toHaveCount(0)
    await expect(page.locator('.tp-codecard .tp-code-head')).toContainText('Write it')
    expect(await root(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  })

for (const reduced of [false, true])
  test(`a press on the map and on "Continue" lands under the header${reduced ? ', at once with reduce motion' : ''}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await open(page)
    await page.getByTestId('stage-3').click()
    if (reduced) expect(await off(page, '[data-fold="3"]')).toBeLessThan(8)
    else await expect.poll(() => off(page, '[data-fold="3"]')).toBeLessThan(8)
    await page.getByTestId('continue-write').scrollIntoViewIfNeeded()
    await page.getByTestId('continue-write').click()
    await expect.poll(() => off(page, '.tp-codecard')).toBeLessThan(8)
    await expect(current(page)).toHaveAttribute('data-current', '5')
    await expect(page.getByTestId('project-check')).toBeInViewport()
  })

test('the map follows a page scrolled by hand, and the page stays where the hand left it', async ({ page }) => {
  await open(page)
  await page.mouse.move(960, 600)
  // just short of the start of stage 3: nothing carries the page further
  const to = await page.locator('[data-fold="3"]').evaluate((el) => el.getBoundingClientRect().top - el.closest('.tp-root')!.getBoundingClientRect().top - 130)
  await page.mouse.wheel(0, to)
  await expect(current(page)).toHaveAttribute('data-current', '3')
  await page.waitForTimeout(300)
  const at = await scrolled(page)
  await page.waitForTimeout(900)
  expect(await scrolled(page)).toBe(at)
  await page.mouse.wheel(0, -5000)
  await expect(current(page)).toHaveAttribute('data-current', '1')
})

test('progress and the colours kept by the version before are read as they are', async ({ page }) => {
  const kept = { 'only-in': { folded: [1], level: 'blank', draft: '-- my old draft' } }
  await page.addInitScript((value) => {
    localStorage.setItem('stratalab.project-kayaks.v1', value)
    localStorage.setItem('stratalab.project-code.v1', 'grey')
  }, JSON.stringify(kept))
  await open(page)
  await expect(page.getByTestId('fold-1')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('code-theme')).toHaveValue('grey')
  await page.getByTestId('stage-5').click()
  await expect(page.locator('.tp-editor .cm-content')).toContainText('-- my old draft')
})
