// v0.170.0: code typed in a Data Mining Code cell survives leaving the step (and a reload); an untouched cell stores nothing; Reset to
// start still works; blocked storage does not crash. Chromium; needs the production build; E2E_PORT=4823.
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

const task = (page: Page) => page.locator('.ps-task:visible')
const drafts = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-code.v1') ?? '{}').drafts ?? {})
const here = (page: Page) => page.locator('.ps-chip[aria-current="step"]').getAttribute('data-task')
async function write(page: Page, code: string) {
  await task(page).locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(code)
}
const editor = (page: Page) => task(page).locator('.cm-content')

test('code typed in a Code cell is still there after leaving the step and coming back, and after a reload', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01&code=clust&t=1')
  await expect(editor(page)).toBeVisible()
  const start = await editor(page).innerText()
  // untouched: nothing stored
  expect(Object.keys(await drafts(page))).toHaveLength(0)
  const id = await here(page)
  await write(page, 'x = 1  # my draft')
  await expect.poll(async () => (await drafts(page))[id!]).toBe('x = 1  # my draft')
  await page.getByTestId('step-next').click()
  expect(await here(page)).not.toBe(id)
  await page.getByTestId('step-prev').click()
  expect(await here(page)).toBe(id)
  await expect(editor(page)).toContainText('x = 1  # my draft')
  await page.reload()
  await expect(editor(page)).toContainText('x = 1  # my draft')
  void start
  done()
})

test('every Code step of a topic keeps its draft over chips, Next and a question in between', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01')
  // the Project chips are links out of the topic: not steps
  const chips = page.locator('button.ps-chip')
  await expect(chips.nth(3)).toBeVisible()
  const n = await chips.count()
  const wrote: Record<string, string> = {}
  for (let i = 0; i < n; i++) {
    await chips.nth(i).click()
    await page.waitForTimeout(700)
    if (await editor(page).count()) {
      const id = (await here(page))!
      wrote[id] = `d${i} = ${i}  # draft`
      await write(page, wrote[id])
    }
  }
  expect(Object.keys(wrote).length).toBeGreaterThan(1)
  for (let i = 0; i < n; i++) {
    await chips.nth(i).click()
    await page.waitForTimeout(700)
    if (await editor(page).count()) await expect(editor(page)).toContainText(wrote[(await here(page))!])
  }
  done()
})

const chip = (page: Page, id: string) => page.locator(`.ps-chip[data-task="${id}"]`)

test('a Fix cell: untouched stores nothing, the draft survives, Reset to start brings the broken code back', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01')
  await chip(page, 'dm-code-kmeans-02').click()
  await expect(editor(page)).toBeVisible()
  const start = await editor(page).innerText()
  expect(start.trim().length).toBeGreaterThan(0)
  await page.getByTestId('step-next').click()
  await page.getByTestId('step-prev').click()
  expect(await drafts(page)).toEqual({}) // looked at, not touched: no draft
  await write(page, 'y = 2  # mine')
  await page.getByTestId('step-next').click()
  await page.getByTestId('step-prev').click()
  await expect(editor(page)).toContainText('y = 2  # mine')
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: /Reset to start/ }).click()
  await expect(editor(page)).toContainText(start.split('\n')[0])
  await expect(editor(page)).not.toContainText('y = 2')
  expect(await drafts(page)).toEqual({})
  done()
})

test('storage that refuses writes: the draft stays for the visit, nothing crashes', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'QuotaExceededError')
    }
  })
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01&code=clust&t=1')
  await expect(editor(page)).toBeVisible()
  const id = await here(page)
  await write(page, 'z = 3  # memory only')
  await page.getByTestId('step-next').click()
  await page.getByTestId('step-prev').click()
  expect(await here(page)).toBe(id)
  await expect(editor(page)).toContainText('z = 3  # memory only')
  done()
})

test('two tabs on one cell: the last write wins and neither crashes', async ({ page, context }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#course=dm&topic=kmeans-01&code=clust&t=1')
  await expect(editor(page)).toBeVisible()
  const id = (await here(page))!
  const other = await context.newPage()
  await other.goto('/#course=dm&topic=kmeans-01&code=clust&t=1')
  await expect(editor(other)).toBeVisible()
  await write(page, 'a = 1  # first tab')
  await expect.poll(async () => (await drafts(page))[id]).toBe('a = 1  # first tab')
  await write(other, 'b = 2  # second tab')
  await expect.poll(async () => (await drafts(other))[id]).toBe('b = 2  # second tab')
  await page.reload()
  await expect(editor(page)).toContainText('b = 2  # second tab')
  done()
})

test('the Whole project keeps a typed draft over a step change too', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#project=dm&stage=explore&t=1')
  await expect(editor(page)).toBeVisible()
  const id = (await here(page))!
  await write(page, 'p = 7  # keep me')
  await page.getByTestId('step-next').click().catch(() => page.keyboard.press('Alt+ArrowRight'))
  await page.keyboard.press('Alt+ArrowLeft')
  await page.reload()
  await expect(editor(page)).toContainText('p = 7  # keep me')
  expect(await here(page)).toBe(id)
  done()
})
