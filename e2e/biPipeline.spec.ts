// "Build the pipeline" of the Business Intelligence course: every level the right way and one wrong way, on a wide screen by
// mouse, on a phone by taps, and by keyboard alone; the ways into the page; a browser that refuses to save. No console error.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { FABRIC_ROWS } from '../src/core/biFabric'
import { BLOCKS, LEVELS, type Arrow, type BlockId } from '../src/core/biPipeline'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.dc-main, .mk-root, .bp-canvas')].map((m) => m.scrollWidth - m.clientWidth)))
const block = (page: Page, id: BlockId) => page.locator(`[data-block="${id}"]`)
const message = (page: Page) => page.getByTestId('bp-message')

type Connect = (page: Page, a: Locator, b: Locator) => Promise<void>
const byClick: Connect = async (_, a, b) => {
  await a.click()
  await b.click()
}
const byTap: Connect = async (_, a, b) => {
  await a.tap()
  await b.tap()
}
const byKey: Connect = async (page, a, b) => {
  await a.focus()
  await page.keyboard.press('Enter')
  await b.focus()
  await page.keyboard.press('Space')
}
async function draw(page: Page, arrows: Arrow[], connect: Connect) {
  for (const [a, b] of arrows) await connect(page, block(page, a), block(page, b))
  await expect(page.locator('.bp-arrow')).toHaveCount(arrows.length)
}
async function run(page: Page, outcome: 'ok' | 'gated' | 'problem') {
  await page.getByTestId('bp-run').click()
  await expect(message(page)).toHaveAttribute('data-outcome', outcome)
}
/** Each level: an order with one arrow left out, then the right one, then the question. */
async function playAll(page: Page, connect: Connect) {
  for (const level of LEVELS) {
    await page.goto(`/#course=bi&build=1&level=${level.n}`)
    await expect(page.locator('[data-block]')).toHaveCount(level.blocks.length)
    const [first, ...rest] = level.solution
    await draw(page, rest, connect)
    await run(page, 'problem')
    await expect(message(page)).toContainText(`Problem at “${BLOCKS[first[1]].name}”`)
    await expect(block(page, first[1])).toHaveAttribute('data-state', 'fail')
    await expect(page.getByTestId('bp-solved')).toHaveCount(0)
    await connect(page, block(page, first[0]), block(page, first[1]))
    await run(page, 'ok')
    await expect(message(page)).toContainText('All loaded')
    await page.getByTestId('bp-tidy').click()
    await expect(page.locator('.bp-arrow')).toHaveCount(level.solution.length)
    if (level.gate) {
      await page.getByTestId('bp-bad').check()
      await run(page, 'gated')
      await expect(message(page)).toContainText('The gate works')
      await expect(block(page, 'fact')).toHaveAttribute('data-state', 'skip')
    }
    await expect(page.getByTestId('bp-solved')).toContainText(level.rule)
    await page.getByTestId('bp-option-1').click()
    await expect(page.locator('.bp-why')).toHaveCount(level.question.options.length)
    expect(await sideways(page), `level ${level.n}`).toBeLessThanOrEqual(1)
  }
}

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test.describe('wide', () => {
  test.use({ viewport: { width: 1536, height: 864 } })

  test('every level, by mouse', async ({ page }) => {
    const clean = watchErrors(page)
    await playAll(page, byClick)
    await page.reload()
    await expect(page.getByTestId('bp-level-3')).toContainText('solved')
    await expect(page.locator('.bp-arrow')).toHaveCount(LEVELS[2].solution.length)
    clean()
  })

  test('the ways in, the list of the course, back and forward', async ({ page }) => {
    const clean = watchErrors(page)
    await page.goto('/#course=bi&theory=ch5&tab=howto')
    await page.locator('.th-panel .bi-build a').click()
    await expect(page).toHaveURL(/#course=bi&build=1&level=2$/)
    await page.goBack()
    await expect(page.getByTestId('theory')).toBeVisible()
    await page.getByTestId('rail-pipeline').click()
    await expect(page.getByTestId('bi-pipeline')).toBeVisible()
    await expect(page.getByTestId('bp-lead')).toHaveAttribute('open', '')
    await page.getByTestId('bp-level-3').click()
    await page.goBack()
    await expect(page).toHaveURL(/#course=bi&build=1$/)
    await page.goForward()
    await expect(page.locator('[data-block]')).toHaveCount(10)
    await page.goto('/#course=bi&theory=sprint')
    await page.getByTestId('sprint-pipeline').click()
    await expect(page.getByTestId('bi-pipeline')).toBeVisible()
    await page.getByRole('button', { name: 'Close the theory' }).click()
    await expect(page.getByTestId('bi-pipeline')).toHaveCount(0)
    clean()
  })

  test('drag, remove, a loop, help in steps and start over', async ({ page }) => {
    const clean = watchErrors(page)
    await page.goto('/#course=bi&build=1&level=1')
    await page.locator('[data-block=clearDw]').scrollIntoViewIfNeeded()
    const from = (await block(page, 'clearDw').boundingBox())!
    const to = (await block(page, 'dStation').boundingBox())!
    await page.mouse.move(from.x + 20, from.y + 20)
    await page.mouse.down()
    await page.mouse.move(to.x + 30, to.y + 30, { steps: 8 })
    await page.mouse.up()
    await expect(page.locator('.bp-arrow')).toHaveCount(1)
    await expect(block(page, 'clearDw')).toHaveAttribute('aria-pressed', 'false')
    await byClick(page, block(page, 'clearDw'), block(page, 'dStation'))
    await expect(page.getByTestId('bp-note')).toContainText('already there')
    await byClick(page, block(page, 'dStation'), block(page, 'clearDw'))
    await expect(page.getByTestId('bp-note')).toContainText('loop')
    await page.getByRole('button', { name: /^Remove the arrow: Empty the warehouse/ }).click()
    await expect(page.locator('.bp-arrow')).toHaveCount(0)

    // Run pressed twice is one run
    await page.getByTestId('bp-run').dblclick()
    await expect(message(page)).toContainText('no arrows yet')

    await page.getByTestId('bp-help').click()
    await expect(page.getByTestId('bp-hint')).toContainText('Hint.')
    await expect(page.getByTestId('bp-hint-block')).toHaveCount(0)
    await page.getByTestId('bp-help').click()
    await expect(page.getByTestId('bp-hint-block')).toBeVisible()
    await expect(page.locator('[data-asked]')).toHaveCount(1)
    await byClick(page, block(page, 'clearDw'), block(page, 'dBike'))
    await page.getByTestId('bp-help').click()
    await page.getByTestId('bp-help').click()
    await page.getByTestId('bp-solution').click()
    await expect(page.locator('.bp-arrow')).toHaveCount(4)
    // the shown order does not solve the level for the learner
    await run(page, 'ok')
    await expect(page.getByTestId('bp-solved')).toHaveCount(0)
    await page.getByTestId('bp-back').click()
    await expect(page.locator('.bp-arrow')).toHaveCount(1)
    page.once('dialog', (d) => d.accept())
    await page.getByTestId('bp-reset').click()
    await expect(page.locator('.bp-arrow')).toHaveCount(0)
    clean()
  })

  test('every level by keyboard alone', async ({ page }) => {
    const clean = watchErrors(page)
    await playAll(page, byKey)
    clean()
  })

  test('works when the browser refuses to save', async ({ page }) => {
    const clean = watchErrors(page)
    await page.addInitScript(() => {
      const get = Storage.prototype.getItem
      Storage.prototype.getItem = function (k: string) {
        if (k.startsWith('stratalab.bi-pipeline')) throw new Error('blocked')
        return get.call(this, k)
      }
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k.startsWith('stratalab.bi-pipeline')) throw new Error('blocked')
        set.call(this, k, v)
      }
    })
    await page.goto('/#course=bi&build=1&level=1')
    await draw(page, LEVELS[0].solution, byClick)
    await run(page, 'ok')
    await expect(page.getByTestId('bp-solved')).toBeVisible()
    clean()
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('every level, by taps, with no sideways scroll', async ({ page }) => {
    const clean = watchErrors(page)
    await playAll(page, byTap)
    clean()
  })
})

for (const size of [{ width: 1536, height: 864 }, { width: 390, height: 844 }]) {
  test.describe(`Fabric table at ${size.width}`, () => {
    test.use({ viewport: size })

    test('is folded, opens by keyboard, fits, and leads to Build it by hand and back', async ({ page }) => {
      const clean = watchErrors(page)
      await page.goto('/#course=bi&build=1')
      const table = page.getByTestId('bp-fabric')
      await expect(table.locator('table')).toBeHidden()
      await table.locator('summary').focus()
      await page.keyboard.press('Enter')
      await expect(table.locator('table')).toBeVisible()
      await expect(table.locator('[data-row]')).toHaveCount(FABRIC_ROWS.length)
      expect(await sideways(page)).toBeLessThanOrEqual(1)
      expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
      await page.getByTestId('bp-hand').click()
      await expect(page.getByTestId('build')).toBeVisible()
      // a phone gets "Open on a laptop" instead of the steps, so no way back is shown there
      if (size.width > 1000) {
        await page.getByTestId('build-to-pipeline').click()
        await expect(page.getByTestId('bi-pipeline')).toBeVisible()
        await expect(page.getByTestId('build')).toHaveCount(0)
      }
      clean()
    })
  })
}
