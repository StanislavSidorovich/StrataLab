// "Checked against SQL Server 2025" (`#sqlserver=check`, src/ui/SqlServerCheck.tsx): reachable by address, from Help and from the exam
// page; the numbers and the 26 differences are on it; pictures load; both downloads arrive as files (not as a page); a phone width
// scrolls the tables, not the page. Fails on any console error. E2E_PORT=4881 keeps other sessions' servers alone.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('the page by its address: numbers, 26 differences, pictures, downloads', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/#sqlserver=check')
  const root = page.getByTestId('sqlserver-page')
  await expect(root).toBeVisible()
  await expect(root.getByRole('heading', { level: 1 })).toHaveText('Checked against SQL Server 2025')
  await expect(page.getByTestId('ssc-stats')).toContainText('410')
  await expect(page.getByTestId('ssc-stats')).toContainText('367')
  await expect(page.getByTestId('ssc-categories').locator('tbody tr')).toHaveCount(8)
  await expect(page.getByTestId('ssc-differences').locator('tbody tr')).toHaveCount(26)
  // pictures: all six + three Lab ones decode
  const imgs = page.getByTestId('ssc-evidence').locator('img')
  await expect(imgs).toHaveCount(7)
  await imgs.last().scrollIntoViewIfNeeded()
  await expect.poll(() => imgs.evaluateAll((l) => l.every((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0))).toBe(true)
  // downloads: served with 200, and a click gives a file with the right name
  for (const [id, name] of [['ssc-dl-library', 'library-sqlserver.sql'], ['ssc-dl-hand', 'trigger-hand-check.sql']] as const) {
    const href = (await page.getByTestId(id).getAttribute('href'))!
    const res = await page.request.get(new URL(href, page.url()).toString())
    expect(res.status(), href).toBe(200)
    expect(await res.text()).toContain('CREATE DATABASE exam')
    const dl = page.waitForEvent('download')
    await page.getByTestId(id).click()
    expect((await dl).suggestedFilename()).toBe(name)
  }
  await expect(page.getByTestId('sqlserver-page')).toBeVisible() // a download is not a navigation
  // Close leaves to the workbench
  await page.getByRole('button', { name: 'Close this page' }).click()
  await expect(page.getByTestId('sqlserver-page')).toHaveCount(0)
  done()
})

test('Help menu opens it; Close comes back', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Help', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Checked against SQL Server 2025' }).click()
  await expect(page.getByTestId('sqlserver-page')).toBeVisible()
  await expect(page).toHaveURL(/#sqlserver=check/)
  await page.getByRole('button', { name: 'Close this page' }).click()
  await expect(page.getByTestId('sqlserver-page')).toHaveCount(0)
  await expect(page).not.toHaveURL(/sqlserver/)
  done()
})

test('exam page link opens it and Close returns to the exam page', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await page.getByTestId('sqlserver-link').click()
  await expect(page.getByTestId('sqlserver-page')).toBeVisible()
  await page.getByRole('button', { name: 'Close this page' }).click()
  await expect(page.getByTestId('sqlserver-page')).toHaveCount(0)
  await expect(page).toHaveURL(/#practice=exam/)
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  done()
})

test('a phone width: the page does not scroll sideways, the tables do', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#sqlserver=check')
  await expect(page.getByTestId('sqlserver-page')).toBeVisible()
  const m = await page.getByTestId('sqlserver-page').evaluate((e) => ({
    pageOver: e.scrollWidth - e.clientWidth,
    doc: document.documentElement.scrollWidth - window.innerWidth,
    diffScroll: (e.querySelector('[data-testid=ssc-differences]')!.parentElement as HTMLElement).scrollWidth > (e.querySelector('[data-testid=ssc-differences]')!.parentElement as HTMLElement).clientWidth,
  }))
  expect(m.pageOver).toBeLessThanOrEqual(0)
  expect(m.doc).toBeLessThanOrEqual(0)
  expect(m.diffScroll).toBe(true)
  done()
})
