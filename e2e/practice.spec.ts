// Recall on the practice pages: the warm-up at the top of a section, "where was it" search, and a hint link.
// Fails on any console error or uncaught page error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    // Pyodide's own start-up in Firefox (the page starts it on open) logs its failure to find its files here, where
    // public/pyodide/ is not built; the Python tabs themselves are not under test. Nothing else is allowed.
    if (/encodings|Python runtime state|Current thread|no Python frame|pythonWorker|^$/.test(m.text())) return
    errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

for (const [kind, at, term] of [['sql', 'group-by', 'max'], ['python', 'groupby', 'merge']] as const) {
  test(`${kind} practice: warm-up, search and hint links`, async ({ page }) => {
    const expectNoErrors = watchErrors(page)
    await page.goto(`/#practice=${kind}&at=${at}`)
    const section = page.locator(`#section-${at}`)
    const warm = section.getByTestId('warm-up')
    await expect(warm).toBeVisible()
    await expect(warm.locator('[id^="warm-task-"]')).toHaveCount(2)

    // folded (that it stays folded after a reload is the store's job, checked by hand: a reload in the middle of the engine's start logs errors in Firefox and WebKit)
    await warm.locator('.warmup-head').click()
    await expect(warm.locator('[id^="warm-task-"]')).toHaveCount(0)

    // the search finds the term and jumps to the note that teaches it
    await page.locator('#recall-rail').fill(term)
    const hit = page.locator('.recall-results:visible button').first()
    await expect(hit).toContainText(term, { ignoreCase: true })
    await page.locator('#recall-rail').press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.locator('#recall-rail')).toHaveValue('')
    // the note may be in another topic, which the page then shows instead; back to this one
    await page.evaluate((hash) => (location.hash = hash), `#practice=${kind}&at=${at}`)
    await expect(section).toBeVisible()

    // a hint names a term of an earlier section as a link
    const hints = section.locator('button:has-text("Hint")')
    for (let round = 0; round < 3; round++) for (let i = 0; i < (await hints.count()); i++) if (await hints.nth(i).isEnabled()) await hints.nth(i).click()
    await expect(section.locator('.recall-link').first()).toBeVisible()
    expectNoErrors()
  })
}

for (const kind of ['exam', 'sql', 'python'] as const) {
  test(`${kind} practice: the section list can be widened and the width is kept`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    // the text size 100%: at the practice page's 125% the window has no room for the widest list (448)
    await page.addInitScript(() => localStorage.setItem('stratalab.practiceZoom.v2', '1.2'))
    await page.goto(`/#practice=${kind}`)
    const nav = page.getByRole('navigation', { name: 'Sections' })
    const handle = page.getByTestId('practice-nav-handle')
    const width = async () => Math.round((await nav.boundingBox())!.width)
    await expect(nav).toBeVisible()
    // the page may be zoomed (Aa): the handle says the width in page pixels, boundingBox in window pixels
    const value = async () => Number(await handle.getAttribute('aria-valuenow'))
    await expect.poll(value).toBe(288)
    const zoom = (await width()) / 288
    // no title is cut off
    expect(await nav.evaluate((n) => [...n.querySelectorAll('button span')].filter((el) => el.scrollWidth > el.clientWidth + 1).length)).toBe(0)

    const before = await width()
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, 300)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 60, 300, { steps: 4 })
    await page.mouse.up()
    expect(Math.abs((await width()) - before - 60)).toBeLessThanOrEqual(2)
    const dragged = await value()
    await handle.press('ArrowLeft')
    expect(await value()).toBe(dragged - 16)
    await handle.press('End')
    expect(await value()).toBe(448)

    const tables = page.getByRole('button', { name: 'Tables', exact: true })
    if (await tables.count()) {
      await tables.click()
      const aside = page.getByRole('complementary', { name: 'Tables and columns' })
      const b = (await aside.boundingBox())!
      expect(b.x + b.width).toBeLessThanOrEqual(1281)
      await expect.poll(async () => 1280 - (await width()) - b.width).toBeGreaterThanOrEqual(448 * zoom - 2)
      await aside.getByRole('button', { name: 'Close the tables' }).click()
    }

    await page.reload()
    await expect(nav).toBeVisible()
    await expect.poll(value).toBe(448)
    await handle.dblclick()
    expect(await value()).toBe(288)

    await page.evaluate(() => localStorage.setItem('lab.practice.navWidth', 'junk'))
    await page.reload()
    await expect(nav).toBeVisible()
    await expect.poll(value).toBe(288)
    await page.setViewportSize({ width: 1536, height: 864 })
    if (process.env.NAV_SHOTS) await page.screenshot({ path: `${process.env.NAV_SHOTS}/nav-${kind}-1536.png` })

    await page.setViewportSize({ width: 600, height: 720 })
    await expect(nav).toBeHidden()
    await expect(handle).toBeHidden()
  })
}
