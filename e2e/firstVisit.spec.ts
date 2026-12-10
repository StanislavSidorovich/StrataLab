// A classmate's first visit by the one link, #practice=exam: the strip about course scripts, the three-step guide behind
// it, and a new tab that starts in the database the script made. A made-up script, never a course's.
// STRIP_SHOT=path / GUIDE_SHOT3=path save screenshots at 1280×720.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1280, height: 720 } })

const SCRIPT = `use master
go
drop database fest
go
create database fest
go
use fest
go
create table ARTISTS (ID int primary key, NAME varchar(40))
insert into ARTISTS values (1, 'Ana Torres'), (2, 'Blue Owls')
`

const STRIP = 'course-script-strip'
const guide = (page: Page) => page.getByRole('dialog', { name: 'Load your course script into the T-SQL tab' })
const cell = (page: Page, value: string) => page.locator(`[data-cell][title="${value}"]`)
const chip = (page: Page) => page.getByTestId('tab-database')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return () => expect(errors, 'page errors').toEqual([])
}

async function write(page: Page, sql: string) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(sql)
  await page.keyboard.press('Escape')
}

async function run(page: Page, sql: string) {
  await write(page, sql)
  await page.keyboard.press('F5')
}

async function newQuery(page: Page) {
  await page.getByRole('button', { name: 'New tab' }).click()
  await page.getByRole('menuitem', { name: /New SQL query/ }).click()
}

async function toTsql(page: Page) {
  await page.getByRole('button', { name: /SQL · DuckDB/ }).click()
  await page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ }).click()
}

async function ready(page: Page) {
  await expect(page.getByRole('banner').getByText(/DuckDB [\d.]+ · /)).toBeVisible()
}

test('the strip opens the three-step guide, and stays closed once closed', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  const strip = page.getByTestId(STRIP)
  await expect(strip).toContainText('Have a course script (e.g. Music Festivals from Moodle)? Run it here in 3 steps →')
  expect((await strip.boundingBox())!.height, 'one line').toBeLessThan(40)
  await ready(page)
  if (process.env.STRIP_SHOT) await page.screenshot({ path: process.env.STRIP_SHOT })

  await strip.getByRole('button', { name: /Run it here in 3 steps/ }).click()
  await expect(guide(page).getByTestId('course-script-steps').getByRole('listitem')).toHaveCount(3)
  const more = guide(page).getByTestId('course-script-more')
  await expect(more).not.toHaveAttribute('open', '')
  await expect(more.getByText('Start over')).toBeHidden()
  for (const img of await guide(page).getByTestId('course-script-steps').locator('img').all()) await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  // the whole first view fits the screen: all three steps and "More details" without scrolling
  await expect(more.locator('summary')).toBeInViewport({ ratio: 1 })
  if (process.env.GUIDE_SHOT3) await page.screenshot({ path: process.env.GUIDE_SHOT3 })
  await more.locator('summary').click()
  await expect(more.getByText('Start over')).toBeVisible()
  await expect(more.getByText('Table names work as in SQL Server: ARTISTS, dbo.ARTISTS or music_festivals.dbo.ARTISTS.')).toBeVisible()
  await more.getByRole('button', { name: "What works in Lab's T-SQL" }).click()
  await expect(page.getByRole('dialog', { name: /What works/ })).toBeVisible()
  await page.reload()

  await page.getByTestId(STRIP).getByRole('button', { name: 'Hide the course script tip' }).click()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  // the other practice pages have no strip
  await page.evaluate(() => localStorage.clear())
  await page.goto('/#practice=sql')
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  noErrors()
})

test('"Open your .sql file" from the practice page lands in the workbench on the file', async ({ page }) => {
  const noErrors = watchErrors(page)
  // the file picker as a plain <input type=file>, which Playwright can answer
  await page.addInitScript(() => delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker)
  await page.goto('/#practice=exam')
  await ready(page)
  await page.getByTestId(STRIP).getByRole('button', { name: /Run it here/ }).click()
  const chooser = page.waitForEvent('filechooser')
  await guide(page).getByTestId('course-script-open').click()
  await (await chooser).setFiles({ name: 'fest.sql', mimeType: 'text/plain', buffer: Buffer.from(SCRIPT) })
  await expect(page.getByTestId('sql-practice')).toHaveCount(0)
  await expect(page.locator('.cm-content').first()).toContainText('create database fest')
  await toTsql(page)
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
  await expect(chip(page)).toContainText('fest')
  noErrors()
})

