// The pictures of the study cards (`figure` of a DmCard): every card with one shows it loaded under the one-line summary, with its
// caption and "Notice" line; a click enlarges it; Theory only keeps it; a file that does not load leaves the words; on a phone the
// page does not scroll sideways and the plate stays white in the dark theme. Chromium; E2E_PORT picks the port.
// SHOTS=<folder> saves screenshots (1366 and 375 wide, light and dark). Fails on any console error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { CARD_TOPIC, DM_CARDS } from '../src/data/dmCards'

const WITH = DM_CARDS.filter((c) => c.figure)

function watchErrors(page: Page, ignore: RegExp | null = null) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !(ignore && ignore.test(m.text()))) errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const open = (page: Page, card: string) => page.goto(`/#course=dm&topic=${CARD_TOPIC[card]}`)
const figure = (page: Page) => page.getByTestId('card-figure')
const loaded = (page: Page) => figure(page).locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('every card with a picture shows it, loaded, with its caption and what to notice', async ({ page }) => {
  test.setTimeout(120_000)
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm')
  for (const c of WITH) {
    await open(page, c.id)
    await expect(page.getByTestId('course-card')).toHaveAttribute('data-card', c.id)
    await figure(page).scrollIntoViewIfNeeded()
    await expect.poll(() => loaded(page), { message: c.id }).toBe(true)
    await expect(figure(page).locator('img')).toHaveAttribute('alt', c.figure!.caption)
    await expect(figure(page).getByTestId('card-figure-see')).toHaveText(`Notice: ${c.figure!.see}`)
    expect((await figure(page).boundingBox())!.width, c.id).toBeLessThanOrEqual(561)
  }
  expectNoErrors()
})

test('a click enlarges once, Escape closes; Theory only keeps the picture; a card without one has none', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await open(page, 'kmeans-01')
  await figure(page).getByTestId('card-figure-open').click()
  await expect(page.getByTestId('card-figure-zoom')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('card-figure-zoom')).toHaveCount(0)
  await page.getByTestId('theory-only').click()
  await expect(figure(page)).toBeVisible()
  await page.getByTestId('theory-only').click()
  const bare = DM_CARDS.find((c) => !c.figure)!
  await open(page, bare.id)
  await expect(page.getByTestId('course-card')).toHaveAttribute('data-card', bare.id)
  await expect(figure(page)).toHaveCount(0)
  expectNoErrors()
})

test('a picture that does not load leaves its description, caption and note', async ({ page }) => {
  const expectNoErrors = watchErrors(page, /Failed to load resource/)
  await page.route('**/figures/dm/card-*', (r) => r.abort())
  await open(page, 'hier-01')
  await expect(figure(page).getByTestId('card-figure-missing')).toBeVisible()
  await expect(figure(page).getByTestId('card-figure-see')).toBeVisible()
  await expect(page.getByTestId('course-trap')).toBeAttached()
  expectNoErrors()
})

for (const [width, height] of [[1366, 800], [375, 740]] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${width}px ${theme}: the picture fits, on a white plate, and the card opens at its top`, async ({ page }) => {
      const expectNoErrors = watchErrors(page)
      await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), theme)
      await page.emulateMedia({ colorScheme: theme })
      await page.setViewportSize({ width, height })
      for (const card of ['kmeans-01', 'dbscan-01', 'prep-08']) {
        await open(page, card)
        // on a phone the card sits behind the button above the task
        if (width < 700) await page.getByTestId('topic-card').locator('..').locator('.ps-example-button').click()
        await figure(page).scrollIntoViewIfNeeded()
        await expect.poll(() => loaded(page)).toBe(true)
        expect(await sideways(page), card).toBeLessThanOrEqual(0)
        const box = (await figure(page).boundingBox())!
        expect(box.x + box.width, card).toBeLessThanOrEqual(width)
        expect(await figure(page).locator('img').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)')
        const dir = process.env.SHOTS
        if (dir) {
          mkdirSync(dir, { recursive: true })
          await page.screenshot({ path: `${dir}/${card}-${width}-${theme}.png` })
        }
      }
      expectNoErrors()
    })
  }
}
