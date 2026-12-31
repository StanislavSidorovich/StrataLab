// The code side of a Data Mining study card (v0.173.0): the topic's example from the Code tab, "Your turn" into the Code tab
// and Back, the Code rows of the right column, and the phone's "Show theory card". SHOTS=<dir> saves screenshots.
// Fails on any console or page error.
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
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const card = (page: Page) => page.getByTestId('course-card')

test('the card shows the example with notes; Your turn opens the first Write task and Back returns', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=kmeans-01')
  await expect(page.getByTestId('card-code')).toContainText('In Python')
  await expect(page.getByTestId('card-code')).toContainText('Fit K-Means')
  await expect(card(page).locator('.ac-note').first()).toBeVisible()
  await expect(page.getByTestId('card-code')).toContainText('You will see:')
  // the topic opens on its first Code task, but the card stays at its first line: the theory is read first
  await expect(page.getByTestId('dm-code')).toBeVisible()
  const scrolled = () => page.getByTestId('topic-card').evaluate((e) => e.scrollTop)
  await page.waitForTimeout(500)
  expect(await scrolled()).toBe(0)
  // on to a question: the way into Code and Back starts from there
  await page.getByTestId('step-next').click()
  await expect(page.getByTestId('course-question')).toBeVisible()
  const question = await page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')
  await page.getByTestId('your-turn').click()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page.locator('.ps-chip[aria-current="step"]')).toHaveAttribute('data-task', 'dm-code-kmeans-01')
  await expect(page).toHaveURL(/#course=dm&topic=kmeans-01&code=clust&t=\d+$/)
  // a Code task the learner picks scrolls the card to its Python part
  await expect.poll(scrolled).toBeGreaterThan(0)
  await page.goBack()
  await expect(card(page)).toBeVisible()
  await expect(page.locator('.ps-chip[aria-current="step"]')).toHaveAttribute('data-task', question!)
  // and again: the same way in
  await page.getByTestId('your-turn').click()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  done()
})

test('a topic without Code tasks has no button; Theory only keeps both', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&topic=intro-01')
  await expect(card(page)).toBeVisible()
  await expect(page.getByTestId('card-code')).toHaveCount(0)
  await expect(page.getByTestId('your-turn')).toHaveCount(0)
  await expect(page.getByTestId('code-row')).toHaveCount(0)
  // Theory only: the example stays, and Your turn brings the tasks back
  await page.goto('/#course=dm&topic=prep-11')
  await page.getByTestId('theory-only').click()
  await expect(page.getByTestId('card-code')).toBeVisible()
  await expect(page.getByTestId('code-row')).toHaveCount(0)
  await page.getByTestId('your-turn').click()
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(page.getByTestId('theory-only')).toHaveAttribute('aria-pressed', 'false')
  done()
})

test('a phone: Show theory card; a long line wraps under itself, nothing scrolls sideways', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#course=dm&topic=dbscan-01')
  await expect(page.getByTestId('show-example')).toHaveText('Show theory card')
  await page.getByTestId('show-example').click()
  await expect(page.getByTestId('show-example')).toHaveText('Hide theory card')
  const grid = card(page).locator('.ac-grid')
  await expect(grid).toBeVisible()
  // every line of the example is inside the block (until v0.214.0 a long one ran off to the side)
  const cut = await grid.evaluate((g) => Math.max(g.scrollWidth - g.clientWidth, ...[...g.querySelectorAll('.ac-code')].map((c) => c.getBoundingClientRect().right - g.getBoundingClientRect().right)))
  expect(cut).toBeLessThanOrEqual(0)
  // and what wraps is indented under its own line
  expect(await grid.locator('.ac-code').first().evaluate((c) => parseFloat(getComputedStyle(c).textIndent))).toBeLessThan(0)
  const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll<HTMLElement>('.dc-main, .ps-head, .ps-card')].map((e) => e.scrollWidth - e.clientWidth)))
  expect(over).toBeLessThanOrEqual(0)
  done()
})

test('screenshots', async ({ page }) => {
  const dir = process.env.SHOTS
  test.skip(!dir, 'SHOTS is not set')
  mkdirSync(dir!, { recursive: true })
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const topic of ['kmeans-01', 'dbscan-01', 'prep-03']) {
      for (const [width, height] of [[1366, 768], [375, 800]]) {
        await page.setViewportSize({ width, height })
        await page.goto(`/#course=dm&topic=${topic}`)
        await page.reload()
        await expect(page.getByTestId('task-groups')).toBeVisible()
        if (width < 768) await page.getByTestId('show-example').click()
        await expect(page.getByTestId('card-code')).toBeAttached()
        const name = `${dir}/${topic}-${width}-${theme}`
        await page.screenshot({ path: `${name}.png` })
        await page.getByTestId('card-code').scrollIntoViewIfNeeded()
        await page.getByTestId('card-code').evaluate((e) => e.scrollIntoView({ block: 'start' }))
        await page.screenshot({ path: `${name}-code.png` })
        if (topic === 'dbscan-01') {
          await page.getByTestId('card-figure').evaluate((e) => e.scrollIntoView({ block: 'start' }))
          await page.screenshot({ path: `${name}-figure.png` })
        }
      }
    }
  }
})