test('the strip on a phone takes two lines at most', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/#practice=exam')
  const box = (await page.getByTestId(STRIP).boundingBox())!
  expect(box.height).toBeLessThan(62)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
})

test('a new tab starts in the database last used', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await ready(page)

  // no database yet: a new query next to a T-SQL tab is as before (DuckDB, no database)
  await newQuery(page)
  await toTsql(page)
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  await expect(chip(page)).toHaveCount(0)

  // the course script, then a new tab queries its table straight away
  await toTsql(page)
  await run(page, SCRIPT)
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · T-SQL/ })).toBeVisible()
  await expect(chip(page)).toContainText('fest')
  await run(page, 'SELECT NAME FROM ARTISTS ORDER BY ID')
  await expect(cell(page, 'Blue Owls')).toBeVisible()
  await run(page, "SELECT NAME + '!' AS two FROM dbo.ARTISTS WHERE ID = 1")
  await expect(cell(page, 'Ana Torres!')).toBeVisible()
  await run(page, "SELECT NAME + '?' AS three FROM fest.dbo.ARTISTS WHERE ID = 1")
  await expect(cell(page, 'Ana Torres?')).toBeVisible()

  // the three-part name works from master too
  await chip(page).getByRole('button').click()
  await expect(chip(page)).toHaveCount(0)
  await run(page, "SELECT NAME + '.' AS from_master FROM fest.dbo.ARTISTS WHERE ID = 2")
  await expect(cell(page, 'Blue Owls.')).toBeVisible()

  // two databases: the one used most recently wins
  await run(page, 'use fest')
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await run(page, 'create database other\ngo\nuse other')
  await expect(chip(page)).toContainText('other')
  await newQuery(page)
  await expect(chip(page)).toContainText('other')
  await run(page, 'use fest')
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(chip(page)).toContainText('fest')

  // a reload remembers it, also for a tab opened the moment the engine is ready (the list of databases may not be read yet)
  const saved = (await page.getByText('in memory, not saved').count()) === 0
  if (saved) {
    await page.reload()
    await ready(page)
    await newQuery(page)
    await expect(chip(page)).toContainText('fest')
    await run(page, 'SELECT NAME FROM ARTISTS WHERE ID = 1')
    await expect(cell(page, 'Ana Torres')).toBeVisible()
  }

  // a DuckDB tab is as before; switched to T-SQL it picks the database up
  await page.getByRole('button', { name: /SQL · T-SQL/ }).click()
  await page.getByRole('menuitem', { name: /^DuckDB/ }).click()
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  await expect(chip(page)).toHaveCount(0)
  await toTsql(page)
  await expect(chip(page)).toContainText('fest')

  // the last used database is dropped: the next new tab is a plain one, without an error
  await run(page, 'use master\ngo\ndrop database fest')
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(chip(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  // remembered but gone (dropped in the tree, or in another browser tab)
  await toTsql(page)
  await page.evaluate(() => localStorage.setItem('stratalab.last-database', 'fest'))
  await page.reload()
  await ready(page)
  // once the tree is there, the list of databases has been read
  await expect(page.locator('aside').first().getByText('customers', { exact: true })).toBeVisible()
  await newQuery(page)
  await expect(chip(page)).toHaveCount(0)
  noErrors()
})

test('without localStorage the strip closes and new tabs still follow the database', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.getItem = blocked
    Storage.prototype.setItem = blocked
    Storage.prototype.removeItem = blocked
  })
  await page.goto('/#practice=exam')
  await ready(page)
  await page.getByTestId(STRIP).getByRole('button', { name: 'Hide the course script tip' }).click()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await newQuery(page)
  await toTsql(page)
  await run(page, SCRIPT)
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(chip(page)).toContainText('fest')
  noErrors()
})
