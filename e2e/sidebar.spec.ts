// The tree's long lists stay short: a few and "Show all", a filter over a long list, stars and
// recently used on top, all remembered after a reload. SHOT=path saves a screenshot of the first view.
import { expect, test, type Page } from '@playwright/test'

const LONG = 'a_very_long_dataset_name_that_never_fits_the_panel'
const SEED = [
  ...Array.from({ length: 7 }, (_, i) => `create database db_${i + 1}\ngo`),
  ...['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliett', 'kilo', LONG].map((s) => `create schema ${s}\ngo`),
  ...Array.from({ length: 13 }, (_, i) => `create table table_${String(i + 1).padStart(2, '0')} (id int)\ngo`),
].join('\n')

async function run(page: Page, sql: string) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(sql)
  await page.keyboard.press('Escape')
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
}

test('long lists in the tree stay short, and stars and recents lead', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.addInitScript((sql) => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    localStorage.setItem('stratalab.demo-offered', '1')
    if (!localStorage.getItem('stratalab.tabs.v1')) localStorage.setItem('stratalab.tabs.v1', JSON.stringify({ tabs: [{ id: 't1', title: 'Seed', sql, dialect: 'tsql' }], activeTab: 't1' }))
  }, SEED)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')

  const tree = page.locator('aside').first()
  const tableNames = () => tree.getByRole('button', { name: /^table_\d\d$/ })
  const folder = (name: string) => tree.getByRole('button', { name, exact: true })
  await expect(tree.getByText('DATABASES (7)')).toBeVisible()
  await expect(tableNames()).toHaveCount(8)
  await expect(tree.getByRole('button', { name: 'Show all (13)' })).toBeVisible()
  await expect(tree.getByRole('button', { name: 'Show all (7)' })).toBeVisible()
  await expect(tree.getByRole('button', { name: 'Show all (12)' })).toBeVisible()
  await expect(tree.getByRole('searchbox', { name: 'Filter datasets' })).toBeVisible()
  await expect(tree.getByRole('searchbox', { name: 'Filter databases' })).toHaveCount(0)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  // A star moves a table to the top.
  await tree.getByRole('button', { name: 'Show all (13)' }).click()
  await expect(tableNames()).toHaveCount(13)
  await tableNames().nth(11).hover()
  await tree.getByRole('button', { name: 'Add table_12 to favourites' }).click()
  await expect(tableNames().first()).toHaveText('table_12')
  await tree.getByRole('button', { name: 'Show less' }).click()
  await expect(tableNames()).toHaveCount(8)

  // What a query names comes next, and the database the tab is in stays in sight.
  await run(page, 'select * from table_13')
  await expect(tableNames().nth(1)).toHaveText('table_13')
  await run(page, 'use db_7')
  await expect(folder('db_7')).toBeVisible()

  // The filter: any part of the name, and a word when nothing matches.
  const filter = tree.getByRole('searchbox', { name: 'Filter datasets' })
  await filter.fill('VERY_long')
  await expect(folder(LONG)).toBeVisible()
  await expect(folder('alpha')).toHaveCount(0)
  await filter.fill('zzz')
  await expect(tree.getByText('No matches')).toBeVisible()
  await filter.press('Escape')
  await filter.fill('')

  // "Show all" and the star are still there after a reload.
  await tree.getByRole('button', { name: 'Show all (12)' }).click()
  await expect(folder(LONG)).toBeVisible()
  if (!(await page.getByText('in memory, not saved').count())) {
    await page.reload()
    await expect(folder(LONG)).toBeVisible()
    await expect(tableNames().first()).toHaveText('table_12')
    await expect(tree.getByRole('button', { name: 'Remove table_12 from favourites' })).toBeVisible()
  }

  // A dropped table leaves the favourites.
  await run(page, 'use master\ngo\ndrop table table_12')
  await expect(folder('table_12')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('stratalab.sidebar.tables'))).not.toContain('table_12')
  expect(errors).toEqual([])
})

test('the tree works when localStorage refuses its keys', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    const get = Storage.prototype.getItem
    const set = Storage.prototype.setItem
    Storage.prototype.getItem = function (k) {
      if (k.startsWith('stratalab.sidebar.')) throw new Error('no storage')
      return get.call(this, k)
    }
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith('stratalab.sidebar.')) throw new Error('no storage')
      set.call(this, k, v)
    }
  })
  await page.goto('/')
  const tree = page.locator('aside').first()
  await tree.getByText('customers', { exact: true }).hover()
  await tree.getByRole('button', { name: 'Add customers to favourites' }).click()
  await expect(tree.getByRole('button', { name: 'Remove customers from favourites' })).toBeVisible()
  expect(errors).toEqual([])
})
